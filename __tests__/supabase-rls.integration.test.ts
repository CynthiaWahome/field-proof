/**
 * @vitest-environment node
 *
 * Supabase Local Integration Tests — T1-T4 + P1-P4
 *
 * GATING: This suite only runs when BOTH env vars are present:
 *   - SUPABASE_INTEGRATION_TEST=1
 *   - SUPABASE_STATUS_JSON=/path/to/supabase-status.json (output of `npx supabase status -o json`)
 *
 * DEFAULT `npm test` SKIPS THIS SUITE (no stack needed, no env vars).
 *
 * LOCAL RUN (against running Colima stack):
 *   STATUS_JSON=$(mktemp -t supabase-status.XXXXXX.json)
 *   npx -y supabase@latest status -o json > "$STATUS_JSON"
 *   SUPABASE_INTEGRATION_TEST=1 SUPABASE_STATUS_JSON="$STATUS_JSON" npx vitest run __tests__/supabase-rls.integration.test.ts
 *   rm -f "$STATUS_JSON"
 *
 * CI RUN (mirrors local):
 *   npx -y supabase@latest start --exclude logflare,vector
 *   npx -y supabase@latest db reset
 *   npx -y supabase@latest status -o json > /tmp/supabase-status.json
 *   SUPABASE_INTEGRATION_TEST=1 SUPABASE_STATUS_JSON=/tmp/supabase-status.json npx vitest run __tests__/supabase-rls.integration.test.ts
 *   npx -y supabase@latest stop
 *
 * Uses Node's global fetch + FormData + Blob (Node 18+). No new deps.
 * Creates fresh throwaway users A/B per run via local Auth signup API.
 * Never prints tokens/keys (truncated uids only).
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { readFileSync, unlinkSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'node:crypto';

// --- Gating: skip unless explicitly enabled + status file present ---
const INTEGRATION_ENABLED = process.env.SUPABASE_INTEGRATION_TEST === '1';
const STATUS_JSON_PATH = process.env.SUPABASE_STATUS_JSON;
const SHOULD_RUN = INTEGRATION_ENABLED && !!STATUS_JSON_PATH;

const describeOrSkip = SHOULD_RUN ? describe : describe.skip;

// --- Helpers ---
function loadStatus(): { API_URL: string; ANON_KEY: string } {
  if (!STATUS_JSON_PATH) throw new Error('SUPABASE_STATUS_JSON not set');
  const raw = readFileSync(STATUS_JSON_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed.API_URL || !parsed.ANON_KEY) {
    throw new Error('status JSON missing API_URL or ANON_KEY');
  }
  return { API_URL: parsed.API_URL.replace(/\/$/, ''), ANON_KEY: parsed.ANON_KEY };
}

function httpJson(
  method: string,
  url: string,
  apikey: string,
  bearer: string | null,
  body?: Record<string, unknown>,
  preferRepresentation = false,
): Promise<{ status: number; body: unknown }> {
  const data = body ? JSON.stringify(body) : undefined;
  const headers: Record<string, string> = {
    apikey,
    'Content-Type': 'application/json',
  };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  if (preferRepresentation) headers.Prefer = 'return=representation';

  return fetch(url, { method, headers, body: data }).then(async (r) => {
    const text = await r.text();
    let body: unknown;
    try { body = text ? JSON.parse(text) : null; } catch { body = text.slice(0, 400); }
    return { status: r.status, body };
  });
}

function httpMultipart(
  url: string,
  apikey: string,
  bearer: string | null,
  fileBytes: Uint8Array,
  clientHash: string,
  filename: string,
): Promise<{ status: number; body: unknown }> {
  const boundary = `----RLSTest${crypto.randomBytes(8).toString('hex')}`;
  const parts: Buffer[] = [];

  const appendField = (name: string, value: string) => {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  };

  parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: image/jpeg\r\n\r\n`));
  parts.push(Buffer.from(fileBytes));
  parts.push(Buffer.from('\r\n'));
  appendField('client_hash', clientHash);
  appendField('filename', filename);
  parts.push(Buffer.from(`--${boundary}--\r\n`));

  const body = Buffer.concat(parts);

  const headers: Record<string, string> = {
    apikey,
    'Content-Type': `multipart/form-data; boundary=${boundary}`,
  };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;

  return fetch(url, { method: 'POST', headers, body }).then(async (r) => {
    const text = await r.text();
    let body: unknown;
    try { body = text ? JSON.parse(text) : null; } catch { body = text.slice(0, 400); }
    return { status: r.status, body };
  });
}

function signUp(API: string, ANON: string, email: string): Promise<{ userId: string; token: string }> {
  const pw = 'RlsTestPass9!';
  const body = { email, password: pw, data: { full_name: `RLS Test ${email}` } };
  return fetch(`${API}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).then(async (r) => {
    const j = await r.json();
    if (!j.access_token || !j.user?.id) {
      const text = JSON.stringify(j).slice(0, 300);
      throw new Error(`Signup failed: http=${r.status} body=${text}`);
    }
    return { userId: j.user.id, token: j.access_token };
  });
}

function sha256(bytes: Uint8Array): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function makeBytes(prefix: string, runId: string): Uint8Array {
  const mid = `${prefix}-${runId}`;
  return Uint8Array.from(Buffer.concat([
    Buffer.from('\xff\xd8\xff\xe0'),
    Buffer.from(mid),
    Buffer.alloc(48, 0),
    Buffer.from('\xff\xd9'),
  ]));
}

// --- Test Suite ---
describeOrSkip('Supabase Local RLS + Photo Integration (T1-T4, P1-P4)', () => {
  let API: string;
  let ANON: string;
  let A_ID: string;
  let A_TOK: string;
  let B_ID: string;
  let B_TOK: string;
  let runId: string;
  let beforeBytes: Uint8Array;
  let afterBytes: Uint8Array;
  let beforeHash: string;
  let afterHash: string;
  let p1Path: string;

  beforeAll(async () => {
    const status = loadStatus();
    API = status.API_URL;
    ANON = status.ANON_KEY;

    runId = crypto.randomBytes(4).toString('hex');
    const emailA = `a-${runId}@integration.local`;
    const emailB = `b-${runId}@integration.local`;

    const a = await signUp(API, ANON, emailA);
    const b = await signUp(API, ANON, emailB);
    A_ID = a.userId; A_TOK = a.token;
    B_ID = b.userId; B_TOK = b.token;

    beforeBytes = makeBytes('BEFORE', runId);
    afterBytes = makeBytes('AFTER', runId);
    beforeHash = sha256(beforeBytes);
    afterHash = sha256(afterBytes);
  }, 60000);

  // ---- P1: B uploads photo ----
  it('P1: B JWT uploads photo -> 200, path under B uid', async () => {
    const { status, body } = await httpMultipart(
      `${API}/functions/v1/upload-photo`, ANON, B_TOK, beforeBytes, beforeHash, 'before.jpg'
    );
    expect(status).toBe(200);
    const j = body as Record<string, unknown>;
    expect(j.path).toBeDefined();
    expect(typeof j.path).toBe('string');
    expect(j.path.startsWith(`${B_ID}/`)).toBe(true);
    expect(j.server_hash).toBe(beforeHash);
    expect(j.hash_mismatch).toBe(false);
    p1Path = j.path as string;
  }, 30000);

  // ---- P2: A uploads same bytes ----
  it('P2: A JWT uploads same bytes -> 200, path under A uid, same server hash', async () => {
    const { status, body } = await httpMultipart(
      `${API}/functions/v1/upload-photo`, ANON, A_TOK, beforeBytes, beforeHash, 'before.jpg'
    );
    expect(status).toBe(200);
    const j = body as Record<string, unknown>;
    expect(j.path).toBeDefined();
    expect(typeof j.path).toBe('string');
    expect(j.path.startsWith(`${A_ID}/`)).toBe(true);
    expect(j.server_hash).toBe(beforeHash);
    expect(j.hash_mismatch).toBe(false);
  }, 30000);

  // ---- P3: anon upload ----
  it('P3: anon key only upload -> 401 blocked', async () => {
    const { status } = await httpMultipart(
      `${API}/functions/v1/upload-photo`, ANON, ANON, beforeBytes, beforeHash, 'before.jpg'
    );
    expect(status).toBe(401);
  }, 30000);

  // ---- T1: B inserts as A ----
  it('T1: B JWT insert field_worker_id=A -> 403 code 42501', async () => {
    const { status, body } = await httpJson(
      'POST', `${API}/rest/v1/submissions`, ANON, B_TOK,
      { field_worker_id: A_ID, status: 'pending', shop_name: 'RLS test T1' },
      true
    );
    expect(status).toBe(403);
    const j = body as Record<string, unknown>;
    expect(j.code).toBe('42501');
  }, 30000);

  // ---- T2: A inserts as A ----
  it('T2: A JWT insert own -> 201 with returned row', async () => {
    const { status, body } = await httpJson(
      'POST', `${API}/rest/v1/submissions`, ANON, A_TOK,
      { field_worker_id: A_ID, status: 'pending', shop_name: 'RLS test T2' },
      true
    );
    expect(status).toBe(201);
    const arr = body as Array<Record<string, unknown>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBeGreaterThan(0);
    expect(arr[0].id).toBeDefined();
    expect(arr[0].field_worker_id).toBe(A_ID);
    expect(arr[0].status).toBe('pending');
  }, 30000);

  // ---- T3: B inserts as B ----
  it('T3: B JWT insert own -> 201 with returned row', async () => {
    const { status, body } = await httpJson(
      'POST', `${API}/rest/v1/submissions`, ANON, B_TOK,
      { field_worker_id: B_ID, status: 'pending', shop_name: 'RLS test T3' },
      true
    );
    expect(status).toBe(201);
    const arr = body as Array<Record<string, unknown>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBeGreaterThan(0);
    expect(arr[0].id).toBeDefined();
    expect(arr[0].field_worker_id).toBe(B_ID);
    expect(arr[0].status).toBe('pending');
  }, 30000);

  // ---- T4: anon inserts ----
  it('T4: anon key only insert -> 401 blocked', async () => {
    const { status } = await httpJson(
      'POST', `${API}/rest/v1/submissions`, ANON, ANON,
      { field_worker_id: A_ID, status: 'pending', shop_name: 'RLS test T4' },
      true
    );
    expect(status).toBe(401);
  }, 30000);

  // ---- P4: B inserts as A with P1 photo path ----
  it('P4: B JWT insert field_worker_id=A with P1 photo path -> 403 code 42501', async () => {
    const { status, body } = await httpJson(
      'POST', `${API}/rest/v1/submissions`, ANON, B_TOK,
      {
        field_worker_id: A_ID,
        status: 'pending',
        shop_name: 'RLS test P4',
        before_photo_url: p1Path,
        before_photo_hash: beforeHash,
        before_photo_client_hash: beforeHash,
      },
      true
    );
    expect(status).toBe(403);
    const j = body as Record<string, unknown>;
    expect(j.code).toBe('42501');
  }, 30000);
});