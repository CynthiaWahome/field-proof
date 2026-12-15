/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '@/lib/db';
import { syncAllPending } from '@/lib/sync';
import { supabase } from '@/integrations/supabase/client';

// Mock Supabase
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      // The synchronization entry point only processes rows belonging to
      // the signed-in worker (issue #130). The seeded rows below belong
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
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(() => Promise.resolve({ data: {}, error: null })),
        getPublicUrl: vi.fn(() => ({ data: { publicUrl: 'http://test.com/photo.jpg' } })),
      })),
    },
  },
}));

describe('Offline Sync Engine', () => {
  beforeEach(async () => {
    await db.submissions.clear();
    vi.clearAllMocks();
    
    // Force navigator.onLine to be true for sync tests
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      value: true,
      writable: true,
    });
  });

  it('correctly saves a submission to Dexie with location hierarchy', async () => {
    const submission: any = {
      localId: 'test-123',
      field_worker_id: 'worker-1',
      shop_name: 'Test Shop',
      shop_phone: '123456',
      county: 'Nairobi',
      sub_county: 'Westlands',
      ward: 'Highridge',
      site_name: 'Secondary School',
      length_ft: 10,
      height_ft: 10,
      sq_feet: 100,
      latitude: -1.28,
      longitude: 36.82,
      captured_at: new Date().toISOString(),
      entry_number: 1,
      status: 'queued',
      created_at: new Date().toISOString(),
    };

    const id = await db.submissions.add(submission);
    expect(id).toBeDefined();
    
    const saved = await db.submissions.get(id as any);
    expect(saved?.county).toBe('Nairobi');
    expect(saved?.site_name).toBe('Secondary School');
  });

  it('syncs pending submissions to Supabase', async () => {
    // 1. Add offline data
    await db.submissions.add({
      localId: 'test-sync',
      field_worker_id: 'worker-1',
      shop_name: 'Sync Shop',
      shop_phone: '123',
      county: 'Kiambu',
      sub_county: 'Ruiru',
      ward: 'Biashara',
      site_name: 'Market',
      length_ft: 1,
      height_ft: 1,
      sq_feet: 1,
      latitude: 0,
      longitude: 0,
      captured_at: new Date().toISOString(),
      entry_number: 1,
      status: 'queued',
      created_at: new Date().toISOString(),
    });

    // 2. Run sync
    await syncAllPending();

    // 3. Verify Supabase was called
    expect(supabase.from).toHaveBeenCalledWith('submissions');
    
    // 4. Verify local status updated to synced
    const syncedItem = await db.submissions.where('localId').equals('test-sync').first();
    expect(syncedItem?.status).toBe('synced');
  });
});
