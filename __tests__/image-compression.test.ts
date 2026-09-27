import { describe, it, expect, vi, beforeEach } from 'vitest';
import { compressPhoto } from '@/lib/image-compression';
import * as imageCompressionModule from 'browser-image-compression';
import { logger } from '@/lib/logger';

vi.mock('browser-image-compression', () => {
  return {
    default: vi.fn(),
  };
});

// The fallback is asserted through the logger rather than through console, so
// the test states "this was reported" instead of pinning which sink it reached.
// It also keeps the fake-timer case away from IndexedDB.
vi.mock('@/lib/logger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

describe('compressPhoto', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('compresses a file successfully within the timeout', async () => {
    const fakeFile = new File(['dummy content'], 'photo.jpg', { type: 'image/jpeg' });
    const fakeCompressedFile = new File(['compressed content'], 'photo.jpg', { type: 'image/jpeg' });
    
    // Default mock implementation resolves immediately
    vi.mocked(imageCompressionModule.default).mockResolvedValueOnce(fakeCompressedFile);

    const result = await compressPhoto(fakeFile);
    
    expect(result).toBe(fakeCompressedFile);
    expect(imageCompressionModule.default).toHaveBeenCalledTimes(1);
    expect(imageCompressionModule.default).toHaveBeenCalledWith(
      expect.any(File),
      expect.objectContaining({ useWebWorker: true })
    );
  });

  it('falls back to main thread if WebWorker compression fails', async () => {
    const fakeFile = new File(['dummy content'], 'photo.jpg', { type: 'image/jpeg' });
    const fakeCompressedFile = new File(['compressed content main thread'], 'photo.jpg', { type: 'image/jpeg' });
    
    // First call (WebWorker) rejects
    vi.mocked(imageCompressionModule.default).mockRejectedValueOnce(new Error('WebWorker crash'));
    // Second call (Main thread) succeeds
    vi.mocked(imageCompressionModule.default).mockResolvedValueOnce(fakeCompressedFile);


    const result = await compressPhoto(fakeFile);

    expect(result).toBe(fakeCompressedFile);
    expect(logger.warn).toHaveBeenCalledWith(
      'image.worker_compression_fallback',
      expect.objectContaining({ error: expect.any(Error) })
    );
    expect(imageCompressionModule.default).toHaveBeenCalledTimes(2);
    expect(imageCompressionModule.default).toHaveBeenLastCalledWith(
      expect.any(File),
      expect.objectContaining({ useWebWorker: false })
    );

  });

  it('falls back to main thread if compression times out (12s)', async () => {
    vi.useFakeTimers();

    const fakeFile = new File(['dummy content'], 'photo.jpg', { type: 'image/jpeg' });
    const fakeCompressedFile = new File(['compressed content main thread'], 'photo.jpg', { type: 'image/jpeg' });
    
    // First call (WebWorker) hangs forever
    vi.mocked(imageCompressionModule.default).mockImplementationOnce(() => new Promise(() => {}));
    
    // Second call (Main thread) succeeds
    vi.mocked(imageCompressionModule.default).mockResolvedValueOnce(fakeCompressedFile);


    // Start compression
    const promise = compressPhoto(fakeFile);

    // Fast-forward time past 12 seconds
    await vi.runAllTimersAsync();

    const result = await promise;

    expect(result).toBe(fakeCompressedFile);
    expect(logger.warn).toHaveBeenCalledWith(
      'image.worker_compression_fallback',
      expect.objectContaining({ error: expect.any(Error) })
    );
    expect(imageCompressionModule.default).toHaveBeenCalledTimes(2);

    vi.useRealTimers();
  });
});
