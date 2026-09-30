/**
 * @vitest-environment jsdom
 *
 * Covers the two properties that make this module safe to ship: it must not
 * leak evidence data into diagnostics, and it must never be able to log about
 * its own failure to log.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  insert: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getSession: mocks.getSession },
    from: () => ({ insert: mocks.insert }),
  },
}));

import { db } from '@/lib/db';
import { logger, flushLogs, getDiagnostics, getDiagnosticsText, setLogUser, SESSION_ID } from '@/lib/logger';

/** write() intentionally does not await the buffer, so let the microtasks land. */
const settle = () => new Promise((r) => setTimeout(r, 10));

describe('logger — redaction', () => {
  beforeEach(async () => {
    await db.logs.clear();
    vi.clearAllMocks();
  });

  it('strips GPS coordinates while keeping the diagnostic part of a reading', async () => {
    logger.warn('location.rejected', {
      latitude: -1.286389,
      longitude: 36.817223,
      accuracy: 3200,
      reason: 'coarse',
    });
    await settle();

    const [entry] = await getDiagnostics();
    expect(entry.context.latitude).toBe('[redacted]');
    expect(entry.context.longitude).toBe('[redacted]');
    // The useful half survives: this is what makes a rejection reviewable.
    expect(entry.context.accuracy).toBe(3200);
    expect(entry.context.reason).toBe('coarse');
  });

  it('redacts tokens, signed storage URLs and object URLs', async () => {
    logger.error('auth.set_session_failed', {
      access_token: 'super-secret',
      bearer: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig',
      url: 'https://x.supabase.co/storage/v1/object/sign/photos/a.jpg?token=abc',
      preview: 'blob:http://localhost/9f8e',
    });
    await settle();

    const [entry] = await getDiagnostics();
    expect(entry.context.access_token).toBe('[redacted]');
    expect(entry.context.bearer).toBe('[redacted]');
    expect(entry.context.url).toBe('[redacted]');
    expect(entry.context.preview).toBe('[redacted]');
  });

  it('redacts a JWT embedded in longer error text, not just a bare one', async () => {
    logger.error('auth.get_session_failed', {
      error: new Error(
        'Invalid Refresh Token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig was rejected',
      ),
    });
    await settle();

    const [entry] = await getDiagnostics();
    const err = entry.context.error as Record<string, unknown>;
    // The reason survives; only the credential inside it is removed.
    expect(err.message).toContain('Invalid Refresh Token');
    expect(err.message).toContain('was rejected');
    expect(err.message).not.toContain('eyJhbGci');
    expect(err.message).toContain('[redacted]');
  });

  it('redacts a token query parameter wherever it appears', async () => {
    logger.error('photos.sign_urls_failed', {
      detail: 'GET https://x.co/a.jpg?width=10&access_token=abc123secret failed with 403',
    });
    await settle();

    const [entry] = await getDiagnostics();
    expect(entry.context.detail).not.toContain('abc123secret');
    expect(entry.context.detail).toContain('403');
  });

  it('redacts a coordinate pair embedded in an arbitrary string', async () => {
    // A 404 path is user-controlled text. Denying keys named `latitude` only
    // covers values handed over deliberately; the contract is that a position
    // never reaches diagnostics at all.
    logger.warn('nav.route_not_found', { path: '/site/-1.286389,36.817223/photos' });
    await settle();

    const [entry] = await getDiagnostics();
    expect(entry.context.path).not.toContain('1.286389');
    expect(entry.context.path).toContain('[redacted]');
    // The useful part of the route survives.
    expect(entry.context.path).toContain('/site/');
  });

  it('leaves ordinary numbers alone', async () => {
    logger.info('report.generated', { detail: 'took 1.25s, version 2.10.1, cost 1200.50' });
    await settle();

    const [entry] = await getDiagnostics();
    expect(entry.context.detail).toBe('took 1.25s, version 2.10.1, cost 1200.50');
  });

  it('redacts personal identifiers passed by name', async () => {
    logger.info('auth.sign_in_started', {
      email: 'someone@example.com',
      full_name: 'A Person',
      phone: '+254700000000',
      method: 'password',
    });
    await settle();

    const [entry] = await getDiagnostics();
    expect(entry.context.email).toBe('[redacted]');
    expect(entry.context.full_name).toBe('[redacted]');
    expect(entry.context.phone).toBe('[redacted]');
    // What actually happened survives.
    expect(entry.context.method).toBe('password');
  });

  it('serialises an Error instead of flattening it to {}', async () => {
    logger.error('report.pdf_failed', { error: new TypeError('boom') });
    await settle();

    const [entry] = await getDiagnostics();
    const err = entry.context.error as Record<string, unknown>;
    expect(err.name).toBe('TypeError');
    expect(err.message).toBe('boom');
    expect(typeof err.stack).toBe('string');
  });

  it('promotes a string message out of context and records the session', async () => {
    logger.info('sync.started', { message: 'draining queue', count: 3 });
    await settle();

    const [entry] = await getDiagnostics();
    expect(entry.message).toBe('draining queue');
    expect(entry.context.message).toBeUndefined();
    expect(entry.session_id).toBe(SESSION_ID);
    expect(entry.sent).toBe(0);
  });

  it('keeps quiet in the console outside development, but still records', async () => {
    // Tests run with MODE=test, so the console threshold is the production one.
    // The property that matters is that raising it costs nothing: the entry is
    // still buffered, still flushable, and still in diagnostics().
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    logger.info('sync.started', { count: 1 });
    logger.warn('nav.route_not_found', { path: '/x' });
    await settle();

    expect(info).not.toHaveBeenCalled();   // below the threshold
    expect(warn).toHaveBeenCalled();       // at it

    const events = (await getDiagnostics()).map((e) => e.event);
    expect(events).toContain('sync.started');        // recorded regardless
    expect(events).toContain('nav.route_not_found');

    info.mockRestore();
    warn.mockRestore();
  });

  it('renders a pasteable trail', async () => {
    logger.warn('nav.route_not_found', { path: '/nope' });
    await settle();

    const text = await getDiagnosticsText();
    expect(text).toContain('nav.route_not_found');
    expect(text).toContain(SESSION_ID);
  });
});

