import { db, OfflineSubmission } from './db';
import { supabase } from '@/integrations/supabase/client';
import { compressPhoto } from './image-compression';
import { mapOfflineSubmissionToDB } from './mappers';
import { SYNC_TIMEOUT_MS, SYNC_INTERVAL_MS, INITIAL_SYNC_DELAY_MS, COMPRESSION_SKIP_THRESHOLD } from './constants';
import { logger } from '@/lib/logger';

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
  logger.info('sync.compressing_large_blob', { megabytes: Number((blob.size / 1024 / 1024).toFixed(2)) });
  // compressPhoto resolves to a Blob, so the old `instanceof` ternary had an
  // unreachable else branch that typed as `never`.
  return (await compressPhoto(blob)) as Blob;
}

export interface PhotoUploadResult {
  /** Storage key, not a URL. The bucket is private; sign it via lib/photo-urls. */
  path: string;
  /** SHA-256 the SERVER computed from the bytes it received. Authoritative. */
  serverHash: string;
  /** SHA-256 this device computed from the bytes it sent. A claim. */
  clientHash: string;
  /** True when the two disagree. Flagged for review, never a hard failure. */
  mismatch: boolean;
}

export async function uploadPhoto(blob: Blob, filename: string): Promise<PhotoUploadResult> {
  // Hash the exact bytes about to leave this device. Hashing earlier -- at
  // capture, before ensureCompressed may have rewritten the blob -- would
  // describe a file that never reached the server.
  const clientHash = await hashBlob(blob);

  const form = new FormData();
  form.append('file', new File([blob], filename, { type: blob.type || 'image/jpeg' }));
  form.append('client_hash', clientHash);
  form.append('filename', filename);

  // Uploads go through the Edge Function rather than straight to Storage, so
  // that the hash on record is derived from bytes the server actually saw.
  const { data, error } = await withTimeout(
    supabase.functions.invoke('upload-photo', { body: form })
  );

  if (error) {
    logger.error('sync.upload_photo_failed', { error });
    throw new Error(`Photo upload failed: ${error.message ?? 'unknown error'}`);
  }
  if (!data?.path || !data?.server_hash) {
    throw new Error('Photo upload returned no path or hash.');
  }

  if (data.hash_mismatch) {
    // Not fatal. The server hash is what gets stored either way; this is
    // recorded so a reviewer can see the disagreement.
    logger.warn('sync.photo_hash_mismatch', { clientHash, serverHash: data.server_hash });
  }

  return {
    path: data.path,
    serverHash: data.server_hash,
    clientHash,
    mismatch: Boolean(data.hash_mismatch),
  };
}

// ---- Sync one submission ----
async function syncSubmission(item: OfflineSubmission) {
  await db.submissions.update(item.id!, { status: 'syncing', error: undefined });
  notifyListeners();

  try {
    let before_photo_url = item.before_photo_url || null;
    let after_photo_url = item.after_photo_url || null;

    // Hashes are filled in by the upload, so they have to be threaded into the
    // insert payload rather than read off the stale in-memory `item`.
    const hashes: Partial<OfflineSubmission> = {};
    let hashMismatch = item.photo_hash_mismatch ?? false;

    // Stateful Checkpoint: Only upload if we don't have a cached URL already
    if (item.before_photo_blob && !before_photo_url) {
      if (!(item.before_photo_blob instanceof Blob)) {
        throw new Error('Before photo is corrupted in offline storage. Please re-capture and submit again.');
      }
      const safeBlob = await ensureCompressed(item.before_photo_blob);
      const beforeUpload = await uploadPhoto(safeBlob, 'before.jpg');
      before_photo_url = beforeUpload.path;
      hashes.before_photo_hash = beforeUpload.serverHash;
      hashes.before_photo_client_hash = beforeUpload.clientHash;
      hashMismatch = hashMismatch || beforeUpload.mismatch;
      // Cache URL and hashes immediately so if the next step fails we don't re-upload
      await db.submissions.update(item.id!, {
        before_photo_url,
        before_photo_hash: beforeUpload.serverHash,
        before_photo_client_hash: beforeUpload.clientHash,
        photo_hash_mismatch: hashMismatch,
      });
    }

    if (item.after_photo_blob && !after_photo_url) {
      if (!(item.after_photo_blob instanceof Blob)) {
        throw new Error('After photo is corrupted in offline storage. Please re-capture and submit again.');
      }
      const safeBlob = await ensureCompressed(item.after_photo_blob);
      const afterUpload = await uploadPhoto(safeBlob, 'after.jpg');
      after_photo_url = afterUpload.path;
      hashes.after_photo_hash = afterUpload.serverHash;
      hashes.after_photo_client_hash = afterUpload.clientHash;
      hashMismatch = hashMismatch || afterUpload.mismatch;
      // Cache URL and hashes immediately
      await db.submissions.update(item.id!, {
        after_photo_url,
        after_photo_hash: afterUpload.serverHash,
        after_photo_client_hash: afterUpload.clientHash,
        photo_hash_mismatch: hashMismatch,
      });
    }

    // Use Mapper for DRY insertion payload
    const insertData = mapOfflineSubmissionToDB(
      { ...item, ...hashes, photo_hash_mismatch: hashMismatch },
      { before: before_photo_url, after: after_photo_url }
    );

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

