import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  OCR_RESPONSE_SCHEMAS,
  buildVlmExtractionPrompt,
} from '../../src/features/document-ocr/schemas.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_PATH = path.join(__dirname, 'dist', 'Code.gs');

/**
 * Strips JSON Schema keywords unsupported by Gemini's OpenAPI 3.0 responseSchema
 * (`$schema`, `additionalProperties`, `default`) and converts array `type` with
 * `'null'` into `{ type, nullable: true }`.
 */
export function sanitizeSchemaForGemini(node) {
  if (Array.isArray(node)) {
    return node.map((item) => sanitizeSchemaForGemini(item));
  }
  if (!node || typeof node !== 'object') {
    return node;
  }

  const result = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === '$schema' || key === 'additionalProperties' || key === 'default') {
      continue;
    }

    if (key === 'type' && Array.isArray(value)) {
      const hasNull = value.includes('null');
      const nonNull = value.filter((t) => t !== 'null');
      if (nonNull.length === 1) {
        result.type = nonNull[0];
      } else if (nonNull.length > 1) {
        result.type = nonNull;
      }
      if (hasNull) {
        result.nullable = true;
      }
      continue;
    }

    result[key] = sanitizeSchemaForGemini(value);
  }
  return result;
}

export function buildGasSpecs() {
  const specs = {};
  for (const docType of Object.keys(OCR_RESPONSE_SCHEMAS)) {
    const prompt = buildVlmExtractionPrompt(docType);
    specs[docType] = {
      systemPrompt: prompt.systemPrompt,
      userPrompt: prompt.userPrompt,
      geminiSchema: sanitizeSchemaForGemini(prompt.responseSchema),
    };
  }
  return specs;
}

