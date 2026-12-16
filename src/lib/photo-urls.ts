import { supabase } from '@/integrations/supabase/client';
import { PHOTO_STORAGE_BUCKET, SIGNED_URL_TTL_SECONDS } from './constants';
import { logger } from '@/lib/logger';
import { withTimeoutOr, DEFAULT_TIMEOUT_MS } from '@/lib/with-timeout';

/**
 * Resolving storage objects to viewable URLs.
 *
 * The photos bucket is private (20240325000009), so `getPublicUrl` no longer
 * produces anything a browser can load. Everything that displays or embeds a
 * photo goes through here.
 *
 * Two shapes have to be handled. Rows written before the bucket was locked
 * store a full public URL; rows written since store a storage path. Rather
 * than backfill -- `before_photo_url` is frozen by the immutability trigger
 * from #43, so rewriting it needs the service role -- both are accepted and
 * normalised here.
 */

/**
 * Values that are already displayable and must never be sent to the signer.
 *
 * `blob:` comes from URL.createObjectURL on photos still queued offline --
 * FieldWorkerProjectDetail shows those before they have ever reached storage,
 * and revokes them on unmount. `data:` is an inline image. Signing either
 * would fail, and worse, would replace a working preview with nothing.
 */
function isAlreadyDisplayable(value: string): boolean {
  return value.startsWith('blob:') || value.startsWith('data:');
}

/** In-memory cache so one render pass doesn't sign the same object repeatedly. */
const signedCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * Incremented every time the cache is cleared. A signing request that was
 * already in flight when sign-out cleared the cache captured the previous
 * generation, so its result must not be written into the new session's
 * cache.
 */
let cacheGeneration = 0;

/** Re-sign a minute early rather than hand out a URL about to expire. */
const EXPIRY_SAFETY_MARGIN_MS = 60_000;

/**
 * Normalise a stored value to a storage key.
 *
 * Accepts a bare path (`<uid>/<hash>_before.jpg`) or a legacy public URL
 * (`https://<ref>.supabase.co/storage/v1/object/public/photos/<uid>/...`).
 */
export function toStoragePath(urlOrPath: string): string {
  if (!urlOrPath.startsWith('http')) return urlOrPath.replace(/^\/+/, '');

  // Everything after `/<bucket>/` is the key. Covers both the `/public/` and
  // `/sign/` URL shapes.
  const marker = `/${PHOTO_STORAGE_BUCKET}/`;
  const idx = urlOrPath.indexOf(marker);
  if (idx === -1) return urlOrPath;

  return urlOrPath.slice(idx + marker.length).split('?')[0];
}

function cached(path: string): string | null {
  const hit = signedCache.get(path);
  if (!hit) return null;
  if (Date.now() + EXPIRY_SAFETY_MARGIN_MS >= hit.expiresAt) {
    signedCache.delete(path);
    return null;
  }
  return hit.url;
}

function remember(path: string, url: string) {
  signedCache.set(path, {
    url,
    expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
  });
}

/**
 * Drop every cached signed URL.
 *
 * Signed URLs are bearer URLs for a private bucket, minted under the
 * previous worker's session. On a shared device the next worker must not be
 * handed the previous worker's URLs from memory, so AuthProvider clears this
 * on sign-out.
 */
export function clearSignedUrlCache() {
  signedCache.clear();
  cacheGeneration++;
}

/**
 * Sign several objects in one request.
 *
 * Reports embed dozens of photographs; signing them one at a time would mean
 * dozens of round trips. Returns a map keyed by the ORIGINAL value passed in,
 * so callers can look up by whatever they hold without normalising first.
 */
export async function resolvePhotoUrls(
  urlsOrPaths: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const generation = cacheGeneration;
  const resolved = new Map<string, string>();

  const wanted = Array.from(
    new Set(urlsOrPaths.filter((v): v is string => Boolean(v))),
  );
  if (wanted.length === 0) return resolved;

  const needsSigning: string[] = [];
  const pathToOriginals = new Map<string, string[]>();

  for (const original of wanted) {
    if (isAlreadyDisplayable(original)) {
      resolved.set(original, original);
      continue;
    }
    const path = toStoragePath(original);
    const hit = cached(path);
    if (hit) {
      resolved.set(original, hit);
      continue;
    }
    if (!pathToOriginals.has(path)) {
      pathToOriginals.set(path, []);
      needsSigning.push(path);
    }
    pathToOriginals.get(path)!.push(original);
  }

  if (needsSigning.length === 0) return resolved;

  // Bounded. createSignedUrls sets no deadline of its own, and callers await this
  // before publishing any rows -- so a single request that never answers would
  // hold back records that had already been read successfully. Returning what is
  // resolved so far degrades to a missing thumbnail rather than a blank screen.
  const signed = await withTimeoutOr(
    supabase.storage.from(PHOTO_STORAGE_BUCKET).createSignedUrls(needsSigning, SIGNED_URL_TTL_SECONDS),
    null,
    DEFAULT_TIMEOUT_MS,
    'photo signing',
  );

  if (signed.failed) {
    logger.warn('photos.sign_urls_unavailable', { error: signed.error });
    return resolved;
  }

  const { data, error } = signed.value ?? { data: null, error: null };

  if (error) {
    logger.error('photos.sign_urls_failed', { error });
    return resolved;
  }

  for (const entry of data ?? []) {
    // createSignedUrls reports per-object failures inline rather than throwing,
    // so a missing object degrades to no URL instead of losing the whole batch.
    if (entry.error || !entry.signedUrl || !entry.path) continue;
    // A clear during the await above means this URL was minted under the
    // previous session. Hand it to the in-flight caller, but do not cache it
    // for the next worker.
    if (generation === cacheGeneration) {
      remember(entry.path, entry.signedUrl);
    }
    for (const original of pathToOriginals.get(entry.path) ?? []) {
      resolved.set(original, entry.signedUrl);
    }
  }

  return resolved;
}

/** Single-object convenience wrapper. Prefer resolvePhotoUrls for lists. */
export async function resolvePhotoUrl(
  urlOrPath: string | null | undefined,
): Promise<string | null> {
  if (!urlOrPath) return null;
  const map = await resolvePhotoUrls([urlOrPath]);
  return map.get(urlOrPath) ?? null;
}

/** Minimum shape needed to resolve a row's photographs. */
export interface HasPhotoUrls {
  before_photo_url?: string | null;
  after_photo_url?: string | null;
}

/**
 * Resolve both photographs on every row, in a single signing request.
 *
 * This is the intended entry point for query sites: fetch rows, pass them
 * through here, and everything downstream -- `<img src>`, report builders,
 * base64 embedding -- keeps working unchanged against a private bucket.
 *
 * Rows are copied rather than mutated, and anything that cannot be signed is
 * left exactly as it was rather than blanked.
 */
export async function withResolvedPhotos<T extends HasPhotoUrls>(
  rows: T[],
): Promise<T[]> {
  if (rows.length === 0) return rows;

  const signed = await resolvePhotoUrls(
    rows.flatMap((r) => [r.before_photo_url, r.after_photo_url]),
  );
  if (signed.size === 0) return rows;

  return rows.map((row) => ({
    ...row,
    before_photo_url: row.before_photo_url
      ? signed.get(row.before_photo_url) ?? row.before_photo_url
      : row.before_photo_url,
    after_photo_url: row.after_photo_url
      ? signed.get(row.after_photo_url) ?? row.after_photo_url
      : row.after_photo_url,
  }));
}
