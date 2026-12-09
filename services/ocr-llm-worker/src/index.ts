import {
  buildVlmExtractionPrompt,
  OCR_RESPONSE_SCHEMAS,
} from '../../../src/features/document-ocr/schemas';
import type { OcrDocumentType } from '../../../src/features/document-ocr/types';

export interface Env {
  GEMINI_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  OCR_API_SECRET?: string;
  GEMINI_PRIMARY_MODEL?: string;
  GEMINI_FALLBACK_MODEL?: string;
  OPENROUTER_FALLBACK_MODEL?: string;
  ALLOWED_ORIGINS?: string;
  MAX_FILE_BYTES?: string;
}

export const SUPPORTED_DOC_TYPES = Object.keys(
  OCR_RESPONSE_SCHEMAS,
) as OcrDocumentType[];

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const DEFAULT_MAX_FILE_BYTES = 5 * 1024 * 1024;
const PROVIDER_TIMEOUT_MS = 35_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const configured = (env.ALLOWED_ORIGINS || '*').trim();
  const requestOrigin = request.headers.get('Origin') || '*';

  let allowOrigin = '*';
  if (configured !== '*') {
    const allowedList = configured
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    allowOrigin = allowedList.includes(requestOrigin)
      ? requestOrigin
      : allowedList[0] || '*';
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, i + CHUNK_SIZE);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) {
    return fenced[1].trim();
  }
  return trimmed;
}

export function sanitizeSchemaForGemini(schema: unknown): Record<string, unknown> {
  if (!isPlainRecord(schema)) {
    return {};
  }

  const out: Record<string, unknown> = {};
  let hasNullable = schema.nullable === true;

  for (const [key, val] of Object.entries(schema)) {
    if (key === '$schema' || key === 'additionalProperties') {
      continue;
    }

    if (key === 'type') {
      if (Array.isArray(val)) {
        const types = val.filter((t): t is string => typeof t === 'string');
        if (types.includes('null')) {
          hasNullable = true;
        }
        const nonNull = types.filter((t) => t !== 'null');
        const chosen = nonNull.includes('number')
          ? 'number'
          : nonNull[0] || 'string';
        out.type = chosen;
      } else {
        out.type = val;
      }
      continue;
    }

    if (key === 'enum' && Array.isArray(val)) {
      const hasNull = val.some((item) => item === null);
      if (hasNull) {
        hasNullable = true;
      }
      out.enum = val.filter((item) => item !== null);
      continue;
    }

    if (key === 'anyOf' && Array.isArray(val)) {
      const nonNullBranches = val.filter(
        (branch) => !(isPlainRecord(branch) && branch.type === 'null'),
      );
      if (nonNullBranches.length < val.length) {
        hasNullable = true;
      }
      if (nonNullBranches.length === 1 && isPlainRecord(nonNullBranches[0])) {
        const merged = sanitizeSchemaForGemini(nonNullBranches[0]);
        Object.assign(out, merged);
      } else if (nonNullBranches.length > 1) {
        out.anyOf = nonNullBranches.map((b) => sanitizeSchemaForGemini(b));
      }
      continue;
    }

    if (key === 'properties' && isPlainRecord(val)) {
      const cleanProps: Record<string, unknown> = {};
      for (const [propName, propSchema] of Object.entries(val)) {
        cleanProps[propName] = sanitizeSchemaForGemini(propSchema);
      }
      out.properties = cleanProps;
      continue;
    }

    if (key === 'items' && isPlainRecord(val)) {
      out.items = sanitizeSchemaForGemini(val);
      continue;
    }

    out[key] = val;
  }

  if (hasNullable) {
    out.nullable = true;
  }

  return out;
}

class ProviderHttpError extends Error {
  readonly status: number;
  readonly provider: string;
  readonly isTimeout: boolean;

