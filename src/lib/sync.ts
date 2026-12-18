import { db, OfflineSubmission } from './db';
import type { TablesInsert } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { compressPhoto } from './image-compression';
import { mapOfflineSubmissionToDB } from './mappers';
import { SYNC_TIMEOUT_MS, SYNC_INTERVAL_MS, INITIAL_SYNC_DELAY_MS, COMPRESSION_SKIP_THRESHOLD } from './constants';
import { logger } from '@/lib/logger';
import { withTimeout as sharedWithTimeout } from '@/lib/with-timeout';

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return String(err);
}

// Was defined here, privately. Moved to lib/with-timeout so every screen that
// waits on the network can share one deadline primitive instead of this being
// the only bounded path in the app.
const withTimeout = <T>(promiseLike: PromiseLike<T>, timeoutMs = SYNC_TIMEOUT_MS): Promise<T> =>
  sharedWithTimeout(promiseLike, timeoutMs, 'Sync');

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

/**
 * Thrown inside a row when the signed-in worker is no longer the worker who
 * owned the sync run. This is not a row failure: the row belongs to a
 * different worker and must be left queued for them, not marked failed or
 * checkpointed under the new session.
 */
class SyncOwnerChangedError extends Error {
  constructor() {
    super('Sync aborted: signed-in worker changed during sync');
    this.name = 'SyncOwnerChangedError';
  }
}

async function assertStillOwner(expectedUserId: string) {
  const currentUserId = await getCurrentUserId();
  if (currentUserId !== expectedUserId) {
    throw new SyncOwnerChangedError();
  }
}

/**
 * Synchronizes one row for `expectedUserId`.
 *
 * It returns true when synchronization was aborted because the signed-in
 * worker changed during the row, in which case the caller must stop the
 * loop. It returns false when the row reached a normal synced or failed
 * outcome.
 */
async function syncSubmission(item: OfflineSubmission, expectedUserId: string): Promise<boolean> {
  await db.submissions.update(item.id!, { status: 'syncing', error: undefined });
  notifyListeners();

  // These flags record whether a photo checkpoint is present at failure
  // time, whether it was persisted during this attempt or was already on
  // the row from a previous attempt. The catch block below uses them to
  // clear exactly those checkpoints rather than trusting the values on
  // the row. They are declared outside the try block because a catch
  // block cannot access variables declared inside the try block.
  let beforeCheckpointed = false;
  let afterCheckpointed = false;

  try {
    let before_photo_url = item.before_photo_url || null;
    let after_photo_url = item.after_photo_url || null;
    beforeCheckpointed = Boolean(before_photo_url);
    afterCheckpointed = Boolean(after_photo_url);

    // Hashes are filled in by the upload, so they have to be threaded into the
    // insert payload rather than read off the stale in-memory `item`.
    const hashes: Partial<OfflineSubmission> = {};
    let hashMismatch = item.photo_hash_mismatch ?? false;

    // Stateful Checkpoint: Only upload if we don't have a cached URL already
    if (item.before_photo_blob && !before_photo_url) {
      if (!(item.before_photo_blob instanceof Blob)) {
        throw new Error('Before photo is corrupted in offline storage. Please re-capture and submit again.');
      }
      await assertStillOwner(expectedUserId);
      const safeBlob = await ensureCompressed(item.before_photo_blob);
      const beforeUpload = await uploadPhoto(safeBlob, 'before.jpg');
      // Re-check before persisting the checkpoint: the owner may have
      // changed while the upload was in flight, and a checkpoint written
      // now would be recorded under the new session for the old worker.
      await assertStillOwner(expectedUserId);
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
      beforeCheckpointed = true;
    }

    if (item.after_photo_blob && !after_photo_url) {
      if (!(item.after_photo_blob instanceof Blob)) {
        throw new Error('After photo is corrupted in offline storage. Please re-capture and submit again.');
      }
      await assertStillOwner(expectedUserId);
      const safeBlob = await ensureCompressed(item.after_photo_blob);
      const afterUpload = await uploadPhoto(safeBlob, 'after.jpg');
      await assertStillOwner(expectedUserId);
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
      afterCheckpointed = true;
    }

    // Use Mapper for DRY insertion payload
    const insertData = mapOfflineSubmissionToDB(
      { ...item, ...hashes, photo_hash_mismatch: hashMismatch },
      { before: before_photo_url, after: after_photo_url }
    );

    const doInsert = async (payload: TablesInsert<'submissions'>) =>
      withTimeout(
        supabase
          .from('submissions')
          .insert(payload)
          .select('id, entry_number')
          .maybeSingle()
      );

    await assertStillOwner(expectedUserId);

    let insertRes = await doInsert(insertData);

    // If the chosen outlet number already exists (e.g. multiple devices offline), retry letting backend assign it.
    if (insertRes.error?.code === '23505') {
      await assertStillOwner(expectedUserId);
      insertRes = await doInsert({ ...insertData, entry_number: 0 });
    }

    if (insertRes.error) throw insertRes.error;

    const assignedEntryNumber = insertRes.data?.entry_number;
    if (
      typeof assignedEntryNumber === 'number' &&
      assignedEntryNumber > 0 &&
      assignedEntryNumber !== item.entry_number
    ) {
      await db.submissions.update(item.id!, { entry_number: assignedEntryNumber });
    }

    await db.submissions.update(item.id!, { status: 'synced', error: undefined });
    notifyListeners();
    return false;
  } catch (err: unknown) {
    if (err instanceof SyncOwnerChangedError) {
      // Not a failure of this row: it belongs to the previous worker and
      // must remain queued for them. Checkpoints already persisted while
      // that worker was still signed in are left in place (they are valid
      // for that worker); no new checkpoint was written after the change
      // because the guard runs before each checkpoint write. The row was
      // flipped to "syncing" at the start of this function, so restore it
      // to "queued" here.
      await db.submissions.update(item.id!, { status: 'queued', error: undefined });
      notifyListeners();
      return true;
    }
    // A checkpoint present at failure must not survive it: the URL on disk
    // may carry another worker's prefix (or a path the server never
    // accepted), and the retry branches on `!url` to decide whether to
    // re-upload. Clearing it here forces that re-upload, whether the
    // checkpoint was persisted in this attempt or carried in from a previous
    // one. Dexie removes a property set to undefined (verified on dexie 4.3.0).
    const failure: Partial<OfflineSubmission> = {
      status: 'failed',
      error: getErrorMessage(err) || 'Sync failed',
    };
    if (beforeCheckpointed) {
      failure.before_photo_url = undefined;
      failure.before_photo_hash = undefined;
      failure.before_photo_client_hash = undefined;
    }
    if (afterCheckpointed) {
      failure.after_photo_url = undefined;
      failure.after_photo_hash = undefined;
      failure.after_photo_client_hash = undefined;
    }
    if (beforeCheckpointed || afterCheckpointed) {
      // This field is recomputed from scratch on the retry's upload.
      // Leaving the previous value in place would carry this attempt's
      // disagreement into a re-upload that matches the server hash.
      failure.photo_hash_mismatch = undefined;
    }
    await db.submissions.update(item.id!, failure);
    notifyListeners();
    return false;
  }
}

