/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { Blob as NodeBlob } from 'node:buffer';
import { db, type OfflineSubmission } from '@/lib/db';
import {
  syncAllPending,
  getPendingStats,
  getPendingCount,
  getSyncStatus,
} from '@/lib/sync';
import { resolvePhotoUrls, clearSignedUrlCache } from '@/lib/photo-urls';
import { AuthProvider, useAuth } from '@/lib/auth';
import { withQueryClient } from './test-providers';

// The test environment may not expose WebCrypto, which hashBlob requires
// in order to use crypto.subtle.digest.
if (!(globalThis.crypto as Crypto | undefined)?.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

// A jsdom Blob does not survive fake-indexeddb's structured clone (it comes
// back as a plain object: instanceof Blob false, size undefined — verified
// empirically), which would make these tests exercise the harness instead of
// the code. Node's Blob round-trips intact, so stub it as the global; the
// code under test checks `instanceof Blob` against the global at call time.
vi.stubGlobal('Blob', NodeBlob);

const USER_A = 'worker-a';
const USER_B = 'worker-b';

const h = vi.hoisted(() => ({
  getSession: vi.fn(),
  signOutMock: vi.fn(),
  maybeSingle: vi.fn(),
  functionsInvoke: vi.fn(),
  createSignedUrls: vi.fn(),
  inserted: [] as Array<{ table: string; payload: Record<string, unknown> }>,
  authCb: null as ((event: string, session: { user: { id: string } } | null) => void) | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: h.getSession,
      signOut: h.signOutMock,
      onAuthStateChange: vi.fn((cb: (event: string, session: { user: { id: string } } | null) => void) => {
        h.authCb = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
    },
    from: vi.fn((table: string) => ({
      insert: (payload: Record<string, unknown>) => {
        h.inserted.push({ table, payload });
        return {
          select: () => ({ maybeSingle: h.maybeSingle }),
          maybeSingle: h.maybeSingle,
        };
      },
      select: () => ({
        eq: () => Promise.resolve({ data: [{ role: 'field_worker' }], error: null }),
      }),
    })),
    functions: {
      invoke: h.functionsInvoke,
    },
    storage: {
      from: vi.fn(() => ({
        createSignedUrls: h.createSignedUrls,
      })),
    },
  },
}));

const iso = () => new Date().toISOString();

async function seed(overrides: Partial<OfflineSubmission> & { localId: string }) {
  await db.submissions.add({
    field_worker_id: USER_A,
    shop_name: 'Shop',
    length_ft: 1,
    height_ft: 1,
    sq_feet: 1,
    latitude: 0,
    longitude: 0,
    captured_at: iso(),
    entry_number: 1,
    status: 'queued',
    created_at: iso(),
    ...overrides,
  } as OfflineSubmission);
}

const rowByLocalId = (localId: string) =>
  db.submissions.where('localId').equals(localId).first();

const sessionFor = (userId: string) => ({
  data: {
    session: {
      user: { id: userId, email: `${userId}@test.com`, email_confirmed_at: iso() },
    },
  },
  error: null,
});

beforeEach(async () => {
  await db.submissions.clear();
  vi.clearAllMocks();
  h.inserted.length = 0;
  clearSignedUrlCache();

  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    value: true,
    writable: true,
  });

  h.getSession.mockResolvedValue(sessionFor(USER_A));
  h.signOutMock.mockResolvedValue({ error: null });
  h.maybeSingle.mockResolvedValue({
    data: { id: 'remote-id', entry_number: 1 },
    error: null,
  });
  h.functionsInvoke.mockResolvedValue({
    data: {
      path: `${USER_A}/abc_before.jpg`,
      server_hash: 'server-hash-1',
      hash_mismatch: true,
    },
    error: null,
  });
  h.createSignedUrls.mockImplementation((paths: string[]) =>
    Promise.resolve({
      data: paths.map((p) => ({ path: p, signedUrl: `https://signed/${p}`, error: null })),
      error: null,
    }),
  );
});

describe('syncAllPending — signed-out gate', () => {
  it('touches no rows and makes no network calls when nobody is signed in', async () => {
    await seed({ localId: 'a-queued', field_worker_id: USER_A, status: 'queued' });
    await seed({ localId: 'a-syncing', field_worker_id: USER_A, status: 'syncing' });

    h.getSession.mockResolvedValue({ data: { session: null }, error: null });

    await syncAllPending({ includeFailed: true });

    expect((await rowByLocalId('a-queued'))?.status).toBe('queued');
    // Even the rescue sweep must not run signed-out.
    expect((await rowByLocalId('a-syncing'))?.status).toBe('syncing');
    expect(h.inserted).toHaveLength(0);
    expect(h.functionsInvoke).not.toHaveBeenCalled();
    expect(h.maybeSingle).not.toHaveBeenCalled();
  });
});

