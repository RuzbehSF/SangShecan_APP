import axios from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/client';
import { ApiError } from '@/shared/api/types';
import {
  blobToBase64,
  classifyOcrHttpError,
  computeScaledDimensions,
  extractDocumentWithOcr,
  getMockOcrPayload,
  isGoogleAppsScriptUrl,
  OcrClientError,
  type OcrDocumentType,
  type PreprocessedDocumentImage,
} from '../index';

function makeDummyPreprocessed(): PreprocessedDocumentImage {
  const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], {
    type: 'image/jpeg',
  });
  return {
    blob,
    mimeType: 'image/jpeg',
    width: 1200,
    height: 1600,
    quality: 0.82,
    originalBytes: 250_000,
    processedBytes: blob.size,
  };
}

describe('Document OCR Client, Image Preprocessor & Mock Fixtures', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('computes scaled dimensions without upscaling small images or accepting invalid bounds', () => {
    // Landscape > 1600
    expect(computeScaledDimensions(3200, 1600, 1600)).toEqual({
      width: 1600,
      height: 800,
      scale: 0.5,
    });
    // Portrait > 1600
    expect(computeScaledDimensions(1500, 3000, 1600)).toEqual({
      width: 800,
      height: 1600,
      scale: 1600 / 3000,
    });
    // Smaller than maxDimension -> no upscale
    expect(computeScaledDimensions(1024, 768, 1600)).toEqual({
      width: 1024,
      height: 768,
      scale: 1,
    });
    // Zero / negative / NaN
    expect(computeScaledDimensions(0, 1000)).toEqual({ width: 0, height: 0, scale: 0 });
    expect(computeScaledDimensions(1000, -5)).toEqual({ width: 0, height: 0, scale: 0 });
    expect(computeScaledDimensions(Number.NaN, 500)).toEqual({ width: 0, height: 0, scale: 0 });
  });

  it('classifies HTTP, network, timeout, and abort errors with accurate retryable flags', () => {
    // Network error (no response)
    const netErr = classifyOcrHttpError({ message: 'Network Error', code: 'ERR_NETWORK' });
    expect(netErr).toBeInstanceOf(OcrClientError);
    expect(netErr.code).toBe('NETWORK_OFFLINE');
    expect(netErr.retryable).toBe(true);

    // Timeout
    const timeoutErr = classifyOcrHttpError({ message: 'timeout of 45000ms exceeded', code: 'ECONNABORTED' });
    expect(timeoutErr.code).toBe('TIMEOUT');
    expect(timeoutErr.retryable).toBe(true);

    // Abort / Cancel
    const cancelErr = classifyOcrHttpError({ name: 'AbortError', code: 'ERR_CANCELED', message: 'canceled' });
    expect(cancelErr.code).toBe('CANCELLED');
    expect(cancelErr.retryable).toBe(false);

    // 401 Unauthorized (via ApiError from shared interceptor)
    const unauthErr = classifyOcrHttpError(new ApiError('لطفاً دوباره وارد شوید', 401));
    expect(unauthErr.code).toBe('UNAUTHORIZED');
    expect(unauthErr.retryable).toBe(false);
    expect(unauthErr.statusCode).toBe(401);

    // 413 Payload Too Large
    const tooLargeErr = classifyOcrHttpError(new ApiError('Too large', 413));
    expect(tooLargeErr.code).toBe('PAYLOAD_TOO_LARGE');
    expect(tooLargeErr.retryable).toBe(false);

    // 422 Unprocessable Entity
    const invalidErr = classifyOcrHttpError(new ApiError('Unprocessable', 422));
    expect(invalidErr.code).toBe('INVALID_RESPONSE');
    expect(invalidErr.retryable).toBe(false);

    // 429 Rate Limited
    const rateErr = classifyOcrHttpError(new ApiError('Too many requests', 429));
    expect(rateErr.code).toBe('RATE_LIMITED');
    expect(rateErr.retryable).toBe(true);

    // 500 & 503 Server errors
    const s500 = classifyOcrHttpError(new ApiError('Server error', 500));
    expect(s500.code).toBe('SERVER_ERROR');
    expect(s500.retryable).toBe(true);

    const s503 = classifyOcrHttpError({ response: { status: 503 } });
    expect(s503.code).toBe('SERVER_ERROR');
    expect(s503.retryable).toBe(true);
  });

  it('extracts and validates all 4 document types in mock mode with engineering warnings', async () => {
    const docTypes: OcrDocumentType[] = [
      'ORDER_MIX_DESIGN',
      'BATCH_TICKET_TRUCKS',
      'FRESH_CONCRETE_LOG',
      'LAB_BREAK_SHEET',
    ];
    const dummyImage = new Blob(['mock'], { type: 'image/jpeg' });

    for (const docType of docTypes) {
      const result = await extractDocumentWithOcr({
        docType,
        image: dummyImage,
        mode: 'mock',
      });
      expect(result.docType).toBe(docType);
      expect(result.meta.source).toBe('mock');
    }

    // Verify FRESH_CONCRETE_LOG fixture triggers ISIRI 6044 warning and low-confidence review gate
    const freshResult = await extractDocumentWithOcr({
      docType: 'FRESH_CONCRETE_LOG',
      image: dummyImage,
      mode: 'mock',
    });
    expect(freshResult.validated.rows[1].waterAddedLiters.isVerified).toBe(false);
    expect(freshResult.validated.rows[1].waterAddedLiters.warnings[0]?.code).toBe(
      'ISIRI_6044_WATER_ADDED',
    );
    expect(freshResult.validated.rows[1].plateNumber.confidence).toBe('low');
    expect(freshResult.reviewSummary.canApply).toBe(false);

    // Verify LAB_BREAK_SHEET fixture triggers kN/MPa mismatch error and auto-compute warning
    const labResult = await extractDocumentWithOcr({
      docType: 'LAB_BREAK_SHEET',
      image: dummyImage,
      mode: 'mock',
    });
    expect(labResult.validated.specimens[1].reportedStrengthMpa.warnings[0]?.code).toBe(
      'STRENGTH_LOAD_MISMATCH',
    );
    expect(labResult.validated.specimens[1].reportedStrengthMpa.warnings[0]?.severity).toBe('error');
    expect(labResult.validated.specimens[2].reportedStrengthMpa.warnings[0]?.code).toBe(
      'STRENGTH_AUTO_COMPUTED_FROM_LOAD',
    );
    expect(labResult.validated.specimens[2].reportedStrengthMpa.value).toBeCloseTo(31, 1);
    expect(labResult.reviewSummary.canApply).toBe(false);
  });

  it('posts multipart FormData to /ocr/extract in server mode and rejects malformed responses', async () => {
    const preprocessed = makeDummyPreprocessed();
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: {
        data: getMockOcrPayload('ORDER_MIX_DESIGN'),
        meta: {
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          requestId: 'req-123',
          latencyMs: 850,
        },
      },
    });

    const result = await extractDocumentWithOcr({
      docType: 'ORDER_MIX_DESIGN',
      image: preprocessed.blob,
      preprocessed,
      mode: 'server',
    });

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [url, body, config] = postSpy.mock.calls[0];
    expect(url).toBe('/ocr/extract');
    expect(body).toBeInstanceOf(FormData);
    const form = body as FormData;
    expect(form.get('docType')).toBe('ORDER_MIX_DESIGN');
    expect(form.get('schemaVersion')).toBe('1');
    expect(form.get('file')).toBeInstanceOf(Blob);
    expect((config?.headers as Record<string, unknown> | undefined)?.['Content-Type']).toBeUndefined();
    expect(config?.skipGlobalErrorToast).toBe(true);
    expect(config?.timeout).toBe(45_000);

    expect(result.meta).toEqual({
      source: 'server',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      requestId: 'req-123',
      latencyMs: 850,
    });
    expect(result.validated.concreteGrade.value).toBe('C30');

    // Malformed / non-object response throws non-retryable INVALID_RESPONSE
    postSpy.mockResolvedValueOnce({ data: 'not-json-object' });
    await expect(
      extractDocumentWithOcr({
        docType: 'ORDER_MIX_DESIGN',
        image: preprocessed.blob,
        preprocessed,
        mode: 'server',
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
      retryable: false,
    });
  });

  it('detects Google Apps Script URLs and encodes blobs to Base64', async () => {
    expect(
      isGoogleAppsScriptUrl(
        'https://script.google.com/macros/s/AKfycbx123/exec',
      ),
    ).toBe(true);
    expect(
      isGoogleAppsScriptUrl(
        'https://script.google.com/macros/s/AKfycbx123/exec/',
      ),
    ).toBe(true);
    expect(isGoogleAppsScriptUrl('https://ocr.example.workers.dev')).toBe(false);
    expect(isGoogleAppsScriptUrl('')).toBe(false);

    const sampleBlob = new Blob([new Uint8Array([79, 82, 66, 73, 84])], {
      type: 'image/jpeg',
    });
    const encoded = await blobToBase64(sampleBlob);
    expect(encoded).toBe(btoa('ORBIT'));
  });

  it('posts Base64 JSON with text/plain;charset=utf-8 to GAS /exec and maps ok:false errors', async () => {
    const gasUrl = 'https://script.google.com/macros/s/AKfycbzTestDeploy/exec';
    vi.stubEnv('VITE_API_BASE_URL', gasUrl);
    const preprocessed = makeDummyPreprocessed();
    const expectedBase64 = await blobToBase64(preprocessed.blob);

    const axiosPostSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: {
        ok: true,
        data: getMockOcrPayload('ORDER_MIX_DESIGN'),
        meta: {
          provider: 'gemini-gas',
          model: 'gemini-2.5-flash',
          requestId: 'gas-req-1',
          latencyMs: 620,
        },
      },
    });

    const result = await extractDocumentWithOcr({
      docType: 'ORDER_MIX_DESIGN',
      image: preprocessed.blob,
      preprocessed,
      mode: 'server',
    });

    expect(axiosPostSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, rawPayload, config] = axiosPostSpy.mock.calls[0];
    expect(calledUrl).toBe(gasUrl);
    expect((config?.headers as Record<string, string>)['Content-Type']).toBe(
      'text/plain;charset=utf-8',
    );
    expect(typeof rawPayload).toBe('string');
    const parsedBody = JSON.parse(rawPayload as string) as Record<string, unknown>;
    expect(parsedBody).toMatchObject({
      action: 'extract',
      docType: 'ORDER_MIX_DESIGN',
      schemaVersion: '1.0',
      mimeType: 'image/jpeg',
      imageBase64: expectedBase64,
    });
    expect(result.meta.provider).toBe('gemini-gas');
    expect(result.validated.concreteGrade.value).toBe('C30');

    const errorCases: Array<{
      httpStatus: number;
      expectedCode: string;
      expectedRetryable: boolean;
    }> = [
      { httpStatus: 401, expectedCode: 'UNAUTHORIZED', expectedRetryable: false },
      { httpStatus: 413, expectedCode: 'PAYLOAD_TOO_LARGE', expectedRetryable: false },
      { httpStatus: 429, expectedCode: 'RATE_LIMITED', expectedRetryable: true },
      { httpStatus: 502, expectedCode: 'SERVER_ERROR', expectedRetryable: true },
    ];

    for (const tc of errorCases) {
      axiosPostSpy.mockResolvedValueOnce({
        data: {
          ok: false,
          error: {
            httpStatus: tc.httpStatus,
            code: 'GAS_ERR',
            message: 'Simulated GAS error',
            retryable: tc.expectedRetryable,
          },
        },
      });

      await expect(
        extractDocumentWithOcr({
          docType: 'ORDER_MIX_DESIGN',
          image: preprocessed.blob,
          preprocessed,
          mode: 'server',
        }),
      ).rejects.toMatchObject({
        code: tc.expectedCode,
        retryable: tc.expectedRetryable,
      });
    }
  });
});
