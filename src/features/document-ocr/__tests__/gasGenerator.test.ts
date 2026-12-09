import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { OCR_RESPONSE_SCHEMAS } from '../schemas';

const CODE_GS_PATH = path.resolve(
  process.cwd(),
  'services/ocr-apps-script/dist/Code.gs',
);

interface MockResponse {
  status: number;
  body: string;
}

function assertNoUnsupportedGeminiKeywords(
  node: unknown,
  trail = 'root',
): void {
  if (Array.isArray(node)) {
    node.forEach((item, idx) =>
      assertNoUnsupportedGeminiKeywords(item, `${trail}[${idx}]`),
    );
    return;
  }
  if (!node || typeof node !== 'object') return;
  const rec = node as Record<string, unknown>;
  expect(rec, `Unexpected $schema at ${trail}`).not.toHaveProperty('$schema');
  expect(
    rec,
    `Unexpected additionalProperties at ${trail}`,
  ).not.toHaveProperty('additionalProperties');
  expect(rec, `Unexpected default at ${trail}`).not.toHaveProperty('default');
  if (Array.isArray(rec.type)) {
    expect(rec.type, `Array type containing null at ${trail}`).not.toContain(
      'null',
    );
  }
  for (const [k, v] of Object.entries(rec)) {
    assertNoUnsupportedGeminiKeywords(v, `${trail}.${k}`);
  }
}

function loadGasRuntime(
  propsMap: Record<string, string>,
  fetchImpl?: (url: string, options: Record<string, unknown>) => MockResponse,
) {
  const source = fs.readFileSync(CODE_GS_PATH, 'utf8');
  const fetchSpy = vi.fn(
    fetchImpl ??
      (() => ({
        status: 500,
        body: JSON.stringify({ error: 'unexpected fetch' }),
      })),
  );

  const sandbox: Record<string, unknown> = {
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text: string) => ({
        _text: text,
        _mimeType: '',
        setMimeType(mime: string) {
          this._mimeType = mime;
          return this;
        },
        getContent() {
          return this._text;
        },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key: string) =>
          Object.prototype.hasOwnProperty.call(propsMap, key)
            ? propsMap[key]
            : null,
      }),
    },
    Utilities: {
      getUuid: () => 'test-uuid-1234',
    },
    Logger: {
      log: vi.fn(),
    },
    UrlFetchApp: {
      fetch: (url: string, options: Record<string, unknown>) => {
        const res = fetchSpy(url, options);
        return {
          getResponseCode: () => res.status,
          getContentText: () => res.body,
        };
      },
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);

  const parseOutput = (out: unknown): Record<string, unknown> => {
    const textOut = out as { getContent: () => string };
    return JSON.parse(textOut.getContent()) as Record<string, unknown>;
  };

  return { sandbox, fetchSpy, parseOutput };
}

