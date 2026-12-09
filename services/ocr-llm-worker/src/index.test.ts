import { afterEach, describe, expect, it, vi } from 'vitest';
import { OCR_RESPONSE_SCHEMAS } from '../../../src/features/document-ocr/schemas';
import worker, {
  sanitizeSchemaForGemini,
  SUPPORTED_DOC_TYPES,
  uint8ArrayToBase64,
  type Env,
} from './index';

function assertNoUnsupportedGeminiNodes(node: unknown, path = 'root'): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach((item, idx) => assertNoUnsupportedGeminiNodes(item, `${path}[${idx}]`));
    return;
  }
  const rec = node as Record<string, unknown>;
  expect(rec.$schema, `$schema found at ${path}`).toBeUndefined();
  expect(rec.additionalProperties, `additionalProperties found at ${path}`).toBeUndefined();
  if ('type' in rec) {
    expect(Array.isArray(rec.type), `array type found at ${path}`).toBe(false);
  }
  if (Array.isArray(rec.enum)) {
    expect(rec.enum.includes(null), `null in enum found at ${path}`).toBe(false);
  }
  for (const [k, v] of Object.entries(rec)) {
    assertNoUnsupportedGeminiNodes(v, `${path}.${k}`);
  }
}

describe('ORBIT LAB Cloudflare Vision-LLM Worker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sanitizes all 10 Draft-07 OCR_RESPONSE_SCHEMAS for Gemini API', () => {
    expect(SUPPORTED_DOC_TYPES).toHaveLength(10);
    for (const docType of SUPPORTED_DOC_TYPES) {
      const sanitized = sanitizeSchemaForGemini(OCR_RESPONSE_SCHEMAS[docType]);
      assertNoUnsupportedGeminiNodes(sanitized, docType);
      expect(sanitized.type).toBe('object');
      expect(sanitized.properties).toBeDefined();
    }
  });

  it('encodes multi-chunk binary buffers with uint8ArrayToBase64 without stack overflow', () => {
    const size = 25 * 1024 + 37;
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      bytes[i] = i % 251;
    }
    const b64 = uint8ArrayToBase64(bytes);
    const decoded = Buffer.from(b64, 'base64');
    expect(decoded.length).toBe(size);
    expect(decoded[0]).toBe(0);
    expect(decoded[size - 1]).toBe((size - 1) % 251);
  });

  it('serves GET /api/v1/health with configured providers and CORS headers', async () => {
    const env: Env = {
      GEMINI_API_KEY: 'test-gemini',
      GEMINI_PRIMARY_MODEL: 'gemini-2.5-flash',
    };
    const req = new Request('https://worker.example.com/api/v1/health', { method: 'GET' });
    const resp = await worker.fetch(req, env);
    expect(resp.status).toBe(200);
    expect(resp.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const json = (await resp.json()) as {
      status: string;
      configuredProviders: { gemini: boolean; openrouter: boolean };
      supportedDocTypes: string[];
    };
    expect(json.status).toBe('ok');
    expect(json.configuredProviders).toEqual({ gemini: true, openrouter: false });
    expect(json.supportedDocTypes).toHaveLength(10);
  });

  it('validates auth, docType, MIME type, and file size limits', async () => {
    const env: Env = {
      GEMINI_API_KEY: 'test-gemini',
      OCR_API_SECRET: 'secret-123',
      MAX_FILE_BYTES: '100',
    };

    // 401 when OCR_API_SECRET is configured and missing
    const unauthForm = new FormData();
    unauthForm.append('docType', 'ORDER_MIX_DESIGN');
    unauthForm.append('file', new Blob(['abc'], { type: 'image/jpeg' }), 'doc.jpg');
    const r401 = await worker.fetch(
      new Request('https://worker.example.com/api/v1/ocr/extract', {
        method: 'POST',
        body: unauthForm,
      }),
      env,
    );
    expect(r401.status).toBe(401);

    // 400 on invalid docType
    const badTypeForm = new FormData();
    badTypeForm.append('docType', 'UNKNOWN_DOC');
    badTypeForm.append('file', new Blob(['abc'], { type: 'image/jpeg' }), 'doc.jpg');
    const r400Type = await worker.fetch(
      new Request('https://worker.example.com/api/v1/ocr/extract', {
        method: 'POST',
        headers: { Authorization: 'Bearer secret-123' },
        body: badTypeForm,
      }),
      env,
    );
    expect(r400Type.status).toBe(400);

    // 400 on unsupported MIME
    const badMimeForm = new FormData();
    badMimeForm.append('docType', 'ORDER_MIX_DESIGN');
    badMimeForm.append('file', new Blob(['pdf'], { type: 'application/pdf' }), 'doc.pdf');
    const r400Mime = await worker.fetch(
      new Request('https://worker.example.com/api/v1/ocr/extract', {
        method: 'POST',
        headers: { Authorization: 'Bearer secret-123' },
        body: badMimeForm,
      }),
      env,
    );
    expect(r400Mime.status).toBe(400);

    // 413 on oversized image
    const bigForm = new FormData();
    bigForm.append('docType', 'ORDER_MIX_DESIGN');
    bigForm.append(
      'file',
      new Blob([new Uint8Array(150)], { type: 'image/jpeg' }),
      'big.jpg',
    );
    const r413 = await worker.fetch(
      new Request('https://worker.example.com/api/v1/ocr/extract', {
        method: 'POST',
        headers: { Authorization: 'Bearer secret-123' },
        body: bigForm,
      }),
      env,
    );
    expect(r413.status).toBe(413);
  });

  it('executes waterfall fallback: Gemini Primary 429 -> Gemini Fallback 503 -> OpenRouter 200', async () => {
    const fetchMock = vi
      .fn()
      // 1. Gemini Primary -> 429
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      // 2. Gemini Fallback -> 503
      .mockResolvedValueOnce(new Response('service unavailable', { status: 503 }))
      // 3. OpenRouter -> 200 with markdown fence
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    '```json\n{"customerName":{"value":"پروژه آفتاب","rawText":"آفتاب","confidence":"high"}}\n```',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    const env: Env = {
      GEMINI_API_KEY: 'gem-key',
      OPENROUTER_API_KEY: 'or-key',
      GEMINI_PRIMARY_MODEL: 'gemini-2.5-flash',
      GEMINI_FALLBACK_MODEL: 'gemini-2.5-flash-lite',
      OPENROUTER_FALLBACK_MODEL: 'google/gemma-3-27b-it:free',
    };

    const form = new FormData();
    form.append('docType', 'ORDER_MIX_DESIGN');
    form.append('schemaVersion', '1');
    form.append('file', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), 'doc.jpg');

    const resp = await worker.fetch(
      new Request('https://worker.example.com/api/v1/ocr/extract', {
        method: 'POST',
        body: form,
      }),
      env,
    );

    expect(resp.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const body = (await resp.json()) as {
      data: { customerName: { value: string } };
      meta: { provider: string; model: string; requestId: string };
    };
    expect(body.data.customerName.value).toBe('پروژه آفتاب');
    expect(body.meta.provider).toBe('openrouter');
    expect(body.meta.model).toBe('google/gemma-3-27b-it:free');
    expect(body.meta.requestId).toBeTruthy();
  });
});
