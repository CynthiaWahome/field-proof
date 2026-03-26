/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { mapOfflineSubmissionToDB } from '@/lib/mappers';

describe('mapOfflineSubmissionToDB', () => {
  const baseItem: any = {
    field_worker_id: 'worker-1',
    shop_name: 'Test Shop',
    shop_phone: '0712345678',
    sq_feet: 120,
    length_ft: 12,
    height_ft: 10,
    before_photo_hash: 'abc123',
    after_photo_hash: 'def456',
    latitude: -1.2921,
    longitude: 36.8219,
    captured_at: '2026-03-25T10:00:00Z',
    entry_number: 1,
  };

  it('maps all required fields', () => {
    const result = mapOfflineSubmissionToDB(baseItem, {});
    expect(result.field_worker_id).toBe('worker-1');
    expect(result.shop_name).toBe('Test Shop');
    expect(result.sq_feet).toBe(120);
    expect(result.length_ft).toBe(12);
    expect(result.height_ft).toBe(10);
    expect(result.entry_number).toBe(1);
    expect(result.status).toBe('pending');
    expect(result.submitted_at).toBeDefined();
  });

  it('uses provided photo URLs over item URLs', () => {
    const result = mapOfflineSubmissionToDB(baseItem, {
      before: 'https://cdn.example.com/before.jpg',
      after: 'https://cdn.example.com/after.jpg',
    });
    expect(result.before_photo_url).toBe('https://cdn.example.com/before.jpg');
    expect(result.after_photo_url).toBe('https://cdn.example.com/after.jpg');
  });

  it('falls back to item photo URLs when none provided', () => {
    const itemWithUrls = {
      ...baseItem,
      before_photo_url: 'https://old.com/before.jpg',
      after_photo_url: 'https://old.com/after.jpg',
    };
    const result = mapOfflineSubmissionToDB(itemWithUrls, {});
    expect(result.before_photo_url).toBe('https://old.com/before.jpg');
    expect(result.after_photo_url).toBe('https://old.com/after.jpg');
  });

  it('includes allocation_id and field_worker_project_id when present', () => {
    const itemWithIds = {
      ...baseItem,
      allocation_id: 'alloc-1',
      field_worker_project_id: 'proj-1',
    };
    const result = mapOfflineSubmissionToDB(itemWithIds, {});
    expect(result.allocation_id).toBe('alloc-1');
    expect(result.field_worker_project_id).toBe('proj-1');
  });

  it('excludes allocation_id when not present', () => {
    const result = mapOfflineSubmissionToDB(baseItem, {});
    expect(result.allocation_id).toBeUndefined();
  });

  it('sets legacy photo_url from before photo URL', () => {
    const result = mapOfflineSubmissionToDB(baseItem, {
      before: 'https://cdn.example.com/before.jpg',
    });
    expect((result as any).photo_url).toBe('https://cdn.example.com/before.jpg');
  });

  it('handles null/undefined gracefully', () => {
    const minimalItem: any = {
      field_worker_id: 'worker-1',
    };
    const result = mapOfflineSubmissionToDB(minimalItem, {});
    expect(result.field_worker_id).toBe('worker-1');
    expect(result.shop_name).toBeNull();
    expect(result.sq_feet).toBeNull();
    expect(result.entry_number).toBe(1);
  });
});
