import { describe, it, expect, vi } from 'vitest';
import { withTimeout, withTimeoutOr, TimeoutError, DEFAULT_TIMEOUT_MS } from '@/lib/with-timeout';

/**
 * The point of this module is the distinction the #72 review drew out: a promise
 * that rejects and a promise that never settles are different failures, and
 * `Promise.allSettled` only handles the first. These tests pin the second.
 */
describe('withTimeout', () => {
  it('passes a value straight through when it arrives in time', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 1000)).resolves.toBe('ok');
  });

  it('rejects with TimeoutError when nothing ever settles', async () => {
    vi.useFakeTimers();
    const never = new Promise<string>(() => {});
    const raced = withTimeout(never, 8000, 'stalled call');

    const assertion = expect(raced).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(8000);
    await assertion;
    vi.useRealTimers();
  });

  it('names the operation and the budget, so a log line is diagnosable', async () => {
    vi.useFakeTimers();
    const raced = withTimeout(new Promise<string>(() => {}), 500, 'role lookup');
    const assertion = expect(raced).rejects.toThrow(/role lookup exceeded 500ms/);
    await vi.advanceTimersByTimeAsync(500);
    await assertion;
    vi.useRealTimers();
  });

  it('surfaces the original rejection rather than masking it as a timeout', async () => {
    const boom = new Error('permission denied');
    await expect(withTimeout(Promise.reject(boom), 1000)).rejects.toBe(boom);
  });

  it('accepts a thenable, which is what a Supabase query builder is', async () => {
    const thenable = { then: (res: (v: number) => void) => res(42) };
    await expect(withTimeout(thenable, 1000)).resolves.toBe(42);
  });

  it('clears its timer on the happy path, so long screens do not accumulate them', async () => {
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');
    await withTimeout(Promise.resolve('ok'), 1000);
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });

  it('defaults to a budget rather than waiting forever', () => {
    expect(DEFAULT_TIMEOUT_MS).toBeGreaterThan(0);
    expect(DEFAULT_TIMEOUT_MS).toBeLessThanOrEqual(15000);
  });
});

describe('withTimeoutOr', () => {
  it('reports success without touching the fallback', async () => {
    const r = await withTimeoutOr(Promise.resolve('live'), 'fallback', 1000);
    expect(r).toEqual({ value: 'live', failed: false });
  });

  it('falls back and flags failure on a rejection, never throwing', async () => {
    const r = await withTimeoutOr(Promise.reject(new Error('nope')), 'fallback', 1000);
    expect(r.value).toBe('fallback');
    expect(r.failed).toBe(true);
    expect(r.error).toBeInstanceOf(Error);
  });

  it('falls back on a hang too -- the case the callers actually hit', async () => {
    vi.useFakeTimers();
    const pending = withTimeoutOr(new Promise<string>(() => {}), 'fallback', 3000);
    await vi.advanceTimersByTimeAsync(3000);
    const r = await pending;
    expect(r.value).toBe('fallback');
    expect(r.failed).toBe(true);
    expect(r.error).toBeInstanceOf(TimeoutError);
    vi.useRealTimers();
  });
});
