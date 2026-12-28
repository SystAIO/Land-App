import { Router } from 'express';

import { generalLimiter } from '../middleware/rateLimit';
import asyncHandler from '../utils/asyncHandler';

const router = Router();

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const HEADERS = {
  'User-Agent': 'SystIO-Land/1.0 (contact@systio.land)',
  Referer: 'https://jharbhumi.in/',
  'Accept-Language': 'en',
};

/** Small in-memory cache to respect Nominatim's 1 req/sec usage policy. */
const cache = new Map<string, { at: number; data: unknown }>();
const CACHE_TTL = 60 * 60 * 1000;

function cached<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit || Date.now() - hit.at > CACHE_TTL) return null;
  return hit.data as T;
}

function remember(key: string, data: unknown): void {
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: Date.now(), data });
}

async function fetchNominatim(url: string, key: string): Promise<unknown> {
  const hit = cached(key);
  if (hit !== null) return hit;
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Nominatim HTTP ${response.status}`);
  const data: unknown = await response.json();
  remember(key, data);
  return data;
}

// GET /geocode/search?q=... — proxy OpenStreetMap place search
router.get(
  '/search',
  generalLimiter,
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2 || q.length > 120) {
      return res.status(400).json({ error: 'Enter a locality or landmark to search.' });
    }
    try {
      const url = `${NOMINATIM_BASE}/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=5&q=${encodeURIComponent(
        q
      )}`;
      const data = await fetchNominatim(url, `s:${q.toLowerCase()}`);
      return res.json(data);
    } catch (err) {
      console.error('Geocode search failed:', err instanceof Error ? err.message : 'unknown');
      return res.status(502).json({ error: 'Place search is unavailable right now.' });
    }
  })
);

// GET /geocode/reverse?lat=&lon= — proxy OpenStreetMap reverse geocoding
router.get(
  '/reverse',
  generalLimiter,
  asyncHandler(async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Invalid coordinates.' });
    }
    try {
      const url = `${NOMINATIM_BASE}/reverse?format=jsonv2&addressdetails=1&zoom=18&countrycodes=in&accept-language=en&lat=${lat.toFixed(
        6
      )}&lon=${lon.toFixed(6)}`;
      const data = await fetchNominatim(url, `r:${lat.toFixed(4)},${lon.toFixed(4)}`);
      return res.json(data);
    } catch (err) {
      console.error('Reverse geocode failed:', err instanceof Error ? err.message : 'unknown');
      return res.status(502).json({ error: 'Reverse geocoding is unavailable right now.' });
    }
  })
);

export default router;
