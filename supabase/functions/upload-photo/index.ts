// upload-photo
//
// The single chokepoint for photo evidence entering the system.
//
// Why this exists: a hash computed on the worker's device proves nothing. The
// device controls both the photo and the number describing it, so anyone able
// to fake one can fake the other. The hash is only evidence if it is derived
// from the bytes the server actually received. That is what happens here.
//
// The client's own hash is accepted, recorded, and compared -- but it is never
// authoritative. A mismatch is flagged rather than rejected: the server hash is
// still the source of truth and tampering is still caught, while a worker in
// the field is not stranded with an unsubmittable record because compression
// produced slightly different bytes.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const BUCKET = 'photos';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    // Identify the caller from their own JWT. The upload path is namespaced by
    // user id, so this must come from the token rather than from the request
    // body -- a body field would let a caller write into another worker's space.
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Missing Authorization header' }, 401);

    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return json({ error: 'Invalid or expired session' }, 401);

    const form = await req.formData();
    const file = form.get('file');
    const clientHash = (form.get('client_hash') as string | null) ?? null;
    const filename = (form.get('filename') as string | null) ?? 'photo.jpg';

    if (!(file instanceof File)) return json({ error: 'No file provided' }, 400);

    // Hash the bytes we received, not the bytes anyone told us about.
    const bytes = await file.arrayBuffer();
    const serverHash = await sha256Hex(bytes);
    const mismatch = clientHash !== null && clientHash !== serverHash;

    // Storage writes use the service role: the bucket is not writable directly
    // by workers, so this function is the only way evidence gets in.
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Content-addressed path. The same bytes always land in the same place, so
    // a retried sync overwrites itself rather than creating a duplicate -- the
    // sync engine retries freely after a timeout.
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${user.id}/${serverHash}_${safeName}`;

    const { error: uploadError } = await admin.storage
      .from(BUCKET)
      .upload(path, bytes, {
        contentType: file.type || 'image/jpeg',
        upsert: true,
      });

    if (uploadError) return json({ error: `Upload failed: ${uploadError.message}` }, 500);

    // No public URL is returned. The bucket is private as of
    // 20240325000009, so getPublicUrl() would produce a link that 404s.
    // Callers store the path and sign it on demand via lib/photo-urls.
    return json({
      path,
      server_hash: serverHash,
      client_hash: clientHash,
      hash_mismatch: mismatch,
      bytes: file.size,
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
