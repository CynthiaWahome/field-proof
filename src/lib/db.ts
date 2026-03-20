export interface OfflineSubmission {
  id?: number;
  localId: string;
  allocation_id?: string;
  field_worker_project_id?: string;
  field_worker_id: string;
  shop_name: string;
  shop_phone: string;
  location_name: string;
  length_ft: number;
  height_ft: number;
  sq_feet: number;
  before_photo_blob?: Blob;
  after_photo_blob?: Blob;
  before_photo_hash?: string;
  after_photo_hash?: string;
  latitude: number | null;
  longitude: number | null;
  captured_at: string;
  entry_number: number;
  status: 'queued' | 'syncing' | 'synced' | 'failed';
  created_at: string;
  error?: string;
}

type SubmissionStatus = OfflineSubmission['status'];

const DB_NAME = 'brandtrack_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'submissions';

let dbPromise: Promise<IDBDatabase> | null = null;

const requestToPromise = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });

const openDb = (): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        store.createIndex('status', 'status', { unique: false });
        store.createIndex('field_worker_id', 'field_worker_id', { unique: false });
        store.createIndex('created_at', 'created_at', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });

  return dbPromise;
};

const withStore = async <T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => Promise<T>
): Promise<T> => {
  const database = await openDb();
  const tx = database.transaction(STORE_NAME, mode);
  const store = tx.objectStore(STORE_NAME);
  return action(store);
};

const getAllItems = async (): Promise<OfflineSubmission[]> =>
  withStore('readonly', async (store) => {
    const req = store.getAll();
    return ((await requestToPromise(req)) as OfflineSubmission[]) ?? [];
  });

class SubmissionQuery {
  constructor(
    private readonly field: keyof OfflineSubmission,
    private readonly mode: 'equals' | 'anyOf',
    private readonly values: Array<string | number>
  ) {}

  private async filter(): Promise<OfflineSubmission[]> {
    const items = await getAllItems();
    return items.filter((item) => {
      const value = item[this.field] as string | number | undefined | null;
      if (this.mode === 'equals') return value === this.values[0];
      return this.values.includes((value ?? '') as string | number);
    });
  }

  async toArray(): Promise<OfflineSubmission[]> {
    return this.filter();
  }

  async count(): Promise<number> {
    const rows = await this.filter();
    return rows.length;
  }
}

class SubmissionsTable {
  async add(item: OfflineSubmission): Promise<number> {
    return withStore('readwrite', async (store) => {
      const req = store.add(item);
      const id = await requestToPromise(req);
      return Number(id);
    });
  }

  async update(id: number, updates: Partial<OfflineSubmission>): Promise<number> {
    return withStore('readwrite', async (store) => {
      const getReq = store.get(id);
      const existing = (await requestToPromise(getReq)) as OfflineSubmission | undefined;
      if (!existing) return 0;

      const putReq = store.put({ ...existing, ...updates, id });
      await requestToPromise(putReq);
      return 1;
    });
  }

  async delete(id: number): Promise<void> {
    return withStore('readwrite', async (store) => {
      const req = store.delete(id);
      await requestToPromise(req);
    });
  }

  where(field: keyof OfflineSubmission) {
    return {
      equals: (value: string | number) => new SubmissionQuery(field, 'equals', [value]),
      anyOf: (values: Array<SubmissionStatus | string | number>) =>
        new SubmissionQuery(field, 'anyOf', values as Array<string | number>),
    };
  }
}

export const db = {
  submissions: new SubmissionsTable(),
};