export function renderGasSource(specs) {
  const specsJson = JSON.stringify(specs, null, 2);

  return `/**
 * ORBIT LAB — Google Apps Script Vision-LLM OCR Backend
 * AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.
 * Source: src/features/document-ocr/schemas.ts
 * Build:  npm run build:gas
 */

var OCR_CONFIG = {
  MAX_DECODED_BYTES: 3 * 1024 * 1024,
  GEMINI_PRIMARY_MODEL: 'gemini-2.5-flash',
  GEMINI_FALLBACK_MODEL: 'gemini-2.5-flash-lite',
  OPENROUTER_FALLBACK_MODEL: 'google/gemma-3-27b-it:free'
};

var DOC_SPECS = ${specsJson};

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function errorEnvelope_(httpStatus, code, message, retryable, requestId) {
  return jsonResponse_({
    ok: false,
    error: {
      httpStatus: httpStatus,
      code: code,
      message: message,
      retryable: Boolean(retryable)
    },
    meta: {
      requestId: requestId || ''
    }
  });
}

function getScriptConfig_() {
  var props = PropertiesService.getScriptProperties();
  return {
    geminiApiKey: (props.getProperty('GEMINI_API_KEY') || '').trim(),
    openRouterApiKey: (props.getProperty('OPENROUTER_API_KEY') || '').trim(),
    sharedSecret: (props.getProperty('OCR_SHARED_SECRET') || '').trim(),
    geminiPrimaryModel: (props.getProperty('GEMINI_PRIMARY_MODEL') || OCR_CONFIG.GEMINI_PRIMARY_MODEL).trim(),
    geminiFallbackModel: (props.getProperty('GEMINI_FALLBACK_MODEL') || OCR_CONFIG.GEMINI_FALLBACK_MODEL).trim(),
    openRouterModel: (props.getProperty('OPENROUTER_FALLBACK_MODEL') || OCR_CONFIG.OPENROUTER_FALLBACK_MODEL).trim()
  };
}

function verifyConfiguration() {
  var cfg = getScriptConfig_();
  var summary = {
    ok: Boolean(cfg.geminiApiKey),
    hasGeminiKey: Boolean(cfg.geminiApiKey),
    hasOpenRouterKey: Boolean(cfg.openRouterApiKey),
    hasSharedSecret: Boolean(cfg.sharedSecret),
    geminiPrimaryModel: cfg.geminiPrimaryModel,
    geminiFallbackModel: cfg.geminiFallbackModel,
    openRouterModel: cfg.openRouterModel,
    supportedDocTypes: Object.keys(DOC_SPECS)
  };
  if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
    Logger.log('ORBIT LAB GAS Config: ' + JSON.stringify(summary));
  }
  return summary;
}

function doGet() {
  var cfg = getScriptConfig_();
  return jsonResponse_({
    ok: true,
    service: 'orbit-lab-ocr-gas',
    version: '1.0',
    supportedDocTypes: Object.keys(DOC_SPECS),
    hasGeminiKey: Boolean(cfg.geminiApiKey),
    hasOpenRouterKey: Boolean(cfg.openRouterApiKey)
  });
}

function stripDataUrlPrefix_(base64Input) {
  var trimmed = String(base64Input || '').trim();
  var commaIdx = trimmed.indexOf(',');
  if (trimmed.indexOf('data:') === 0 && commaIdx !== -1) {
    return trimmed.slice(commaIdx + 1).trim();
  }
  return trimmed;
}

function estimateDecodedBytes_(cleanBase64) {
  var len = cleanBase64.length;
  var padding = 0;
  if (len >= 2 && cleanBase64.charAt(len - 1) === '=') padding++;
  if (len >= 2 && cleanBase64.charAt(len - 2) === '=') padding++;
  return Math.floor((len * 3) / 4) - padding;
}

function parseModelJsonText_(text) {
  var cleaned = String(text || '').trim();
  if (cleaned.indexOf('\`\`\`') === 0) {
    cleaned = cleaned
      .replace(/^\`\`\`(?:json)?\\s*/i, '')
      .replace(/\\s*\`\`\`$/i, '')
      .trim();
  }
  return JSON.parse(cleaned);
}

function callGeminiModel_(apiKey, modelName, spec, mimeType, cleanBase64) {
  var url =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(modelName) +
    ':generateContent?key=' +
    encodeURIComponent(apiKey);

  var payload = {
    systemInstruction: {
      parts: [{ text: spec.systemPrompt }]
    },
    contents: [
      {
        role: 'user',
        parts: [
          { text: spec.userPrompt },
          {
            inlineData: {
              mimeType: mimeType,
              data: cleanBase64
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: spec.geminiSchema
    }
  };

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var status = res.getResponseCode();
  var rawText = res.getContentText();
  if (status < 200 || status >= 300) {
    return {
      ok: false,
      httpStatus: status === 429 ? 429 : status >= 500 ? 502 : status,
      code: status === 429 ? 'RATE_LIMITED' : 'GEMINI_ERROR',
      message: 'Gemini (' + modelName + ') HTTP ' + status + ': ' + rawText.slice(0, 300),
      retryable: status === 429 || status >= 500
    };
  }

  try {
    var parsed = JSON.parse(rawText);
    var candidateText =
      parsed &&
      parsed.candidates &&
      parsed.candidates[0] &&
      parsed.candidates[0].content &&
      parsed.candidates[0].content.parts &&
      parsed.candidates[0].content.parts[0] &&
      parsed.candidates[0].content.parts[0].text;

    if (!candidateText) {
      return {
        ok: false,
        httpStatus: 502,
        code: 'EMPTY_MODEL_RESPONSE',
        message: 'Gemini (' + modelName + ') returned empty content',
        retryable: true
      };
    }

    return {
      ok: true,
      provider: 'gemini-gas',
      model: modelName,
      data: parseModelJsonText_(candidateText)
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 502,
      code: 'MODEL_JSON_PARSE_ERROR',
      message: 'Gemini (' + modelName + ') JSON parse error: ' + String(err),
      retryable: true
    };
  }
}

function callOpenRouterModel_(apiKey, modelName, spec, mimeType, cleanBase64) {
  var url = 'https://openrouter.ai/api/v1/chat/completions';
  var schemaInstruction =
    spec.userPrompt +
    '\\n\\nReturn ONLY valid JSON matching this schema:\\n' +
    JSON.stringify(spec.geminiSchema);

  var payload = {
    model: modelName,
    temperature: 0.1,
    messages: [
      { role: 'system', content: spec.systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: schemaInstruction },
          {
            type: 'image_url',
            image_url: { url: 'data:' + mimeType + ';base64,' + cleanBase64 }
          }
        ]
      }
    ]
  };

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      'X-Title': 'ORBIT LAB OCR'
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var status = res.getResponseCode();
  var rawText = res.getContentText();
  if (status < 200 || status >= 300) {
    return {
      ok: false,
      httpStatus: status === 429 ? 429 : status >= 500 ? 502 : status,
      code: status === 429 ? 'RATE_LIMITED' : 'OPENROUTER_ERROR',
      message: 'OpenRouter (' + modelName + ') HTTP ' + status + ': ' + rawText.slice(0, 300),
      retryable: status === 429 || status >= 500
    };
  }

  try {
    var parsed = JSON.parse(rawText);
    var msgContent =
      parsed &&
      parsed.choices &&
      parsed.choices[0] &&
      parsed.choices[0].message &&
      parsed.choices[0].message.content;

    if (!msgContent) {
      return {
        ok: false,
        httpStatus: 502,
        code: 'EMPTY_MODEL_RESPONSE',
        message: 'OpenRouter returned empty content',
        retryable: true
      };
    }

    return {
      ok: true,
      provider: 'openrouter-gas',
      model: modelName,
      data: parseModelJsonText_(msgContent)
    };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 502,
      code: 'MODEL_JSON_PARSE_ERROR',
      message: 'OpenRouter JSON parse error: ' + String(err),
      retryable: true
    };
  }
}

function doPost(e) {
  var startedAt = Date.now();
  var requestId = Utilities.getUuid();
  var body;

  try {
    var rawContents = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!rawContents) {
      return errorEnvelope_(400, 'EMPTY_BODY', 'Request body is empty.', false, requestId);
    }
    body = JSON.parse(rawContents);
  } catch (parseErr) {
    return errorEnvelope_(400, 'INVALID_JSON', 'Invalid JSON payload.', false, requestId);
  }

  var cfg = getScriptConfig_();

  if (cfg.sharedSecret && String(body.apiSecret || '').trim() !== cfg.sharedSecret) {
    return errorEnvelope_(401, 'UNAUTHORIZED', 'Invalid or missing apiSecret.', false, requestId);
  }

  var docType = String(body.docType || '').trim();
  var spec = DOC_SPECS[docType];
  if (!spec) {
    return errorEnvelope_(400, 'INVALID_DOC_TYPE', 'Unsupported docType: ' + docType, false, requestId);
  }

  var cleanBase64 = stripDataUrlPrefix_(body.imageBase64);
  if (!cleanBase64) {
    return errorEnvelope_(400, 'MISSING_IMAGE', 'imageBase64 is required.', false, requestId);
  }

  if (estimateDecodedBytes_(cleanBase64) > OCR_CONFIG.MAX_DECODED_BYTES) {
    return errorEnvelope_(
      413,
      'PAYLOAD_TOO_LARGE',
      'Image exceeds 3 MB decoded limit.',
      false,
      requestId
    );
  }

  var mimeType = String(body.mimeType || 'image/jpeg').trim() || 'image/jpeg';
  var attempts = [];

  if (cfg.geminiApiKey) {
    var primaryRes = callGeminiModel_(
      cfg.geminiApiKey,
      cfg.geminiPrimaryModel,
      spec,
      mimeType,
      cleanBase64
    );
    if (primaryRes.ok) {
      return jsonResponse_({
        ok: true,
        data: primaryRes.data,
        meta: {
          provider: primaryRes.provider,
          model: primaryRes.model,
          requestId: requestId,
          latencyMs: Date.now() - startedAt
        }
      });
    }
    attempts.push(primaryRes);

    var fallbackRes = callGeminiModel_(
      cfg.geminiApiKey,
      cfg.geminiFallbackModel,
      spec,
      mimeType,
      cleanBase64
    );
    if (fallbackRes.ok) {
      return jsonResponse_({
        ok: true,
        data: fallbackRes.data,
        meta: {
          provider: fallbackRes.provider,
          model: fallbackRes.model,
          requestId: requestId,
          latencyMs: Date.now() - startedAt
        }
      });
    }
    attempts.push(fallbackRes);
  }

  if (cfg.openRouterApiKey) {
    var orRes = callOpenRouterModel_(
      cfg.openRouterApiKey,
      cfg.openRouterModel,
      spec,
      mimeType,
      cleanBase64
    );
    if (orRes.ok) {
      return jsonResponse_({
        ok: true,
        data: orRes.data,
        meta: {
          provider: orRes.provider,
          model: orRes.model,
          requestId: requestId,
          latencyMs: Date.now() - startedAt
        }
      });
    }
    attempts.push(orRes);
  }

  if (attempts.length === 0) {
    return errorEnvelope_(
      500,
      'MISSING_API_KEY',
      'No GEMINI_API_KEY or OPENROUTER_API_KEY configured in Script Properties.',
      true,
      requestId
    );
  }

  var lastErr = attempts[attempts.length - 1];
  return errorEnvelope_(
    lastErr.httpStatus || 502,
    lastErr.code || 'UPSTREAM_FAILED',
    lastErr.message || 'All Vision-LLM providers failed.',
    lastErr.retryable !== false,
    requestId
  );
}
`;
}

async function main() {
  const specs = buildGasSpecs();
  const source = renderGasSource(specs);
  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, source, 'utf8');
  console.log(
    `Generated ${OUTPUT_PATH} (${Object.keys(specs).length} document types, ${Buffer.byteLength(source, 'utf8')} bytes)`,
  );
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
