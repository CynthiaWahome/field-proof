// Structured logging -- issue #60
//
// Before this existed there were thirty console.* calls scattered through src/.
// They printed to whichever browser happened to be open and were transmitted
// nowhere, so a tester hitting a bug on a phone produced no record: the output
// died with the tab. Every one of them is now a call into here.
//
// Two sinks, deliberately:
//
//   console    -- immediate, for whoever has DevTools open right now
//   IndexedDB  -- durable, flushed to public.client_events when there is a
//                 session and a network
//
// The buffer is not an optimisation. This app is offline-first: inserting
// straight into Postgres would fail at exactly the moment a field worker most
// needs the failure recorded. Writing locally first means a log survives the
// thing it is describing.

import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { db, type BufferedLogEntry } from '@/lib/db';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogContext = Record<string, unknown>;

/**
 * Correlates every line from one page session. Kept in sessionStorage so a
 * reload continues the same trail instead of starting a new one -- a bug that
 * reproduces across a refresh is still one story.
 */
const SESSION_KEY = 'fieldproof.log.session';

function resolveSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const fresh = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, fresh);
    return fresh;
  } catch {
    // Private mode, or storage disabled. An in-memory id still correlates the
    // current page, which is most of the value.
    return crypto.randomUUID();
  }
}

export const SESSION_ID = resolveSessionId();

/**
 * The authenticated user as of right now, kept in sync by startLogFlushing.
 *
 * write() is synchronous and must stay that way -- logging cannot sit on the
 * caller's critical path -- so ownership is read from here rather than awaited.
 * Stamping it at write time is what stops one person's entries being uploaded
 * under the next person's session when a device is shared, which on a field
 * crew is normal rather than exceptional.
 */
let currentUserId: string | null = null;

/**
 * False until the session has actually been read back. Distinguishes "nobody
 * was signed in" from "nobody had looked yet", which are the same `null` but
 * very different claims about a log line.
 */
let ownershipResolved = false;

export function setLogUser(userId: string | null): void {
  currentUserId = userId;
  ownershipResolved = true;
}

const APP_MODE = import.meta.env.MODE ?? 'unknown';

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

/**
 * The lowest level that reaches the browser console.
 *
 * Development mirrors everything, which is the point of having it. Production
 * keeps the console for things that want attention -- a visitor who opens
 * DevTools should not find a running commentary of internal events, and it
 * advertises the app's inner structure for no benefit.
 *
 * Nothing is lost by raising this. Every level still reaches the local buffer
 * and the server, and `fieldproof.diagnostics()` reads the buffer rather than
 * the console, so the full trace is available in production exactly as before.
 */
const CONSOLE_MIN_LEVEL: LogLevel = APP_MODE === 'development' ? 'debug' : 'warn';

// ---------------------------------------------------------------------------
// Redaction
// ---------------------------------------------------------------------------
// The product's sensitive data is the evidence itself: coordinates, photographs,
// signatures. None of it belongs in a diagnostics table. What is useful about a
// location reading is its accuracy and whether it was rejected -- never where
// the person was. Enforced here rather than in SQL because Postgres cannot
// cheaply police the shape of a JSONB blob, and because the call sites should
// not have to remember.

const REDACTED = '[redacted]';

const DENIED_KEYS = new Set([
  'latitude', 'longitude', 'lat', 'lng', 'lon', 'coords', 'coordinates',
  'position', 'location', 'location_name', 'address',
  'access_token', 'refresh_token', 'token', 'id_token', 'jwt',
  'authorization', 'apikey', 'api_key', 'anon_key', 'service_role_key',
  'password', 'secret', 'signature', 'signed_url', 'signedurl',
  // An address identifies a person. Diagnostics are read by people who need to
  // know what happened, not to whom.
  'email', 'user_email', 'full_name', 'fullname', 'phone', 'shop_phone',
  'blob', 'bytes', 'file', 'photo', 'before_photo_blob', 'after_photo_blob',
]);

const MAX_STRING = 500;
const MAX_DEPTH = 4;

/**
 * A JWT anywhere in the string, not only at the start. Supabase surfaces tokens
 * inside longer error text, so an anchored match missed exactly the case that
 * matters. `eyJ` is base64 for `{"`, so this needs a header segment, a dot and a
 * payload segment -- specific enough not to fire on ordinary prose.
 */
