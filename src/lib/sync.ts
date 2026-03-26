import { db, OfflineSubmission } from './db';
import { supabase } from '@/integrations/supabase/client';
import { compressPhoto } from './image-compression';
import { mapOfflineSubmissionToDB } from './mappers';
import { SYNC_TIMEOUT_MS, SYNC_INTERVAL_MS, INITIAL_SYNC_DELAY_MS, PHOTO_STORAGE_BUCKET, COMPRESSION_SKIP_THRESHOLD } from './constants';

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
  if (blob.size <= COMPRESSION_SKIP_THRESHOLD) return blob;
  console.log('Sync safety net: Compressing large blob', (blob.size / 1024 / 1024).toFixed(2), 'MB');
  const compressed = (await compressPhoto(blob)) as Blob;
  return compressed instanceof Blob ? compressed : new Blob([compressed], { type: compressed.type });
}

async function uploadPhoto(blob: Blob, field_workerId: string, filename: string): Promise<string> {
  const path = `${field_workerId}/${Date.now()}_${filename}`;
  console.log('Uploading photo to Supabase Storage:', { path, blobSize: blob.size, blobType: blob.type });
  const { data, error } = await withTimeout(
    supabase.storage.from(PHOTO_STORAGE_BUCKET).upload(path, blob, { contentType: blob.type })
  );
  if (error) {
    console.error('Supabase Storage upload error:', error);
    throw error;
  }
  const { data: urlData } = supabase.storage.from(PHOTO_STORAGE_BUCKET).getPublicUrl(path);
  return urlData.publicUrl;
}

// ---- Sync one submission ----
async function syncSubmission(item: OfflineSubmission) {
  await db.submissions.update(item.id!, { status: 'syncing', error: undefined });
  notifyListeners();

  try {
    let before_photo_url = item.before_photo_url || null;
    let after_photo_url = item.after_photo_url || null;

    // Stateful Checkpoint: Only upload if we don't have a cached URL already
    if (item.before_photo_blob && !before_photo_url) {
      if (!(item.before_photo_blob instanceof Blob)) {
        throw new Error('Before photo is corrupted in offline storage. Please re-capture and submit again.');
      }
      const safeBlob = await ensureCompressed(item.before_photo_blob);
      before_photo_url = await uploadPhoto(safeBlob, item.field_worker_id, 'before.jpg');
      // Cache URL immediately so if next step fails, we don't re-upload
      await db.submissions.update(item.id!, { before_photo_url });
    }

    if (item.after_photo_blob && !after_photo_url) {
      if (!(item.after_photo_blob instanceof Blob)) {
        throw new Error('After photo is corrupted in offline storage. Please re-capture and submit again.');
      }
      const safeBlob = await ensureCompressed(item.after_photo_blob);
      after_photo_url = await uploadPhoto(safeBlob, item.field_worker_id, 'after.jpg');
      // Cache URL immediately
      await db.submissions.update(item.id!, { after_photo_url });
    }

    // Use Mapper for DRY insertion payload
    const insertData = mapOfflineSubmissionToDB(item, { before: before_photo_url, after: after_photo_url });

    const doInsert = async (payload: any) =>
      withTimeout(
        supabase
          .from('submissions')
          .insert(payload)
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
    if (staleSyncing.length > 0) {
      await Promise.all(staleSyncing.map((item) => db.submissions.update(item.id!, { status: 'queued' })));
      notifyListeners();
    }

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
  setInterval(sync, SYNC_INTERVAL_MS);

  // Initial sync after auth/session settles
  setTimeout(sync, INITIAL_SYNC_DELAY_MS);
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

