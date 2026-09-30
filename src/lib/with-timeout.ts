/**
 * One deadline primitive for the whole app.
 *
 * This existed already, privately, inside sync.ts -- which meant the upload path
 * was bounded and nothing else was. Reviewing #72 showed why that mattered:
 * `Promise.allSettled` stops a *rejection* from destroying a batch, but does
 * nothing about a request that simply never answers. Offline a fetch usually
 * rejects quickly; on a captive portal or a stalled mobile connection it hangs,
 * and a promise that never settles is indistinguishable from a frozen screen.
 *
 * Rejection and hanging are two different failure modes. Handling one is not
 * handling the other, so every network call that a screen waits on needs a
 * deadline, not just the ones that looked risky.
 */

/** Thrown on expiry, so callers can tell a deadline apart from a real error. */
export class TimeoutError extends Error {
  constructor(public readonly ms: number, label?: string) {
    super(`${label ?? 'Operation'} exceeded ${ms}ms`);
    this.name = 'TimeoutError';
  }
}

export const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Resolves with the value, or rejects with TimeoutError once `timeoutMs` passes.
 *
 * Takes a PromiseLike so a Supabase query builder can be passed directly --
 * those are thenables rather than real promises, and awaiting them is what
 * triggers the request.
 *
 * The timer is always cleared, including on the happy path, so a long-lived
 * screen does not accumulate pending timers.
 */
export async function withTimeout<T>(
  promiseLike: PromiseLike<T>,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  label?: string,
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const expiry = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new TimeoutError(timeoutMs, label)), timeoutMs);
  });

  try {
    return await Promise.race([Promise.resolve(promiseLike), expiry]);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}

/**
 * Never rejects. Returns `fallback` if the call fails *or* times out.
 *
 * For the case a screen actually has: this data would be nice, but its absence
 * must not stop the rest of the page from rendering. Keeps callers free of a
 * try/catch around every optional fetch.
 */
export async function withTimeoutOr<T>(
  promiseLike: PromiseLike<T>,
  fallback: T,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  label?: string,
): Promise<{ value: T; failed: boolean; error?: unknown }> {
  try {
    return { value: await withTimeout(promiseLike, timeoutMs, label), failed: false };
  } catch (error) {
    return { value: fallback, failed: true, error };
  }
}
