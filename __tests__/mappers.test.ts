/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { mapOfflineSubmissionToDB } from '@/lib/mappers';
import type { OfflineSubmission } from '@/lib/db';

describe('mapOfflineSubmissionToDB', () => {
  const baseItem: OfflineSubmission = {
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

  // The columns that actually exist on public.submissions, per
  // 20240325000004_submissions_and_photos.sql plus 000008's hash columns.
  // Kept as data rather than inferred, so this test fails loudly if the mapper
  // starts emitting something the table does not have.
  const SUBMISSIONS_COLUMNS = new Set([
    'id', 'field_worker_id', 'field_worker_project_id', 'allocation_id',
    'shop_name', 'shop_phone', 'length_ft', 'height_ft', 'sq_feet',
    'before_photo_url', 'after_photo_url', 'before_photo_hash',
    'after_photo_hash', 'latitude', 'longitude', 'location_name',
    'captured_at', 'submitted_at', 'entry_number', 'status', 'created_at',
    'before_photo_client_hash', 'after_photo_client_hash',
    'photo_hash_mismatch',
    // 20240325000011. The latter two are set by the database, never sent.
    'gps_accuracy_m', 'server_received_at', 'location_imprecise',
  ]);

  // The regression guard for the bug that made every offline sync fail. The
  // mapper sent `photo_url`, a column that has never existed, and PostgREST
  // rejects the whole insert with PGRST204 rather than ignoring the extra key.
  // Nothing caught it because SyncEngine.test.ts mocks supabase.from()
  // entirely, so no test ever compared the payload to the real schema.
  it('sends the device accuracy, including a reading of zero', () => {
    expect(mapOfflineSubmissionToDB({ ...baseItem, gps_accuracy_m: 12.5 }, {}).gps_accuracy_m).toBe(12.5);
    // `||` would have discarded this; 0 m is a real reading, not a missing one.
    expect(mapOfflineSubmissionToDB({ ...baseItem, gps_accuracy_m: 0 }, {}).gps_accuracy_m).toBe(0);
    // Absent stays absent rather than becoming a number.
    expect(mapOfflineSubmissionToDB(baseItem, {}).gps_accuracy_m).toBeNull();
  });

  // The database owns these two: a BEFORE INSERT trigger assigns both and
  // overwrites whatever arrives. Sending them would imply the client has a say.
  it('never sends server_received_at or location_imprecise', () => {
    const result = mapOfflineSubmissionToDB(
      { ...baseItem, gps_accuracy_m: 3000 } as never,
      {},
    ) as Record<string, unknown>;
    expect('server_received_at' in result).toBe(false);
    expect('location_imprecise' in result).toBe(false);
  });

  it('emits no column that submissions does not have', () => {
    const result = mapOfflineSubmissionToDB(
      { ...baseItem, allocation_id: 'alloc-1', field_worker_project_id: 'proj-1' },
      { before: 'https://example.com/b.jpg', after: 'https://example.com/a.jpg' },
    );

    const unknown = Object.keys(result).filter((k) => !SUBMISSIONS_COLUMNS.has(k));
    expect(unknown).toEqual([]);
  });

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

  // Removed: 'sets legacy photo_url from before photo URL'.
  //
  // It asserted the defect. submissions has no photo_url column and never had
  // one, so PostgREST rejected every insert carrying it (PGRST204) and every
  // offline sync failed. The `as any` in that assertion is precisely what let
  // the payload escape the compiler's notice. Replaced by
  // 'emits no column that submissions does not have' above.

  it('handles null/undefined gracefully', () => {
    const minimalItem = {
      field_worker_id: 'worker-1',
    } as OfflineSubmission;
    const result = mapOfflineSubmissionToDB(minimalItem, {});
    expect(result.field_worker_id).toBe('worker-1');
    expect(result.shop_name).toBeNull();
    expect(result.sq_feet).toBeNull();
    expect(result.entry_number).toBe(1);
  });
});
