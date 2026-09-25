/**
 * @vitest-environment jsdom
 *
 * The one test in this slice that protects real data.
 *
 * Testers' browsers already hold FieldProofOfflineDB at version 1, and a queued
 * submission in it is unsynced evidence of work that was actually done. Adding
 * the log store in version 2 must carry those rows forward untouched. If this
 * test ever fails, shipping the change loses field data.
 */
import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';

describe('FieldProofOfflineDB v1 → v2 upgrade', () => {
  it('preserves queued submissions when the log store is added', async () => {
    // Recreate the database exactly as version 1 shipped it.
    const v1 = new Dexie('FieldProofOfflineDB');
    v1.version(1).stores({
      submissions: '++id, localId, field_worker_id, status, created_at',
    });
    await v1.open();
    await v1.table('submissions').add({
      localId: 'queued-before-upgrade',
      field_worker_id: 'worker-1',
      shop_name: 'Mama Njeri Hardware',
      length_ft: 10,
      height_ft: 8,
      sq_feet: 80,
      latitude: null,
      longitude: null,
      captured_at: '2026-09-25T08:00:00.000Z',
      entry_number: 1,
      status: 'queued',
      created_at: '2026-09-25T08:00:00.000Z',
    });
    v1.close();

    // Now open it through the application's own class, which declares v2.
    const { db } = await import('@/lib/db');
    await db.open();

    expect(db.verno).toBe(2);

    const survivors = await db.submissions.where('status').equals('queued').toArray();
    expect(survivors).toHaveLength(1);
    expect(survivors[0].localId).toBe('queued-before-upgrade');
    expect(survivors[0].shop_name).toBe('Mama Njeri Hardware');

    // And the new store is usable.
    await db.logs.add({
      session_id: 'session-1',
      level: 'info',
      event: 'db.upgraded',
      context: {},
      occurred_at: new Date().toISOString(),
      user_id: null,
      owner_known: 1,
      sent: 0,
    });
    expect(await db.logs.count()).toBe(1);
  });
});
