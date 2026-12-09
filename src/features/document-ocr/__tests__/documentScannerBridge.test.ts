import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  base64ToBlob,
  isNativeDocumentScannerAvailable,
  NativeScanError,
  scanDocumentWithNativeScanner,
  type OrbitNativeScannerBridge,
} from '../nativeDocumentScanner';

describe('Native Android ML Kit Document Scanner Bridge', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects native scanner availability safely across web, non-GMS, and GMS Android', () => {
    expect(isNativeDocumentScannerAvailable()).toBe(false);

    vi.stubGlobal('window', {
      OrbitNativeScanner: {
        isAvailable: () => false,
        startScan: vi.fn(),
        consumeScanBase64: vi.fn(),
      } satisfies OrbitNativeScannerBridge,
    });
    expect(isNativeDocumentScannerAvailable()).toBe(false);

    vi.stubGlobal('window', {
      OrbitNativeScanner: {
        isAvailable: () => true,
        startScan: vi.fn(),
        consumeScanBase64: vi.fn(),
      } satisfies OrbitNativeScannerBridge,
    });
    expect(isNativeDocumentScannerAvailable()).toBe(true);
  });

  it('decodes base64 strings into byte-exact Blobs', async () => {
    const rawBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const b64 = Buffer.from(rawBytes).toString('base64');
    const blob = base64ToBlob(b64, 'image/jpeg');

    expect(blob.type).toBe('image/jpeg');
    expect(blob.size).toBe(rawBytes.length);
    const decoded = new Uint8Array(await blob.arrayBuffer());
    expect(Array.from(decoded)).toEqual(Array.from(rawBytes));
  });

  it('completes success flow via token handoff and supports cancel/error/busy recovery', async () => {
    const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const b64 = Buffer.from(jpegBytes).toString('base64');

    const mockWindow: Record<string, unknown> = {};
    const bridge: OrbitNativeScannerBridge = {
      isAvailable: () => true,
      startScan: vi.fn((requestId: string) => {
        const cb = mockWindow.__orbitNativeScannerCallback as
          | ((payload: Record<string, unknown>) => void)
          | undefined;
        queueMicrotask(() => {
          cb?.({
            requestId,
            status: 'ok',
            scanToken: 'tok_abc12345',
            mimeType: 'image/jpeg',
            width: 1200,
            height: 1600,
            sizeBytes: jpegBytes.length,
          });
        });
      }),
      consumeScanBase64: vi.fn(() => b64),
    };
    mockWindow.OrbitNativeScanner = bridge;
    vi.stubGlobal('window', mockWindow);

    // 1. Success flow
    const result = await scanDocumentWithNativeScanner();
    expect(result.file).toBeInstanceOf(File);
    expect(result.file.name).toBe('scanned-document.jpg');
    expect(result.width).toBe(1200);
    expect(result.height).toBe(1600);
    expect(bridge.consumeScanBase64).toHaveBeenCalledWith('tok_abc12345');

    // 2. Concurrent BUSY rejection while scan in progress
    bridge.startScan = vi.fn(); // never calls callback immediately
    const hangingPromise = scanDocumentWithNativeScanner();
    await expect(scanDocumentWithNativeScanner()).rejects.toMatchObject({
      code: 'BUSY',
    });

    // Resolve hanging scan with cancelled and verify subsequent scan works cleanly
    const activeCb = mockWindow.__orbitNativeScannerCallback as (
      payload: Record<string, unknown>,
    ) => void;
    const hangingReqId = (bridge.startScan as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    activeCb({ requestId: hangingReqId, status: 'cancelled' });
    await expect(hangingPromise).rejects.toBeInstanceOf(NativeScanError);

    // 3. Error & READ_FAILED flows
    bridge.startScan = vi.fn((requestId: string) => {
      const cb = mockWindow.__orbitNativeScannerCallback as (
        payload: Record<string, unknown>,
      ) => void;
      queueMicrotask(() => {
        cb({
          requestId,
          status: 'error',
          code: 'SCANNER_FAILED',
          message: 'Play Services error',
        });
      });
    });
    await expect(scanDocumentWithNativeScanner()).rejects.toMatchObject({
      code: 'SCANNER_FAILED',
    });

    bridge.startScan = vi.fn((requestId: string) => {
      const cb = mockWindow.__orbitNativeScannerCallback as (
        payload: Record<string, unknown>,
      ) => void;
      queueMicrotask(() => {
        cb({ requestId, status: 'ok' }); // missing scanToken
      });
    });
    await expect(scanDocumentWithNativeScanner()).rejects.toMatchObject({
      code: 'READ_FAILED',
    });
  });
});