describe('syncAllPending — owner scope', () => {
  it("only syncs the signed-in worker's rows, leaving the other worker's untouched", async () => {
    await seed({ localId: 'a-queued', field_worker_id: USER_A, status: 'queued' });
    await seed({ localId: 'a-syncing', field_worker_id: USER_A, status: 'syncing' });
    await seed({ localId: 'a-failed', field_worker_id: USER_A, status: 'failed' });
    await seed({ localId: 'b-queued', field_worker_id: USER_B, status: 'queued' });
    await seed({ localId: 'b-syncing', field_worker_id: USER_B, status: 'syncing' });
    await seed({ localId: 'b-failed', field_worker_id: USER_B, status: 'failed' });

    h.getSession.mockResolvedValue(sessionFor(USER_B));

    await syncAllPending({ includeFailed: true });

    // Worker B's queued row is synchronized, the stuck "syncing" row is
    // rescued and then synchronized, and the failed row is synchronized
    // because includeFailed is set.
    expect((await rowByLocalId('b-queued'))?.status).toBe('synced');
    expect((await rowByLocalId('b-syncing'))?.status).toBe('synced');
    expect((await rowByLocalId('b-failed'))?.status).toBe('synced');

    // Worker A's rows are untouched by both the main selection and the
    // rescue sweep.
    expect((await rowByLocalId('a-queued'))?.status).toBe('queued');
    expect((await rowByLocalId('a-syncing'))?.status).toBe('syncing');
    expect((await rowByLocalId('a-failed'))?.status).toBe('failed');

    expect(h.inserted).toHaveLength(3);
    expect(h.inserted.every((i) => i.payload.field_worker_id === USER_B)).toBe(true);
  });

  it("rescues and syncs the signed-in worker's stuck syncing row", async () => {
    await seed({ localId: 'a-syncing', field_worker_id: USER_A, status: 'syncing' });

    await syncAllPending();

    expect((await rowByLocalId('a-syncing'))?.status).toBe('synced');
    expect(h.inserted).toHaveLength(1);
    expect(h.inserted[0].payload.field_worker_id).toBe(USER_A);
  });
});

describe('syncAllPending — owner changes mid-run', () => {
  it('stops before remaining rows when the signed-in worker changes during the loop', async () => {
    await seed({ localId: 'a-1', field_worker_id: USER_A, status: 'queued' });
    await seed({ localId: 'a-2', field_worker_id: USER_A, status: 'queued' });
    await seed({ localId: 'a-3', field_worker_id: USER_A, status: 'queued' });

    // The mocked session reports worker A for the run-start check, the
    // pre-row check, and the before-insert check of the first row
    // processed. It reports worker B from the next pre-row check onward.
    h.getSession
      .mockResolvedValueOnce(sessionFor(USER_A))
      .mockResolvedValueOnce(sessionFor(USER_A))
      .mockResolvedValueOnce(sessionFor(USER_A))
      .mockResolvedValue(sessionFor(USER_B));

    await syncAllPending();

    const rows = [
      await rowByLocalId('a-1'),
      await rowByLocalId('a-2'),
      await rowByLocalId('a-3'),
    ];
    // Exactly one row, the first one processed, is synchronized. The
    // remaining rows were never started.
    expect(rows.filter((r) => r?.status === 'synced')).toHaveLength(1);
    expect(rows.filter((r) => r?.status === 'queued')).toHaveLength(2);
    expect(h.inserted).toHaveLength(1);
    expect(h.inserted[0].payload.field_worker_id).toBe(USER_A);
    expect(h.functionsInvoke).not.toHaveBeenCalled();
  });

  it('leaves the row queued with no checkpoint or insert when the owner changes during its upload', async () => {
    await seed({
      localId: 'a-photo-owner-change',
      field_worker_id: USER_A,
      status: 'queued',
      before_photo_blob: new Blob(['photo-bytes'], { type: 'image/jpeg' }),
    });

    let resolveUpload!: (value: unknown) => void;
    h.functionsInvoke.mockImplementationOnce(
      () =>
        new Promise<unknown>((resolve) => {
          resolveUpload = resolve;
        }),
    );

    // The mocked session reports worker A for the run-start check, the
    // pre-row check, and the before-upload check. It reports worker B by
    // the time the upload resolves, at the before-checkpoint check.
    h.getSession
      .mockResolvedValueOnce(sessionFor(USER_A))
      .mockResolvedValueOnce(sessionFor(USER_A))
      .mockResolvedValueOnce(sessionFor(USER_A))
      .mockResolvedValue(sessionFor(USER_B));

    const run = syncAllPending();
    await vi.waitFor(() => {
      expect(h.functionsInvoke).toHaveBeenCalledTimes(1);
    });
    resolveUpload({
      data: {
        path: `${USER_A}/abc_before.jpg`,
        server_hash: 'server-hash-1',
        hash_mismatch: true,
      },
      error: null,
    });
    await run;

    const row = await rowByLocalId('a-photo-owner-change');
    expect(row?.status).toBe('queued');
    expect(row?.error).toBeUndefined();
    expect(row?.before_photo_url).toBeUndefined();
    expect(row?.before_photo_hash).toBeUndefined();
    expect(row?.before_photo_client_hash).toBeUndefined();
    expect(h.inserted).toHaveLength(0);
    expect(h.maybeSingle).not.toHaveBeenCalled();
  });
});

