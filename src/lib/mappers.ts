import { TablesInsert } from '@/integrations/supabase/types';
import { OfflineSubmission } from './db';

export function mapOfflineSubmissionToDB(item: OfflineSubmission, urls: { before?: string | null, after?: string | null }): TablesInsert<'submissions'> {
  const insertData: TablesInsert<'submissions'> = {
    field_worker_id: item.field_worker_id,
    shop_name: item.shop_name || null,
    shop_phone: item.shop_phone || null,
    sq_feet: item.sq_feet || null,
    length_ft: item.length_ft || null,
    height_ft: item.height_ft || null,
    before_photo_url: urls.before || item.before_photo_url || null,
    after_photo_url: urls.after || item.after_photo_url || null,
    // Server-computed, authoritative. Absent until the upload-photo function
    // has run, which is why these are mapped from the record rather than
    // recomputed here.
    before_photo_hash: item.before_photo_hash || null,
    after_photo_hash: item.after_photo_hash || null,
    before_photo_client_hash: item.before_photo_client_hash || null,
    after_photo_client_hash: item.after_photo_client_hash || null,
    photo_hash_mismatch: item.photo_hash_mismatch ?? false,
    latitude: item.latitude || null,
    longitude: item.longitude || null,
    // `??` rather than `||`: an accuracy of 0 is a real reading, and `||` would
    // discard it. server_received_at and location_imprecise are deliberately
    // absent -- the database sets both and overwrites anything sent.
    gps_accuracy_m: item.gps_accuracy_m ?? null,
    location_name: item.location_name || null,
    captured_at: item.captured_at || null,
    entry_number: item.entry_number || 1,
    status: 'pending',
    submitted_at: new Date().toISOString(),
  };

  if (item.allocation_id) {
    insertData.allocation_id = item.allocation_id;
  }

  if (item.field_worker_project_id) {
    insertData.field_worker_project_id = item.field_worker_project_id;
  }

  return insertData;
}

/**
 * Mapper: Database Row -> UI Object
 * Handles local blob URL creation for un-synced photos.
 */
export function mapOfflineSubmissionToUI(row: OfflineSubmission) {
  const beforeBlobUrl = row.before_photo_blob instanceof Blob
    ? URL.createObjectURL(row.before_photo_blob)
    : null;
  const afterBlobUrl = row.after_photo_blob instanceof Blob
    ? URL.createObjectURL(row.after_photo_blob)
    : null;

  return {
    id: `local-${row.localId}`,
    shop_name: row.shop_name,
    shop_phone: null,
    sq_feet: row.sq_feet,
    length_ft: row.length_ft,
    height_ft: row.height_ft,
    latitude: row.latitude,
    longitude: row.longitude,
    location_name: row.location_name || null,
    before_photo_url: beforeBlobUrl || row.before_photo_url || null,
    after_photo_url: afterBlobUrl || row.after_photo_url || null,
    created_at: row.created_at,
    status: row.status,
    entry_number: row.entry_number ?? 0,
  };
}
