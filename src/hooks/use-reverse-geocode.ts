import { useEffect, useState } from 'react';
import { NOMINATIM_BASE_URL } from '@/lib/constants';

const cache = new Map<string, string>();

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (cache.has(key)) return cache.get(key)!;
  try {
    const res = await fetch(
      `${NOMINATIM_BASE_URL}/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1&zoom=18`,
      { headers: { 'User-Agent': 'FieldProof/1.0' } }
    );
    const data = await res.json();
    const a = data.address || {};
    const parts = [
      a.road || a.pedestrian || a.footway,
      a.house_number,
      a.neighbourhood || a.suburb,
      a.city || a.town || a.village || a.county,
    ].filter(Boolean);
    const result = parts.length > 0 ? parts.join(', ') : data.display_name || '—';
    cache.set(key, result);
    return result;
  } catch {
    return '—';
  }
}

/**
 * Batch reverse-geocode an array of {lat, lng} pairs.
 * Returns an array of address strings in the same order.
 */
export function useReverseGeocode(
  coords: Array<{ lat: number | null; lng: number | null }>
) {
  const [addresses, setAddresses] = useState<string[]>(() =>
    coords.map(() => '')
  );

  const coordKey = coords
    .map((c) => (c.lat !== null && c.lng !== null ? `${c.lat},${c.lng}` : ''))
    .join('|');

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const results = await Promise.all(
        coords.map(async (c) => {
          if (c.lat !== null && c.lng !== null) {
            return reverseGeocode(c.lat, c.lng);
          }
          return '';
        })
      );
      if (!cancelled) setAddresses(results);
    }

    if (coords.length > 0) run();
    return () => { cancelled = true; };
  }, [coordKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return addresses;
}

/** Export for non-hook contexts (like PDF generation) */
export { reverseGeocode };