describe('syncSubmission — photo checkpoint clearing', () => {
  it('clears checkpoint url/hash/mismatch when the insert fails after upload, and re-uploads on retry', async () => {
    await seed({
      localId: 'a-photo',
      field_worker_id: USER_A,
      status: 'queued',
      before_photo_blob: new Blob(['photo-bytes'], { type: 'image/jpeg' }),
    });

    // The upload succeeds, and the insert fails with code 23599. That
    // code does not trigger the entry-number retry, which is reserved
    // for code 23505.
    h.maybeSingle.mockResolvedValueOnce({
      data: null,
      error: { code: '23599', message: 'insert boom' },
    });

    await syncAllPending();

    const failed = await rowByLocalId('a-photo');
    expect(failed?.status).toBe('failed');
    expect(failed?.error).toContain('insert boom');
    // The checkpoint was cleared in the same update that marked the row
    // as failed.
    expect(failed?.before_photo_url).toBeUndefined();
    expect(failed?.before_photo_hash).toBeUndefined();
    expect(failed?.before_photo_client_hash).toBeUndefined();
    expect(failed?.photo_hash_mismatch).toBeUndefined();
    expect(h.functionsInvoke).toHaveBeenCalledTimes(1);

    // A fresh Blob is restored here because fake-indexeddb degrades a
    // Blob to a plain object across a Dexie update (this was verified
    // empirically: a Blob survives an add followed by a read, but not an
    // update followed by a read), whereas a real browser's structured
    // clone preserves the Blob across any number of writes. Restoring a
    // fresh Blob ensures that the retry below exercises checkpoint
    // clearing rather than a limitation of the test harness.
    await db.submissions.update(failed!.id!, {
      before_photo_blob: new NodeBlob(['photo-bytes'], { type: 'image/jpeg' }),
    });

    // On retry, the checkpoint is absent, so the photo is uploaded again.
    await syncAllPending({ includeFailed: true });

    const synced = await rowByLocalId('a-photo');
    expect(synced?.status).toBe('synced');
    expect(synced?.before_photo_url).toBe(`${USER_A}/abc_before.jpg`);
    expect(h.functionsInvoke).toHaveBeenCalledTimes(2);
  });

  it('clears a pre-existing checkpoint when the insert fails, and re-uploads on retry', async () => {
    await seed({
      localId: 'a-photo-stale',
      field_worker_id: USER_A,
      status: 'queued',
      before_photo_blob: new Blob(['photo-bytes'], { type: 'image/jpeg' }),
      before_photo_url: 'other-worker/stale_before.jpg',
      before_photo_hash: 'stale-server-hash',
      before_photo_client_hash: 'stale-client-hash',
      photo_hash_mismatch: true,
    });

    h.maybeSingle.mockResolvedValueOnce({
      data: null,
      error: { code: '23599', message: 'insert boom' },
    });

    await syncAllPending();

    const failed = await rowByLocalId('a-photo-stale');
    expect(failed?.status).toBe('failed');
    // The upload was skipped because a checkpoint was already present.
    // The stale checkpoint must not survive the failure.
    expect(h.functionsInvoke).not.toHaveBeenCalled();
    expect(failed?.before_photo_url).toBeUndefined();
    expect(failed?.before_photo_hash).toBeUndefined();
    expect(failed?.before_photo_client_hash).toBeUndefined();
    expect(failed?.photo_hash_mismatch).toBeUndefined();

    // The same fresh-Blob restoration described in the preceding test is
    // applied here for the same reason.
    await db.submissions.update(failed!.id!, {
      before_photo_blob: new NodeBlob(['photo-bytes'], { type: 'image/jpeg' }),
    });

    await syncAllPending({ includeFailed: true });

    const synced = await rowByLocalId('a-photo-stale');
    expect(synced?.status).toBe('synced');
    expect(synced?.before_photo_url).toBe(`${USER_A}/abc_before.jpg`);
    expect(h.functionsInvoke).toHaveBeenCalledTimes(1);
  });
});