// ---- Sync all pending ----
let syncing = false;
let autoSyncStarted = false;

/**
 * Returns the signed-in worker's id, or null when nobody is signed in.
 *
 * This function uses getSession rather than getUser because the gate
 * decides which local rows belong to the person holding the device, and
 * it must work offline. The rescue sweep below only updates local row
 * statuses, so it must not require a network round trip. getUser
 * validates the session against the server, so offline it can report no
 * user for a perfectly valid local session. The server remains the
 * authority for the insert itself, where a forged or expired local
 * session fails. getSession is also what every other caller in the
 * application uses (auth.tsx and logger.ts).
 */
async function getCurrentUserId(): Promise<string | null> {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      logger.error('sync.get_session_failed', { error });
      return null;
    }
    return data?.session?.user?.id ?? null;
  } catch (err) {
    logger.error('sync.get_session_threw', { error: err });
    return null;
  }
}

export async function syncAllPending(options?: { includeFailed?: boolean }) {
  if (syncing) return;
  syncing = true;
  notifyListeners();

  try {
    // Central owner gate: every caller (automatic sync, form submission,
    // report retry, and the sync hook) passes through this function, so
    // one worker's rows are never synchronized for another worker on a
    // shared device. When nobody is signed in, no rows are touched,
    // including the rescue sweep, which would otherwise rewrite another
    // worker's rows.
    const userId = await getCurrentUserId();
    if (!userId) return;

    // Rows left in the "syncing" state after an application crash or
    // reload are returned to "queued" for this worker only. The selection
    // uses the field_worker_id index so that only this worker's rows are
    // recovered.
    const staleSyncing = await db.submissions
      .where('field_worker_id').equals(userId)
      .and((item) => item.status === 'syncing')
      .toArray();
    if (staleSyncing.length > 0) {
      await Promise.all(staleSyncing.map((item) => db.submissions.update(item.id!, { status: 'queued' })));
      notifyListeners();
    }

    const statuses: Array<OfflineSubmission['status']> = options?.includeFailed ? ['queued', 'failed'] : ['queued'];
    const pending = await db.submissions
      .where('field_worker_id').equals(userId)
      .and((item) => statuses.includes(item.status))
      .toArray();
    for (const item of pending) {
      if (!navigator.onLine) break;
      // Re-resolve the owner before every row: the session can change
      // while a long queue is draining (expiry, sign-out/sign-in as
      // another worker), and rows captured at run start must not keep
      // syncing under the new session.
      const currentUserId = await getCurrentUserId();
      if (currentUserId !== userId) break;
      const ownerChanged = await syncSubmission(item, userId);
      if (ownerChanged) break;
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
// Every counter is scoped to one worker: on a shared device the dashboard
// must show the signed-in worker's queue, not whoever queued before them.
export async function getPendingStats(userId: string) {
  const pending = await db.submissions
    .where('field_worker_id').equals(userId)
    .and((sub) => sub.status === 'queued' || sub.status === 'failed' || sub.status === 'syncing')
    .toArray();
  const count = pending.length;
  let totalBytes = 0;
  pending.forEach(sub => {
    if (sub.before_photo_blob) totalBytes += sub.before_photo_blob.size;
    if (sub.after_photo_blob) totalBytes += sub.after_photo_blob.size;
  });
  const mb = (totalBytes / (1024 * 1024)).toFixed(1);
  return { count, mb };
}

export async function getPendingCount(userId: string): Promise<number> {
  return db.submissions
    .where('field_worker_id').equals(userId)
    .and((sub) => sub.status === 'queued' || sub.status === 'failed' || sub.status === 'syncing')
    .count();
}

export async function getSyncStatus(userId: string): Promise<{
  queued: number;
  syncing: number;
  synced: number;
  failed: number;
  isSyncing: boolean;
}> {
  const byStatus = (status: OfflineSubmission['status']) =>
    db.submissions
      .where('field_worker_id').equals(userId)
      .and((sub) => sub.status === status)
      .count();
  const [queued, syncingCount, synced, failed] = await Promise.all([
    byStatus('queued'),
    byStatus('syncing'),
    byStatus('synced'),
    byStatus('failed'),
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

