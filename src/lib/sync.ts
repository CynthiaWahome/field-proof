import { db, OfflineSubmission } from './db';
import { supabase } from '@/integrations/supabase/client';
import { compressPhoto } from './image';
import { SYNC_TIMEOUT_MS } from './constants';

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

// ---- SHA-256 hashing ----
export async function hashBlob(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---- Photo upload ----
async function ensureCompressed(blob: Blob): Promise<Blob> {
  if (blob.size <= 260_000) return blob;
  console.log('Sync safety net: Compressing large blob', (blob.size / 1024 / 1024).toFixed(2), 'MB');
  const compressed = (await compressPhoto(blob)) as Blob;
  return compressed instanceof Blob ? compressed : new Blob([compressed], { type: compressed.type });
}

async function uploadPhoto(blob: Blob, field_workerId: string, filename: string): Promise<string> {
  const path = `${field_workerId}/${Date.now()}_${filename}`;
  console.log('Uploading photo to Supabase Storage:', { path, blobSize: blob.size, blobType: blob.type });
  const { data, error } = await withTimeout(
    supabase.storage.from('photos').upload(path, blob, { contentType: blob.type })
  );
  if (error) {
    console.error('Supabase Storage upload error:', error);
    throw error;
  }
  const { data: urlData } = supabase.storage.from('photos').getPublicUrl(path);
  return urlData.publicUrl;
}

// ---- Sync one submission ----
async function syncSubmission(item: OfflineSubmission) {
  await db.submissions.update(item.id!, { status: 'syncing', error: undefined });
  notifyListeners();

  try {
    let before_photo_url: string | null = null;
    let after_photo_url: string | null = null;
    const before_photo_hash: string | null = item.before_photo_hash || null;
    const after_photo_hash: string | null = item.after_photo_hash || null;

    if (item.before_photo_blob) {
      if (!(item.before_photo_blob instanceof Blob)) {
        throw new Error('Before photo is corrupted in offline storage. Please re-capture and submit again.');
      }
      const safeBlob = await ensureCompressed(item.before_photo_blob);
      before_photo_url = await uploadPhoto(safeBlob, item.field_worker_id, 'before.jpg');
    }

    if (item.after_photo_blob) {
      if (!(item.after_photo_blob instanceof Blob)) {
        throw new Error('After photo is corrupted in offline storage. Please re-capture and submit again.');
      }
      const safeBlob = await ensureCompressed(item.after_photo_blob);
      after_photo_url = await uploadPhoto(safeBlob, item.field_worker_id, 'after.jpg');
    }

    const insertData: Record<string, any> = {
      field_worker_id: item.field_worker_id,
      shop_name: item.shop_name || null,
      shop_phone: item.shop_phone || null,
      sq_feet: item.sq_feet || null,
      length_ft: item.length_ft || null,
      height_ft: item.height_ft || null,
      before_photo_url: before_photo_url || null,
      after_photo_url: after_photo_url || null,
      before_photo_hash: before_photo_hash || null,
      after_photo_hash: after_photo_hash || null,
      latitude: item.latitude || null,
      longitude: item.longitude || null,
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

    // Only add photo_url if it exists in the table (legacy column)
    if (before_photo_url) {
      insertData.photo_url = before_photo_url;
    }

    const doInsert = async (payload: Record<string, any>) =>
      withTimeout(
        supabase
          .from('submissions')
          .insert(payload as any)
          .select('id, entry_number')
          .maybeSingle()
      );

    let insertRes = await doInsert(insertData);

    // If the chosen outlet number already exists (e.g. multiple devices offline), retry letting backend assign it.
    if (insertRes.error && (insertRes.error as any).code === '23505') {
      insertRes = await doInsert({ ...insertData, entry_number: 0 });
    }

    if (insertRes.error) throw insertRes.error;

    const assignedEntryNumber = (insertRes.data as any)?.entry_number;
    if (
      typeof assignedEntryNumber === 'number' &&
      assignedEntryNumber > 0 &&
      assignedEntryNumber !== item.entry_number
    ) {
      await db.submissions.update(item.id!, { entry_number: assignedEntryNumber });
    }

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
    // Recover rows stuck in "syncing" after app crash/reload
    const staleSyncing = await db.submissions.where('status').equals('syncing').toArray();
    await Promise.all(staleSyncing.map((item) => db.submissions.update(item.id!, { status: 'queued' })));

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

// ---- Auto-sync ----
export function startAutoSync() {
  if (autoSyncStarted) return;
  autoSyncStarted = true;

  const sync = () => {
    if (navigator.onLine) {
      void syncAllPending();
    }
  };

  window.addEventListener('online', sync);

  // Sync every 15 seconds when online
  setInterval(sync, 15000);

  // Initial sync after auth/session settles
  setTimeout(sync, 2500);
}

// ---- Counts / status ----
export async function getPendingStats() {
  const pending = await db.submissions.where('status').anyOf(['queued', 'failed', 'syncing']).toArray();
  const count = pending.length;
  let totalBytes = 0;
  pending.forEach(sub => {
    if (sub.before_photo_blob) totalBytes += sub.before_photo_blob.size;
    if (sub.after_photo_blob) totalBytes += sub.after_photo_blob.size;
  });
  const mb = (totalBytes / (1024 * 1024)).toFixed(1);
  return { count, mb };
}

export async function getPendingCount(): Promise<number> {
  return db.submissions.where('status').anyOf(['queued', 'failed', 'syncing']).count();
}

export async function getSyncStatus(): Promise<{
  queued: number;
  syncing: number;
  synced: number;
  failed: number;
  isSyncing: boolean;
}> {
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