describe('pending counters — owner scope', () => {
  it('reflects only the requested worker, including MB total excluding other workers’ blobs', async () => {
    const mib = 1024 * 1024;
    await seed({
      localId: 'a-queued',
      field_worker_id: USER_A,
      status: 'queued',
      before_photo_blob: new Blob(['x'.repeat(mib)], { type: 'image/jpeg' }),
    });
    await seed({
      localId: 'a-failed',
      field_worker_id: USER_A,
      status: 'failed',
      after_photo_blob: new Blob(['x'.repeat(mib / 2)], { type: 'image/jpeg' }),
    });
    await seed({ localId: 'a-synced', field_worker_id: USER_A, status: 'synced' });
    await seed({
      localId: 'b-queued',
      field_worker_id: USER_B,
      status: 'queued',
      before_photo_blob: new Blob(['x'.repeat(5 * mib)], { type: 'image/jpeg' }),
    });
    await seed({ localId: 'b-syncing', field_worker_id: USER_B, status: 'syncing' });
    await seed({ localId: 'b-failed', field_worker_id: USER_B, status: 'failed' });
    await seed({ localId: 'b-synced', field_worker_id: USER_B, status: 'synced' });

    await expect(getPendingStats(USER_A)).resolves.toEqual({ count: 2, mb: '1.5' });
    await expect(getPendingStats(USER_B)).resolves.toEqual({ count: 3, mb: '5.0' });

    await expect(getPendingCount(USER_A)).resolves.toBe(2);
    await expect(getPendingCount(USER_B)).resolves.toBe(3);

    await expect(getSyncStatus(USER_A)).resolves.toEqual({
      queued: 1,
      syncing: 0,
      synced: 1,
      failed: 1,
      isSyncing: false,
    });
    await expect(getSyncStatus(USER_B)).resolves.toEqual({
      queued: 1,
      syncing: 1,
      synced: 1,
      failed: 1,
      isSyncing: false,
    });
  });
});

describe('signed-URL cache — sign-out clearing', () => {
  it('clearSignedUrlCache forces re-signing on the next resolve', async () => {
    await resolvePhotoUrls(['worker-a/photo.jpg']);
    await resolvePhotoUrls(['worker-a/photo.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(1);

    clearSignedUrlCache();

    await resolvePhotoUrls(['worker-a/photo.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(2);
  });

  it('does not cache a signing result that resolves after the cache was cleared mid-flight', async () => {
    let resolveSigning!: () => void;
    h.createSignedUrls.mockImplementationOnce(
      (paths: string[]) =>
        new Promise<unknown>((resolve) => {
          resolveSigning = () =>
            resolve({
              data: paths.map((p) => ({
                path: p,
                signedUrl: `https://signed/${p}`,
                error: null,
              })),
              error: null,
            });
        }),
    );

    const pending = resolvePhotoUrls(['worker-a/race.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(1);

    clearSignedUrlCache();
    resolveSigning();

    // The caller that was already awaiting the signing request still
    // receives its result.
    const inFlight = await pending;
    expect(inFlight.get('worker-a/race.jpg')).toBe('https://signed/worker-a/race.jpg');

    // The result was not written back into the cache, so the next resolve
    // signs the photo again. That second result is then cached normally.
    await resolvePhotoUrls(['worker-a/race.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(2);
    await resolvePhotoUrls(['worker-a/race.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(2);
  });

  function SignOutInspector() {
    const { signOut } = useAuth();
    return (
      <button type="button" onClick={() => void signOut()}>
        sign out
      </button>
    );
  }

  it('AuthProvider.signOut clears the signed-URL cache', async () => {
    h.getSession.mockResolvedValue({ data: { session: null }, error: null });

    render(
      withQueryClient(
        <AuthProvider>
          <SignOutInspector />
        </AuthProvider>,
      ),
    );

    await resolvePhotoUrls(['worker-a/photo.jpg']);
    await resolvePhotoUrls(['worker-a/photo.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(1);

    // In this test, supabase.auth.signOut never resolves. Clearing must
    // therefore already have happened synchronously, rather than depend
    // on the sign-out race settling.
    h.signOutMock.mockImplementationOnce(() => new Promise(() => {}));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    });

    await resolvePhotoUrls(['worker-a/photo.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(2);
  });

  it('AuthProvider clears the signed-URL cache on a SIGNED_OUT event, without signOut() being called', async () => {
    h.getSession.mockResolvedValue({ data: { session: null }, error: null });

    render(
      withQueryClient(
        <AuthProvider>
          <SignOutInspector />
        </AuthProvider>,
      ),
    );

    await resolvePhotoUrls(['worker-a/photo.jpg']);
    await resolvePhotoUrls(['worker-a/photo.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(1);

    expect(h.authCb).not.toBeNull();
    act(() => {
      h.authCb!('SIGNED_OUT', null);
    });

    await resolvePhotoUrls(['worker-a/photo.jpg']);
    expect(h.createSignedUrls).toHaveBeenCalledTimes(2);
  });
});
