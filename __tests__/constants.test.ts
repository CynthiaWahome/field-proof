/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import {
  SYNC_TIMEOUT_MS,
  MAX_PHOTO_SIZE,
  PHOTO_MAX_W,
  PHOTO_MAX_H,
  SYNC_INTERVAL_MS,
  INITIAL_SYNC_DELAY_MS,
  PHOTO_STORAGE_BUCKET,
  COMPRESSION_OPTIONS,
  NOMINATIM_BASE_URL,
} from '@/lib/constants';

describe('Constants', () => {
  it('exports SYNC_TIMEOUT_MS as 45000', () => {
    expect(SYNC_TIMEOUT_MS).toBe(45000);
  });

  it('exports MAX_PHOTO_SIZE as 10MB', () => {
    expect(MAX_PHOTO_SIZE).toBe(10 * 1024 * 1024);
  });

  it('exports PHOTO_MAX_W and PHOTO_MAX_H for report rendering', () => {
    expect(PHOTO_MAX_W).toBe(240);
    expect(PHOTO_MAX_H).toBe(180);
  });

  it('exports SYNC_INTERVAL_MS as 15000', () => {
    expect(SYNC_INTERVAL_MS).toBe(15000);
  });

  it('exports INITIAL_SYNC_DELAY_MS as 2500', () => {
    expect(INITIAL_SYNC_DELAY_MS).toBe(2500);
  });

  it('exports PHOTO_STORAGE_BUCKET as photos', () => {
    expect(PHOTO_STORAGE_BUCKET).toBe('photos');
  });

  it('exports COMPRESSION_OPTIONS with correct defaults', () => {
    expect(COMPRESSION_OPTIONS).toEqual({
      maxSizeMB: 0.25,
      maxWidthOrHeight: 1280,
      initialQuality: 0.82,
      fileType: 'image/jpeg',
      useWebWorker: true,
    });
  });

  it('exports NOMINATIM_BASE_URL', () => {
    expect(NOMINATIM_BASE_URL).toContain('nominatim.openstreetmap.org');
  });
});
