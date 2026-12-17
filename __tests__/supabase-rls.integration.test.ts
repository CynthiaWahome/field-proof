/**
 * @vitest-environment node
 *
 * Supabase local integration tests for the database access rules and the
 * photo upload Edge Function.
 *
 * Gating: this suite runs only when both environment variables are present:
 *   - SUPABASE_INTEGRATION_TEST=1
 *   - SUPABASE_STATUS_JSON=/path/to/supabase-status.json (the output of `npx supabase status -o json`)
 *
 * The default `npm test` command skips this suite, so no local stack is
 * required to run the unit tests.
 *
 * Local run, against a running local Supabase stack:
 *   STATUS_JSON=$(mktemp -t supabase-status.XXXXXX.json)
 *   npx -y supabase@latest status -o json > "$STATUS_JSON"
 *   SUPABASE_INTEGRATION_TEST=1 SUPABASE_STATUS_JSON="$STATUS_JSON" npx vitest run __tests__/supabase-rls.integration.test.ts
 *   rm -f "$STATUS_JSON"
 *
 * Continuous integration run, which mirrors the local run:
 *   npx -y supabase@latest start --exclude logflare,vector
 *   npx -y supabase@latest db reset
 *   npx -y supabase@latest status -o json > /tmp/supabase-status.json
 *   SUPABASE_INTEGRATION_TEST=1 SUPABASE_STATUS_JSON=/tmp/supabase-status.json npx vitest run __tests__/supabase-rls.integration.test.ts
 *   npx -y supabase@latest stop
 *
 * The suite uses Node's global fetch, FormData, and Blob (Node 18 or
 * later), so no new dependencies are required. It creates fresh test
 * users A and B on each run through the local Auth sign-up API. Tokens
 * and keys are never printed; only truncated user identifiers may appear
 * in test output.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { readFileSync, unlinkSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'node:crypto';

// The suite is skipped unless it is explicitly enabled and a status file path is provided.
const INTEGRATION_ENABLED = process.env.SUPABASE_INTEGRATION_TEST === '1';
const STATUS_JSON_PATH = process.env.SUPABASE_STATUS_JSON;
const SHOULD_RUN = INTEGRATION_ENABLED && !!STATUS_JSON_PATH;

const describeOrSkip = SHOULD_RUN ? describe : describe.skip;

// Helpers for requests to the local Supabase stack.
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

// Integration tests for the database access rules and photo uploads.
describeOrSkip('Supabase local access rules and photo upload integration', () => {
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

  // Worker B uploads a photo signed in as worker B.
  it("worker B can upload a photo to a path under worker B's own folder", async () => {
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

  // Worker A uploads the same photo bytes signed in as worker A.
  it("worker A can upload the same photo bytes to a path under worker A's own folder with the same server hash", async () => {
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

  // An upload that presents only the anonymous key, with no signed-in user.
  it('a photo upload presenting only the anonymous key is rejected as unauthenticated', async () => {
    const { status } = await httpMultipart(
      `${API}/functions/v1/upload-photo`, ANON, ANON, beforeBytes, beforeHash, 'before.jpg'
    );
    expect(status).toBe(401);
  }, 30000);

  // Worker B attempts to create a submission stamped with worker A's id.
  it("a submission stamped with another worker's id is rejected when signed in as worker B", async () => {
    const { status, body } = await httpJson(
      'POST', `${API}/rest/v1/submissions`, ANON, B_TOK,
      { field_worker_id: A_ID, status: 'pending', shop_name: 'RLS test T1' },
      true
    );
    expect(status).toBe(403);
    const j = body as Record<string, unknown>;
    expect(j.code).toBe('42501');
  }, 30000);

  // Worker A creates a submission stamped with worker A's own id.
  it("worker A can create a submission stamped with the signed-in worker's own id", async () => {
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

  // Worker B creates a submission stamped with worker B's own id.
  it("worker B can create a submission stamped with the signed-in worker's own id", async () => {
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

  // A submission that presents only the anonymous key, with no signed-in user.
  it('a submission presenting only the anonymous key is rejected as unauthenticated', async () => {
    const { status } = await httpJson(
      'POST', `${API}/rest/v1/submissions`, ANON, ANON,
      { field_worker_id: A_ID, status: 'pending', shop_name: 'RLS test T4' },
      true
    );
    expect(status).toBe(401);
  }, 30000);

  // Worker B attempts to create a submission stamped with worker A's id that references the photo path uploaded earlier in this suite.
  it("a submission stamped with another worker's id is rejected even when it references a valid uploaded photo path", async () => {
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

  // Worker B attempts to read Worker A's profile — RLS filters to zero rows.
  it('worker B cannot read worker A profile', async () => {
    const { status, body } = await httpJson(
      'GET',
      `${API}/rest/v1/profiles?select=*&user_id=eq.${A_ID}`,
      ANON,
      B_TOK,
    );
    expect(status).toBe(200);
    const arr = body as Array<Record<string, unknown>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBe(0);
  }, 30000);

  // Worker A can still read their own profile — owner SELECT is allowed.
  it('worker A can read their own profile', async () => {
    const { status, body } = await httpJson(
      'GET',
      `${API}/rest/v1/profiles?select=*&user_id=eq.${A_ID}`,
      ANON,
      A_TOK,
    );
    expect(status).toBe(200);
    const arr = body as Array<Record<string, unknown>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBeGreaterThan(0);
  }, 30000);

  // Worker B attempts to read Worker A's roles — RLS filters to zero rows.
  it('worker B cannot read worker A roles', async () => {
    const { status, body } = await httpJson(
      'GET',
      `${API}/rest/v1/user_roles?select=*&user_id=eq.${A_ID}`,
      ANON,
      B_TOK,
    );
    expect(status).toBe(200);
    const arr = body as Array<Record<string, unknown>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBe(0);
  }, 30000);

  // Worker B attempts to read all projects — admin-only SELECT, zero rows.
  it('worker B cannot read all projects', async () => {
    const { status, body } = await httpJson(
      'GET',
      `${API}/rest/v1/projects?select=*`,
      ANON,
      B_TOK,
    );
    expect(status).toBe(200);
    const arr = body as Array<Record<string, unknown>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBe(0);
  }, 30000);

  // Worker B attempts to read all organizations — admin-only SELECT, zero rows.
  it('worker B cannot read all organizations', async () => {
    const { status, body } = await httpJson(
      'GET',
      `${API}/rest/v1/organizations?select=*`,
      ANON,
      B_TOK,
    );
    expect(status).toBe(200);
    const arr = body as Array<Record<string, unknown>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBe(0);
  }, 30000);

  // Worker B attempts to read all regions — admin-only SELECT, zero rows.
  it('worker B cannot read all regions', async () => {
    const { status, body } = await httpJson(
      'GET',
      `${API}/rest/v1/regions?select=*`,
      ANON,
      B_TOK,
    );
    expect(status).toBe(200);
    const arr = body as Array<Record<string, unknown>>;
    expect(Array.isArray(arr)).toBe(true);
    expect(arr.length).toBe(0);
  }, 30000);

  // Worker B attempts to execute find_account_by_phone — revoked from authenticated.
  // Supabase returns 404 (function not exposed to this role) rather than 403;
  // either way worker B cannot execute it, which is the security goal.
  it('worker B cannot execute find_account_by_phone', async () => {
    const { status } = await httpJson(
      'POST',
      `${API}/rest/v1/rpc/find_account_by_phone`,
      ANON,
      B_TOK,
      { phone: '+254700000000' },
    );
    expect(status).toBe(404);
  }, 30000);
});