const JWT_PATTERN = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{2,}(?:\.[A-Za-z0-9_-]*)?/g;

/** `token=<value>` in a query string, however deep in the text it appears. */
const TOKEN_PARAM_PATTERN = /([?&](?:access_token|refresh_token|token|apikey)=)[^&\s"']+/gi;

/**
 * A coordinate pair embedded in free text -- a 404 path, an error message, any
 * user-controlled string that happens to carry a position.
 *
 * Denying keys named `latitude` and the like only covers values we hand over
 * deliberately. This module's contract is that a position never reaches
 * diagnostics at all, and a contract that holds only for well-named fields is
 * not a contract. Four decimal places is roughly eleven metres, which is
 * precise enough to be a location and specific enough not to match ordinary
 * numbers like a version string or a price.
 */
const COORD_PAIR_PATTERN = /-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/g;

/** The whole value is a credential or a local handle; nothing of it is safe. */
function isWhollySensitive(value: string): boolean {
  return (
    value.includes('/storage/v1/object/sign') ||
    value.startsWith('blob:') ||
    value.startsWith('data:')
  );
}

/**
 * Redacts in place rather than discarding the whole string, so an error message
 * that happens to embed a token still says what went wrong.
 */
function scrubString(value: string): string {
  if (isWhollySensitive(value)) return REDACTED;
  const scrubbed = value
    .replace(JWT_PATTERN, REDACTED)
    .replace(TOKEN_PARAM_PATTERN, `$1${REDACTED}`)
    .replace(COORD_PAIR_PATTERN, REDACTED);
  return scrubbed.length > MAX_STRING ? `${scrubbed.slice(0, MAX_STRING)}…[truncated]` : scrubbed;
}

function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') return scrubString(value);

  if (typeof value === 'number' || typeof value === 'boolean') return value;

  // Errors do not serialise through JSON.stringify -- message and stack are
  // non-enumerable, so a raw error logs as {}. That silent emptiness is half of
  // why the old console.error calls were useless even when someone read them.
  if (value instanceof Error) {
    // message and stack were previously passed through raw. Supabase error text
    // can carry a token or a signed URL, so both go through the scrubber.
    return {
      name: scrubString(value.name),
      message: scrubString(value.message),
      stack: typeof value.stack === 'string' ? scrubString(value.stack.slice(0, 2000)) : undefined,
    };
  }

  if (value instanceof Blob) return { blob: true, size: value.size, type: value.type };

  if (depth >= MAX_DEPTH) return '[depth limit]';

  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitize(v, depth + 1));

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = DENIED_KEYS.has(k.toLowerCase()) ? REDACTED : sanitize(v, depth + 1);
    }
    return out;
  }

  return String(value);
}

// ---------------------------------------------------------------------------
// Flood control
// ---------------------------------------------------------------------------
// A bug in a render loop can emit thousands of lines a second. Unbounded, that
// fills the device's storage and then a production table. The cap is a courtesy
// rather than a guarantee -- a hostile client can always write whatever it likes
// within its RLS grant -- but it stops honest bugs from becoming incidents.

const MAX_PER_MINUTE = 120;
const MAX_BUFFERED = 2000;
const FLUSH_BATCH = 50;
const FLUSH_INTERVAL_MS = 30_000;

let windowStartedAt = Date.now();
let windowCount = 0;
let rateLimitAnnounced = false;

function withinRateLimit(): boolean {
  const now = Date.now();
  if (now - windowStartedAt > 60_000) {
    windowStartedAt = now;
    windowCount = 0;
    rateLimitAnnounced = false;
  }
  windowCount += 1;
  if (windowCount <= MAX_PER_MINUTE) return true;
  if (!rateLimitAnnounced) {
    rateLimitAnnounced = true;
    // console only. Routing this through the logger would consume the very
    // budget it is reporting on.
    console.warn(`[logger] rate limit hit (${MAX_PER_MINUTE}/min) -- dropping further entries this minute`);
  }
  return false;
}

// ---------------------------------------------------------------------------
// The sinks
// ---------------------------------------------------------------------------

