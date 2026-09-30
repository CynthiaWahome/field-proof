import Dexie, { type Table } from 'dexie';

export interface OfflineSubmission {
  id?: number;
  localId: string;
  allocation_id?: string;
  field_worker_project_id?: string;
  field_worker_id: string;
  shop_name: string;
  shop_phone?: string;
  length_ft: number;
  height_ft: number;
  sq_feet: number;
  before_photo_blob?: Blob;
  after_photo_blob?: Blob;
  before_photo_url?: string;
  after_photo_url?: string;
  // Hash the DEVICE computed. A claim, not evidence -- the device controls both
  // the photo and the number describing it.
  before_photo_client_hash?: string;
  after_photo_client_hash?: string;
  // Hash the SERVER computed from the bytes it received, via the upload-photo
  // Edge Function. Authoritative. Populated at sync time, not at capture.
  before_photo_hash?: string;
  after_photo_hash?: string;
  photo_hash_mismatch?: boolean;
  latitude: number | null;
  longitude: number | null;
  /**
   * Radius of 68% confidence in metres, from pos.coords.accuracy. A claim, like
   * captured_at -- the server records it and judges it, but cannot verify it.
   */
  gps_accuracy_m?: number;
  location_name?: string;
  captured_at: string;
  entry_number: number;
  status: 'queued' | 'syncing' | 'synced' | 'failed';
  created_at: string;
  error?: string;
}

/**
 * A log line waiting to leave the device. See src/lib/logger.ts.
 *
 * Buffered locally first because this app is offline-first: inserting straight
 * into Postgres would fail exactly when the network does, which is precisely
 * when a field worker most needs the failure recorded.
 */
export interface BufferedLogEntry {
  id?: number;
  session_id: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  event: string;
  message?: string;
  context: Record<string, unknown>;
  /** Device clock -- a claim. The server stamps its own `received_at`. */
  occurred_at: string;
  /**
   * Null when the line was written with no session -- a failed login, for
   * instance. Filled in at flush time, with `captured_before_auth` recorded in
   * context so the attribution stays honest rather than implied.
   */
  user_id: string | null;
  /**
   * Whether `user_id` is a fact or merely an absence.
   *
   * 0 means ownership had not been resolved yet when this line was written --
   * the app starts rendering before the session has been read back, so a crash
   * during boot lands here. Its `user_id` is null because nobody knew, not
   * because nobody was signed in, and those must not be conflated: the first
   * would otherwise be silently attributed to whoever signs in next.
   */
  owner_known: 0 | 1;

  /** 0 or 1, not a boolean: IndexedDB cannot index booleans. */
  sent: 0 | 1;
}

export class FieldProofDatabase extends Dexie {
  submissions!: Table<OfflineSubmission>;
  logs!: Table<BufferedLogEntry>;

  constructor() {
    super('FieldProofOfflineDB');

    // version(1) is left exactly as it shipped. Testers' browsers already hold
    // this database with queued submissions in it, and a queued submission is
    // unsynced evidence -- rewriting the declaration it was created under is how
    // you lose it. New stores go in a new version; Dexie carries the old ones
    // forward untouched.
    this.version(1).stores({
      submissions: '++id, localId, field_worker_id, status, created_at'
    });

    // version(2) adds the log buffer (issue #60). `submissions` is deliberately
    // not repeated: Dexie preserves any store a later version does not mention,
    // and re-declaring it invites a typo that silently drops an index.
    this.version(2).stores({
      logs: '++id, sent, occurred_at, session_id'
    });
  }
}

export const db = new FieldProofDatabase();
