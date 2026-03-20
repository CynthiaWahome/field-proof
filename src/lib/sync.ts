import { db, OfflineSubmission } from './db';
import { supabase } from '@/integrations/supabase/client';

const SYNC_TIMEOUT_MS = 45000;

const withTimeout = async <T>(promiseLike: PromiseLike<T>, timeoutMs = SYNC_TIMEOUT_MS): Promise<T> => {
  let timeoutId: number | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => {
      reject(new Error('Sync timed out. Please retry.'));
    }, timeoutMs);
  });

  try {
    return await Promise.race([Promise.resolve(promiseLike), timeoutPromise]);
  } finally {
    if (timeoutId) window.clearTimeout(timeoutId);
  }
};

// ---- Photo upload ----
async function uploadPhoto(blob: Blob, fieldWorkerId: string, filename: string): Promise<string> {
  const path = `${fieldWorkerId}/${Date.now()}_${filename}`;
  const { error } = await withTimeout(
    supabase.storage.from('photos').upload(path, blob, { contentType: blob.type })
  );
  if (error) throw error;
  const { data } = supabase.storage.from('photos').getPublicUrl(path);
  return data.publicUrl;
}

// ---- Sync one submission ----
async function syncSubmission(item: OfflineSubmission) {
  await db.submissions.update(item.id!, { status: 'syncing', error: undefined });
  notifyListeners();

  try {
    let before_photo_url: string | null = null;
    let after_photo_url: string | null = null;

    if (item.before_photo_blob) {
      before_photo_url = await uploadPhoto(item.before_photo_blob, item.field_worker_id, 'before.jpg');
    }

    if (item.after_photo_blob) {
      after_photo_url = await uploadPhoto(item.after_photo_blob, item.field_worker_id, 'after.jpg');
    }

    const insertData: Record<string, any> = {
      field_worker_id: item.field_worker_id,
      shop_name: item.shop_name,
      shop_phone: item.shop_phone,
      county: item.county,
      sub_county: item.sub_county,
      ward: item.ward,
      site_name: item.site_name,
      sq_feet: item.sq_feet,
      before_photo_url,
      after_photo_url,
      latitude: item.latitude,
      longitude: item.longitude,
      captured_at: item.captured_at,
      entry_number: item.entry_number,
      status: 'submitted',
      submitted_at: new Date().toISOString(),
    };

    if (item.allocation_id) insertData.allocation_id = item.allocation_id;
    if (item.field_worker_project_id) insertData.field_worker_project_id = item.field_worker_project_id;

    const { error: insertError } = await withTimeout(
      supabase.from('submissions').insert(insertData as any)
    );

    if (insertError) throw insertError;

    await db.submissions.update(item.id!, { status: 'synced', error: undefined });
    notifyListeners();
  } catch (err: any) {
    await db.submissions.update(item.id!, { status: 'failed', error: err?.message || 'Sync failed' });
    notifyListeners();
  }
}

// ---- Sync all pending ----
let syncing = false;
let autoSyncStarted = false;

export async function syncAllPending(options?: { includeFailed?: boolean }) {
  if (syncing) return;
  syncing = true;
  notifyListeners();

  try {
    const statuses: Array<'queued' | 'failed'> = options?.includeFailed ? ['queued', 'failed'] : ['queued'];
    const pending = await db.submissions.where('status').anyOf(statuses).toArray();
    
    for (const item of pending) {
      if (!navigator.onLine) break;
      await syncSubmission(item);
    }
  } finally {
    syncing = false;
    notifyListeners();
  }
}

// ---- Counts / status ----
export async function getSyncStatus() {
  const [queued, syncingCount, synced, failed] = await Promise.all([
    db.submissions.where('status').equals('queued').count(),
    db.submissions.where('status').equals('syncing').count(),
    db.submissions.where('status').equals('synced').count(),
    db.submissions.where('status').equals('failed').count(),
  ]);
  return { queued, syncing: syncingCount, synced, failed, isSyncing: syncing };
}

// ---- Listener pattern for reactive UI ----
type SyncListener = () => void;
const listeners = new Set<SyncListener>();

export function onSyncChange(fn: SyncListener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function notifyListeners() {
  listeners.forEach((fn) => fn());
}
