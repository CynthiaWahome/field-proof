import imageCompression from 'browser-image-compression';

const COMPRESSION_OPTIONS = {
  maxSizeMB: 0.25,
  maxWidthOrHeight: 1280,
  initialQuality: 0.82,
  fileType: 'image/jpeg',
  useWebWorker: true,
};

export async function compressPhoto(file: File | Blob): Promise<File | Blob> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('compression_timeout')), 12_000)
  );
  
  try {
    const fileToCompress = file instanceof File ? file : new File([file], 'photo.jpg', { type: file.type || 'image/jpeg' });
    return await Promise.race([imageCompression(fileToCompress, COMPRESSION_OPTIONS), timeout]);
  } catch (err) {
    console.warn('WebWorker compression failed or timed out, falling back to main thread', err);
    const fileToCompress = file instanceof File ? file : new File([file], 'photo.jpg', { type: file.type || 'image/jpeg' });
    return imageCompression(fileToCompress, { ...COMPRESSION_OPTIONS, useWebWorker: false });
  }
}