describe('logger — flush', () => {
  beforeEach(async () => {
    await db.logs.clear();
    vi.clearAllMocks();
    // Ownership is module state, so it is set explicitly rather than inherited
    // from whichever test ran last.
    setLogUser(null);
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true, writable: true });
  });

  it('retains entries and sends nothing when there is no session', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });

    logger.error('auth.email_verification_failed', { reason: 'expired' });
    await settle();
    await flushLogs();

    expect(mocks.insert).not.toHaveBeenCalled();
    // The line is still readable locally -- this is the failed-login case.
    expect(await db.logs.where('sent').equals(0).count()).toBe(1);
  });

  it('sends buffered entries and marks them sent', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
    mocks.insert.mockResolvedValue({ error: null });

    logger.error('sync.upload_photo_failed', { attempt: 2 });
    await settle();
    await flushLogs();

    expect(mocks.insert).toHaveBeenCalledTimes(1);
    const rows = mocks.insert.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect(rows[0].user_id).toBe('user-1');
    expect(rows[0].event).toBe('sync.upload_photo_failed');
    expect(await db.logs.where('sent').equals(0).count()).toBe(0);
  });

  it('marks a genuinely signed-out line as pre-auth', async () => {
    // Ownership resolved, and the answer was "nobody". Distinct from the
    // startup case below, where nobody had looked yet.
    setLogUser(null);
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'whoever-logged-in' } } } });
    mocks.insert.mockResolvedValue({ error: null });

    logger.warn('auth.verification_timed_out');
    await settle();
    await flushLogs();

    const rows = mocks.insert.mock.calls[0][0];
    expect(rows[0].user_id).toBe('whoever-logged-in');
    expect(rows[0].context.captured_before_auth).toBe(true);
    expect(rows[0].context.owner_unknown).toBeUndefined();
  });

  it('marks a startup line as owner_unknown, not as pre-auth', async () => {
    // The app renders before getSession() resolves, so anything logged in that
    // window has an owner nobody has established yet. Labelling it
    // captured_before_auth would assert something that was never checked.
    await db.logs.add({
      session_id: 'boot', level: 'error', event: 'ui.error_boundary',
      context: {}, occurred_at: new Date().toISOString(),
      user_id: null, owner_known: 0, sent: 0,
    });

    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'signed-in-later' } } } });
    mocks.insert.mockResolvedValue({ error: null });

    await flushLogs();

    const rows = mocks.insert.mock.calls[0][0];
    expect(rows[0].event).toBe('ui.error_boundary');
    expect(rows[0].context.owner_unknown).toBe(true);
    expect(rows[0].context.captured_before_auth).toBeUndefined();
  });

  it('keeps entries and does not log about itself when the insert fails', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
    mocks.insert.mockResolvedValue({ error: { message: 'permission denied' } });

    logger.error('report.zip_failed', { reason: 'oom' });
    await settle();

    const before = await db.logs.count();
    await flushLogs();
    await settle();

    // Unchanged count is the anti-recursion assertion: a flush failure that
    // logged itself would add a row here, and then another on the next attempt.
    expect(await db.logs.count()).toBe(before);
    expect(await db.logs.where('sent').equals(0).count()).toBe(before);
  });

  it('never uploads one user\'s entries under another user\'s session', async () => {
    // A shared device: user A logs something, then user B signs in. Ownership is
    // stamped when the entry is written, so B's flush must leave A's row alone.
    await db.logs.bulkAdd([
      {
        session_id: 'shared-device', level: 'error', event: 'report.pdf_failed',
        context: {}, occurred_at: new Date().toISOString(), user_id: 'user-A', owner_known: 1, sent: 0,
      },
      {
        session_id: 'shared-device', level: 'error', event: 'sync.run_failed',
        context: {}, occurred_at: new Date().toISOString(), user_id: 'user-B', owner_known: 1, sent: 0,
      },
    ]);

    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-B' } } } });
    mocks.insert.mockResolvedValue({ error: null });

    await flushLogs();

    const rows = mocks.insert.mock.calls[0][0];
    expect(rows).toHaveLength(1);
    expect(rows[0].user_id).toBe('user-B');
    expect(rows[0].event).toBe('sync.run_failed');
    // A's entry is untouched, still waiting for A.
    expect(await db.logs.where('sent').equals(0).count()).toBe(1);
  });

  it('does not attempt a flush while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false, writable: true });
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });

    logger.error('sync.run_failed', {});
    await settle();
    await flushLogs();

    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
