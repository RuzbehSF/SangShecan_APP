# Backend Contract — `POST /api/v1/ocr/extract`

## Overview
All remote Vision-Language Model (VLM) document extraction MUST execute on the ORBIT backend so provider credentials never ship inside the Android/Desktop client.

---

## Request
- **Method & Path:** `POST /api/v1/ocr/extract`
- **Auth Header:** `Authorization: Bearer <jwt>`
- **Content-Type:** `multipart/form-data`
- **Max Payload Size:** `5 MB` (`5 * 1024 * 1024` bytes)

### Multipart Form Fields
| Field | Type | Required | Description |
|---|---|---|---|
| `file` | `Blob / File` (`image/jpeg`) | Yes | Preprocessed RGB JPEG document scan (`<= 1600px` longest edge) |
| `docType` | `string` | Yes | One of: `ORDER_MIX_DESIGN`, `BATCH_TICKET_TRUCKS`, `FRESH_CONCRETE_LOG`, `LAB_BREAK_SHEET`, `PRE_POUR_DISPATCH_CHECKLIST`, `SITE_SAMPLING_LOG`, `LAB_DAILY_BREAK_LOG`, `SITE_FINAL_REPORT`, `DISPATCH_SCHEDULE`, `PROJECT_BREAK_LEDGER` |
| `schemaVersion` | `string` | Yes | Currently `'1'` |

---

## Response (`200 OK`)

```json
{
  "data": {
    "...": "Strict JSON matching OCR_RESPONSE_SCHEMAS[docType]"
  },
  "meta": {
    "provider": "gemini",
    "model": "gemini-2.5-flash",
    "requestId": "req_01J...",
    "latencyMs": 1420
  }
}
```

- `data`: Must strictly conform to `OCR_RESPONSE_SCHEMAS[docType]` (`additionalProperties: false`, every leaf field shaped `{ value, rawText, confidence }`).
- `meta`: Optional telemetry object.

---

## HTTP Status Codes
| Status | Client Classification | Retryable | Meaning |
|---|---|---|---|
| `200` | Success | N/A | Valid JSON extraction envelope returned |
| `400` | `INVALID_RESPONSE` | `false` | Missing/invalid `file`, unsupported `docType`, or unsupported `schemaVersion` |
| `401` / `403` | `UNAUTHORIZED` | `false` | Missing, expired, or unauthorized JWT |
| `413` | `PAYLOAD_TOO_LARGE` | `false` | Uploaded image exceeds `5 MB` |
| `422` | `INVALID_RESPONSE` | `false` | Image unreadable or VLM output failed JSON Schema validation |
| `429` | `RATE_LIMITED` | `true` | Rate limit or VLM quota exceeded |
| `502` / `504` | `SERVER_ERROR` | `true` | Upstream VLM provider failure or gateway timeout |

---

## Reference Server-Side VLM Architecture
1. Validate JWT, multipart size (`<= 5 MB`), MIME type (`image/jpeg` / `image/png` / `image/webp`), and `docType`.
2. Call `buildVlmExtractionPrompt(docType)` (mirrored from `src/features/document-ocr/schemas.ts`) to obtain `{ systemPrompt, userPrompt, responseSchema }`.
3. Invoke the configured Structured-Output VLM provider (Gemini Structured Outputs, OpenAI `json_schema` strict mode, or self-hosted PaddleOCR-VL + JSON formatter) with the image bytes and `responseSchema`.
4. Validate the returned JSON against `OCR_RESPONSE_SCHEMAS[docType]` before returning `200 OK { data, meta }`.