function toConsole(entry: BufferedLogEntry): void {
  if (LEVEL_ORDER[entry.level] < LEVEL_ORDER[CONSOLE_MIN_LEVEL]) return;

  const prefix = `[${entry.level}] ${entry.event}`;
  const payload = { session: entry.session_id.slice(0, 8), ...entry.context };
  if (entry.level === 'error') console.error(prefix, entry.message ?? '', payload);
  else if (entry.level === 'warn') console.warn(prefix, entry.message ?? '', payload);
  else if (entry.level === 'debug') console.debug(prefix, entry.message ?? '', payload);
  else console.info(prefix, entry.message ?? '', payload);
}

async function toBuffer(entry: BufferedLogEntry): Promise<void> {
  try {
    const newId = await db.logs.add(entry);

    // Trim oldest-sent-first. Entries still waiting to go out are worth more
    // than ones already in Postgres, so they are evicted last.
    const total = await db.logs.count();
    if (total > MAX_BUFFERED) {
      const excess = total - MAX_BUFFERED;
      const sent = await db.logs.where('sent').equals(1).limit(excess).toArray();
      const ids = sent.map((r) => r.id!).filter((id) => id !== undefined);
      if (ids.length) await db.logs.bulkDelete(ids);
      if (ids.length < excess) {
        // Ordered by primary key, not by occurred_at. occurred_at is the device
        // clock: if it moves backward, the newest rows carry the oldest stamps
        // and get evicted first -- including the one just written.
        const oldest = await db.logs.orderBy(':id').limit(excess - ids.length).toArray();
        await db.logs.bulkDelete(
          oldest.map((r) => r.id!).filter((id) => id !== undefined && id !== newId),
        );
      }
    }
  } catch (err) {
    // A failing buffer must not break the caller. Nothing here goes through the
    // logger -- that is the recursion this whole module has to avoid.
    console.error('[logger] could not buffer entry', err);
  }
}

// ---------------------------------------------------------------------------
// Flush
// ---------------------------------------------------------------------------

let flushing = false;

/**
 * Sends buffered entries to public.client_events.
 *
 * Silent by design when there is no session: the RLS insert policy requires
 * `user_id = auth.uid()`, so a line written during a failed login has nobody to
 * attribute it to. Those rows wait. They are still readable locally, and
 * Supabase's own Auth logs cover the server half of that flow.
 */
