/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '@/lib/db';
import { syncAllPending, onSyncChange } from '@/lib/sync';

// Mock Supabase
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      // The synchronization entry point only processes rows belonging to
      // the signed-in worker (issue #130). The seeded row below belongs
      // to 'worker-1', so the mock reports that worker as signed in.
      getSession: vi.fn().mockResolvedValue({
        data: { session: { user: { id: 'worker-1' } } },
        error: null,
      }),
    },
    from: vi.fn(() => ({
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'remote-id', entry_number: 1 }, error: null }),
    })),
  },
}));

describe('Sync Recovery and Listener Notification', () => {
  beforeEach(async () => {
    await db.submissions.clear();
    vi.clearAllMocks();
    
    // Offline mode for recovery test
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: false,
      writable: true,
    });
  });

  it('should recover stale "syncing" items and notify listeners', async () => {
    // 1. Setup stale "syncing" data (e.g. from a previous crash)
    await db.submissions.add({
      localId: 'stale-1',
      status: 'syncing',
      field_worker_id: 'worker-1',
      shop_name: 'Stale Shop',
      captured_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    });

    // 2. Setup listener
    const listener = vi.fn();
    onSyncChange(listener);

    // 3. Run sync (while offline so it only does recovery)
    await syncAllPending();

    // 4. VERIFY: Item status changed back to queued
    const recovered = await db.submissions.where('localId').equals('stale-1').first();
    expect(recovered?.status).toBe('queued');

    // 5. VERIFY: Listener was notified of the status change
    // It should be called at least twice: 
    // - once when sync starts (syncing = true)
    // - once when items are recovered
    // - once when sync ends (syncing = false)
    expect(listener).toHaveBeenCalled();
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
