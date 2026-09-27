import imageCompression from 'browser-image-compression';
import { COMPRESSION_OPTIONS, COMPRESSION_TIMEOUT_MS } from './constants';
import { logger } from '@/lib/logger';

export async function compressPhoto(file: File | Blob): Promise<File | Blob> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('compression_timeout')), COMPRESSION_TIMEOUT_MS)
  );
  
  try {
    const fileToCompress = file instanceof File ? file : new File([file], 'photo.jpg', { type: file.type || 'image/jpeg' });
    return await Promise.race([imageCompression(fileToCompress, COMPRESSION_OPTIONS), timeout]);
  } catch (err) {
    logger.warn('image.worker_compression_fallback', { error: err });
    const fileToCompress = file instanceof File ? file : new File([file], 'photo.jpg', { type: file.type || 'image/jpeg' });
    return imageCompression(fileToCompress, { ...COMPRESSION_OPTIONS, useWebWorker: false });
  }
}