export async function flushLogs(): Promise<void> {
  if (flushing) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  flushing = true;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return;

    // Filtered by ownership BEFORE limiting. Taking a fixed-size batch first
    // and filtering after would let another user's backlog starve this one's.
    const pending = await db.logs
      .where('sent')
      .equals(0)
      .filter((entry) => entry.user_id === null || entry.user_id === userId)
      .limit(FLUSH_BATCH)
      .toArray();
    if (!pending.length) return;

    const rows = pending.map((entry) => ({
      user_id: entry.user_id ?? userId,
      session_id: entry.session_id,
      level: entry.level,
      event: entry.event,
      message: entry.message ?? null,
      // RLS requires user_id = auth.uid(), so a row with no known owner can
      // only be stored under the current user. The context says which kind of
      // claim that is, rather than letting the column imply a certainty that
      // was never established:
      //
      //   owner_unknown        -- written before the session had been read back
      //   captured_before_auth -- written while genuinely signed out
      //
      // The cast is the one place this module asserts something the compiler
      // cannot check: sanitize() only ever emits strings, finite numbers,
      // booleans, plain objects and arrays, which is exactly Json -- but its
      // input is `unknown`, so that guarantee lives in the function rather than
      // in the type. Widening LogContext to Json instead would make every call
      // site fight the type for no gain.
      // `!== 1` rather than `=== 0`: an entry buffered by an older build has no
      // owner_known at all, and an absent field is not a statement that nobody
      // was signed in.
      context: (entry.owner_known !== 1
        ? { ...entry.context, owner_unknown: true }
        : entry.user_id === null
          ? { ...entry.context, captured_before_auth: true }
          : entry.context) as Json,
      app_version: APP_MODE,
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 300) : null,
      occurred_at: entry.occurred_at,
    }));

    const { error } = await supabase.from('client_events').insert(rows);
    if (error) {
      // console only, and deliberately not retried here. Re-logging a flush
      // failure would append a row describing the failure to append rows.
      console.error('[logger] flush failed, entries retained locally', error.message);
      return;
    }

    await db.logs.bulkUpdate(
      pending.map((entry) => ({ key: entry.id!, changes: { sent: 1 as const } })),
    );
  } catch (err) {
    console.error('[logger] flush threw, entries retained locally', err);
  } finally {
    flushing = false;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

function write(level: LogLevel, event: string, context: LogContext = {}): void {
  if (!withinRateLimit()) return;

  const { message, ...rest } = context;
  const entry: BufferedLogEntry = {
    session_id: SESSION_ID,
    level,
    event,
    message: typeof message === 'string' ? message : undefined,
    context: (sanitize(rest) as LogContext) ?? {},
    occurred_at: new Date().toISOString(),
    user_id: currentUserId,
    owner_known: ownershipResolved ? 1 : 0,
    sent: 0,
  };

  toConsole(entry);
  // Not awaited: logging must never be on the caller's critical path.
  void toBuffer(entry);
}

export const logger = {
  debug: (event: string, context?: LogContext) => write('debug', event, context),
  info: (event: string, context?: LogContext) => write('info', event, context),
  warn: (event: string, context?: LogContext) => write('warn', event, context),
  error: (event: string, context?: LogContext) => write('error', event, context),
};

/**
 * The local trail, newest last -- what you paste into an issue after reproducing
 * something. Reads from the buffer rather than the server so it works offline
 * and before login, which is when it is most often needed.
 */
export async function getDiagnostics(limit = 200): Promise<BufferedLogEntry[]> {
  try {
    const rows = await db.logs.orderBy('occurred_at').reverse().limit(limit).toArray();
    return rows.reverse();
  } catch (err) {
    console.error('[logger] could not read diagnostics', err);
    return [];
  }
}

/** The same trail as pasteable text. */
export async function getDiagnosticsText(limit = 200): Promise<string> {
  const rows = await getDiagnostics(limit);
  const header = `FieldProof diagnostics · session ${SESSION_ID} · mode ${APP_MODE} · ${rows.length} entries`;
  const body = rows.map((r) =>
    `${r.occurred_at} ${r.level.toUpperCase().padEnd(5)} ${r.event}` +
    `${r.message ? ` — ${r.message}` : ''} ${JSON.stringify(r.context)}`,
  );
  return [header, ...body].join('\n');
}

/**
 * Starts periodic flushing. Called once from the app entry point; safe to call
 * again, which matters under React strict mode's double-invoked effects.
 */
let started = false;

export function startLogFlushing(): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  // A console handle, because a diagnostics trail nobody can reach is not a
  // diagnostics trail. In DevTools, on any build including production:
  //
  //   await fieldproof.diagnostics()      -> the trail as text
  //   await fieldproof.diagnosticsJson()  -> the same rows as objects
  //   await fieldproof.flush()            -> push to the server now
  //
  // Read-only over data already sitting in this browser, so it grants the
  // viewer nothing they did not already have.
  (window as unknown as Record<string, unknown>).fieldproof = {
    sessionId: SESSION_ID,
    diagnostics: getDiagnosticsText,
    diagnosticsJson: getDiagnostics,
    flush: flushLogs,
  };

  // Keep ownership current. Without this, currentUserId stays null and every
  // entry would be attributed at flush time to whoever happens to be signed in.
  void supabase.auth.getSession().then(({ data: { session } }) => {
    setLogUser(session?.user?.id ?? null);
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    setLogUser(session?.user?.id ?? null);
    // Signing in is the moment a pre-auth backlog can finally be sent.
    if (session?.user?.id) void flushLogs();
  });

  void flushLogs();
  window.setInterval(() => void flushLogs(), FLUSH_INTERVAL_MS);

  // Coming back online is the moment the backlog can actually move.
  window.addEventListener('online', () => void flushLogs());

  // A closing tab is the last chance for anything still queued. Best effort:
  // the browser may cut the request off, which is why the row stays marked
  // unsent until the insert is confirmed.
  window.addEventListener('pagehide', () => void flushLogs());
}