describe('Google Apps Script Generator & Code.gs Runtime', () => {
  it('embeds all 10 sanitized schemas without unsupported Gemini keywords', () => {
    expect(fs.existsSync(CODE_GS_PATH)).toBe(true);
    const { sandbox } = loadGasRuntime({});
    const docSpecs = sandbox.DOC_SPECS as Record<
      string,
      { geminiSchema: unknown; systemPrompt: string; userPrompt: string }
    >;

    const expectedTypes = Object.keys(OCR_RESPONSE_SCHEMAS);
    expect(Object.keys(docSpecs).sort()).toEqual(expectedTypes.sort());

    for (const docType of expectedTypes) {
      expect(docSpecs[docType].systemPrompt.length).toBeGreaterThan(20);
      expect(docSpecs[docType].userPrompt.length).toBeGreaterThan(10);
      assertNoUnsupportedGeminiKeywords(docSpecs[docType].geminiSchema, docType);
    }
  });

  it('verifyConfiguration and doGet report configured providers and all 10 docTypes', () => {
    const { sandbox, parseOutput } = loadGasRuntime({
      GEMINI_API_KEY: 'gm-key',
      OPENROUTER_API_KEY: '',
    });

    const verifyFn = sandbox.verifyConfiguration as () => Record<
      string,
      unknown
    >;
    const summary = verifyFn();
    expect(summary.ok).toBe(true);
    expect(summary.hasGeminiKey).toBe(true);
    expect(summary.hasOpenRouterKey).toBe(false);
    expect((summary.supportedDocTypes as string[]).length).toBe(
      Object.keys(OCR_RESPONSE_SCHEMAS).length,
    );

    const doGetFn = sandbox.doGet as () => unknown;
    const getResp = parseOutput(doGetFn());
    expect(getResp.ok).toBe(true);
    expect(getResp.service).toBe('orbit-lab-ocr-gas');
  });

  it('enforces 400, 401, and 413 validation errors in doPost', () => {
    const { sandbox, parseOutput } = loadGasRuntime({
      GEMINI_API_KEY: 'gm-key',
      OCR_SHARED_SECRET: 'secret-99',
    });
    const doPostFn = sandbox.doPost as (e: unknown) => unknown;

    // 400 invalid JSON
    const badJson = parseOutput(doPostFn({ postData: { contents: '{bad' } }));
    expect(badJson).toMatchObject({
      ok: false,
      error: { httpStatus: 400, code: 'INVALID_JSON', retryable: false },
    });

    // 401 wrong secret
    const unauth = parseOutput(
      doPostFn({
        postData: {
          contents: JSON.stringify({
            docType: 'ORDER_MIX_DESIGN',
            imageBase64: 'AAAA',
            apiSecret: 'wrong',
          }),
        },
      }),
    );
    expect(unauth).toMatchObject({
      ok: false,
      error: { httpStatus: 401, code: 'UNAUTHORIZED', retryable: false },
    });

    // 400 unsupported docType
    const badDoc = parseOutput(
      doPostFn({
        postData: {
          contents: JSON.stringify({
            docType: 'UNKNOWN_FORM',
            imageBase64: 'AAAA',
            apiSecret: 'secret-99',
          }),
        },
      }),
    );
    expect(badDoc).toMatchObject({
      ok: false,
      error: { httpStatus: 400, code: 'INVALID_DOC_TYPE', retryable: false },
    });

    // 413 payload > 3 MB decoded (~4.2M base64 chars)
    const oversizedBase64 = 'A'.repeat(4_200_000);
    const tooLarge = parseOutput(
      doPostFn({
        postData: {
          contents: JSON.stringify({
            docType: 'ORDER_MIX_DESIGN',
            imageBase64: oversizedBase64,
            apiSecret: 'secret-99',
          }),
        },
      }),
    );
    expect(tooLarge).toMatchObject({
      ok: false,
      error: { httpStatus: 413, code: 'PAYLOAD_TOO_LARGE', retryable: false },
    });
  });

  it('executes waterfall fallback Gemini Primary -> Gemini Lite -> OpenRouter', () => {
    const sampleExtraction = { concreteGrade: 'C30' };
    const { sandbox, fetchSpy, parseOutput } = loadGasRuntime(
      {
        GEMINI_API_KEY: 'gm-key',
        OPENROUTER_API_KEY: 'or-key',
      },
      (url) => {
        if (url.includes('gemini-2.5-flash:')) {
          return { status: 429, body: '{"error":"rate limited"}' };
        }
        if (url.includes('gemini-2.5-flash-lite:')) {
          return { status: 503, body: '{"error":"unavailable"}' };
        }
        if (url.includes('openrouter.ai')) {
          return {
            status: 200,
            body: JSON.stringify({
              choices: [
                { message: { content: JSON.stringify(sampleExtraction) } },
              ],
            }),
          };
        }
        return { status: 500, body: '{}' };
      },
    );

    const doPostFn = sandbox.doPost as (e: unknown) => unknown;
    const result = parseOutput(
      doPostFn({
        postData: {
          contents: JSON.stringify({
            docType: 'ORDER_MIX_DESIGN',
            mimeType: 'image/jpeg',
            imageBase64: 'data:image/jpeg;base64,T1JCSVQ=',
          }),
        },
      }),
    );

    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({
      ok: true,
      data: sampleExtraction,
      meta: {
        provider: 'openrouter-gas',
        model: 'google/gemma-3-27b-it:free',
      },
    });
  });
});