  constructor(
    provider: string,
    status: number,
    message: string,
    isTimeout = false,
  ) {
    super(message);
    this.name = 'ProviderHttpError';
    this.provider = provider;
    this.status = status;
    this.isTimeout = isTimeout;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  provider: string,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new ProviderHttpError(
      provider,
      isAbort ? 504 : 502,
      isAbort ? `${provider} timed out` : `${provider} network failure`,
      isAbort,
    );
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  mimeType: string;
  base64Image: string;
  systemPrompt: string;
  userPrompt: string;
  geminiSchema: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`;
  const body = {
    systemInstruction: {
      parts: [{ text: params.systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts: [
          { text: params.userPrompt },
          {
            inlineData: {
              mimeType: params.mimeType,
              data: params.base64Image,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: params.geminiSchema,
    },
  };

  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    'gemini',
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new ProviderHttpError(
      'gemini',
      resp.status,
      `Gemini HTTP ${resp.status}: ${errText.slice(0, 240)}`,
    );
  }

  const payload = (await resp.json().catch(() => null)) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  } | null;

  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new ProviderHttpError('gemini', 422, 'Empty Gemini response text');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripMarkdownJsonFences(rawText));
  } catch {
    throw new ProviderHttpError('gemini', 422, 'Unparseable Gemini JSON output');
  }

  if (!isPlainRecord(parsed)) {
    throw new ProviderHttpError('gemini', 422, 'Gemini output is not a JSON object');
  }

  return parsed;
}

async function callOpenRouter(params: {
  apiKey: string;
  model: string;
  mimeType: string;
  base64Image: string;
  systemPrompt: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const endpoint = 'https://openrouter.ai/api/v1/chat/completions';
  const schemaInstruction = `${params.systemPrompt}\n\nReturn ONLY a single raw JSON object (no markdown) matching this JSON Schema:\n${JSON.stringify(params.responseSchema)}`;

  const body = {
    model: params.model,
    temperature: 0.1,
    messages: [
      { role: 'system', content: schemaInstruction },
      {
        role: 'user',
        content: [
          { type: 'text', text: params.userPrompt },
          {
            type: 'image_url',
            image_url: {
              url: `data:${params.mimeType};base64,${params.base64Image}`,
            },
          },
        ],
      },
    ],
  };

  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
        'HTTP-Referer': 'https://orbit-lab.local',
        'X-Title': 'ORBIT LAB Concrete QC',
      },
      body: JSON.stringify(body),
    },
    'openrouter',
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new ProviderHttpError(
      'openrouter',
      resp.status,
      `OpenRouter HTTP ${resp.status}: ${errText.slice(0, 240)}`,
    );
  }

  const payload = (await resp.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string } }>;
  } | null;

  const rawText = payload?.choices?.[0]?.message?.content;
  if (!rawText) {
    throw new ProviderHttpError('openrouter', 422, 'Empty OpenRouter response text');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripMarkdownJsonFences(rawText));
  } catch {
    throw new ProviderHttpError('openrouter', 422, 'Unparseable OpenRouter JSON output');
  }

  if (!isPlainRecord(parsed)) {
    throw new ProviderHttpError('openrouter', 422, 'OpenRouter output is not a JSON object');
  }

  return parsed;
}

function isRetryableProviderError(err: ProviderHttpError): boolean {
  return err.isTimeout || err.status === 429 || err.status >= 500;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const corsHeaders = buildCorsHeaders(request, env);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method === 'GET' && url.pathname === '/api/v1/health') {
      return jsonResponse(
        {
          status: 'ok',
          configuredProviders: {
            gemini: Boolean(env.GEMINI_API_KEY?.trim()),
            openrouter: Boolean(env.OPENROUTER_API_KEY?.trim()),
          },
          models: {
            geminiPrimary: env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash',
            geminiFallback: env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash-lite',
            openrouterFallback:
              env.OPENROUTER_FALLBACK_MODEL || 'google/gemma-3-27b-it:free',
          },
          supportedDocTypes: SUPPORTED_DOC_TYPES,
        },
        200,
        corsHeaders,
      );
    }

    if (request.method !== 'POST' || url.pathname !== '/api/v1/ocr/extract') {
      return jsonResponse({ error: 'Not Found' }, 404, corsHeaders);
    }

    const expectedSecret = env.OCR_API_SECRET?.trim();
    if (expectedSecret) {
      const authHeader = request.headers.get('Authorization') || '';
      const token = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
      if (token !== expectedSecret) {
        return jsonResponse({ error: 'Unauthorized' }, 401, corsHeaders);
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonResponse(
        { error: 'Expected multipart/form-data payload' },
        400,
        corsHeaders,
      );
    }

    const docTypeRaw = formData.get('docType');
    if (
      typeof docTypeRaw !== 'string' ||
      !SUPPORTED_DOC_TYPES.includes(docTypeRaw as OcrDocumentType)
    ) {
      return jsonResponse(
        { error: `Unsupported or missing docType: ${String(docTypeRaw)}` },
        400,
        corsHeaders,
      );
    }
    const docType = docTypeRaw as OcrDocumentType;

    const fileEntry = formData.get('file');
    if (!fileEntry || typeof fileEntry === 'string') {
      return jsonResponse(
        { error: 'Missing image file in multipart form field "file"' },
        400,
        corsHeaders,
      );
    }

    const file = fileEntry as Blob;
    const mimeType = (file.type || '').toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      return jsonResponse(
        { error: `Unsupported image MIME type: ${mimeType || 'unknown'}` },
        400,
        corsHeaders,
      );
    }

    const maxBytes = Number(env.MAX_FILE_BYTES) || DEFAULT_MAX_FILE_BYTES;
    if (file.size <= 0 || file.size > maxBytes) {
      return jsonResponse(
        { error: `Image size (${file.size} bytes) exceeds limit (${maxBytes} bytes)` },
        413,
        corsHeaders,
      );
    }

    const geminiKey = env.GEMINI_API_KEY?.trim();
    const openrouterKey = env.OPENROUTER_API_KEY?.trim();
    if (!geminiKey && !openrouterKey) {
      return jsonResponse(
        { error: 'No Vision-LLM API key configured on Worker' },
        502,
        corsHeaders,
      );
    }

    const startedAt = Date.now();
    const requestId = crypto.randomUUID();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const base64Image = uint8ArrayToBase64(bytes);

    const { systemPrompt, userPrompt, responseSchema } = buildVlmExtractionPrompt(docType);
    const geminiSchema = sanitizeSchemaForGemini(responseSchema);

    const primaryModel = env.GEMINI_PRIMARY_MODEL || 'gemini-2.5-flash';
    const fallbackModel = env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash-lite';
    const openrouterModel =
      env.OPENROUTER_FALLBACK_MODEL || 'google/gemma-3-27b-it:free';

    let lastError: ProviderHttpError | null = null;

    if (geminiKey) {
      try {
        const data = await callGemini({
          apiKey: geminiKey,
          model: primaryModel,
          mimeType,
          base64Image,
          systemPrompt,
          userPrompt,
          geminiSchema,
        });
        return jsonResponse(
          {
            data,
            meta: {
              provider: 'gemini',
              model: primaryModel,
              requestId,
              latencyMs: Date.now() - startedAt,
            },
          },
          200,
          corsHeaders,
        );
      } catch (err) {
        lastError =
          err instanceof ProviderHttpError
            ? err
            : new ProviderHttpError('gemini', 502, 'Unexpected Gemini error');

        if (isRetryableProviderError(lastError) && fallbackModel !== primaryModel) {
          try {
            const data = await callGemini({
              apiKey: geminiKey,
              model: fallbackModel,
              mimeType,
              base64Image,
              systemPrompt,
              userPrompt,
              geminiSchema,
            });
            return jsonResponse(
              {
                data,
                meta: {
                  provider: 'gemini',
                  model: fallbackModel,
                  requestId,
                  latencyMs: Date.now() - startedAt,
                },
              },
              200,
              corsHeaders,
            );
          } catch (err2) {
            lastError =
              err2 instanceof ProviderHttpError
                ? err2
                : new ProviderHttpError('gemini', 502, 'Unexpected Gemini fallback error');
          }
        }
      }
    }

    if (openrouterKey && (!lastError || isRetryableProviderError(lastError))) {
      try {
        const data = await callOpenRouter({
          apiKey: openrouterKey,
          model: openrouterModel,
          mimeType,
          base64Image,
          systemPrompt,
          userPrompt,
          responseSchema,
        });
        return jsonResponse(
          {
            data,
            meta: {
              provider: 'openrouter',
              model: openrouterModel,
              requestId,
              latencyMs: Date.now() - startedAt,
            },
          },
          200,
          corsHeaders,
        );
      } catch (err) {
        lastError =
          err instanceof ProviderHttpError
            ? err
            : new ProviderHttpError('openrouter', 502, 'Unexpected OpenRouter error');
      }
    }

    const status =
      lastError?.status === 429
        ? 429
        : lastError?.status === 422
          ? 422
          : lastError?.isTimeout
            ? 504
            : 502;

    return jsonResponse(
      {
        error: lastError?.message || 'Vision-LLM extraction failed',
        requestId,
      },
      status,
      corsHeaders,
    );
  },
};
