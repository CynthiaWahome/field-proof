/**
 * @vitest-environment jsdom
 *
 * Separate file on purpose: the rate limiter is module-level state, so sharing a
 * file with the other logger tests would make both order-dependent.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
    from: () => ({ insert: vi.fn() }),
  },
}));

import { db } from '@/lib/db';
import { logger } from '@/lib/logger';

const settle = () => new Promise((r) => setTimeout(r, 50));

describe('logger — flood control', () => {
  beforeEach(async () => {
    await db.logs.clear();
  });

  it('caps entries per minute and says so once, without recursing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // 200 lines in a tick is what a bug in a render loop looks like.
    for (let i = 0; i < 200; i += 1) logger.error('render.loop_bug', { i });
    await settle();

    const buffered = await db.logs.count();
    expect(buffered).toBeLessThanOrEqual(120);
    expect(buffered).toBeGreaterThan(0);

    // Announced exactly once, and through console rather than the logger --
    // reporting the limit must not consume the budget it is reporting on.
    const notices = warn.mock.calls.filter((c) => String(c[0]).includes('rate limit hit'));
    expect(notices).toHaveLength(1);

    warn.mockRestore();
  });
});
