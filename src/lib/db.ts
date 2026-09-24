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
  location_name?: string;
  captured_at: string;
  entry_number: number;
  status: 'queued' | 'syncing' | 'synced' | 'failed';
  created_at: string;
  error?: string;
}

export class FieldProofDatabase extends Dexie {
  submissions!: Table<OfflineSubmission>;

  constructor() {
    super('FieldProofOfflineDB');
    this.version(1).stores({
      submissions: '++id, localId, field_worker_id, status, created_at'
    });
  }
}

export const db = new FieldProofDatabase();
