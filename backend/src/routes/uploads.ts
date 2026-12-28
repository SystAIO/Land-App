import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';

import config from '../config';
import { authMiddleware, type AuthedRequest } from '../middleware/auth';
import { generalLimiter } from '../middleware/rateLimit';
import asyncHandler from '../utils/asyncHandler';

/** Uploads live outside dist/ so a rebuild or git pull never removes them. */
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_BYTES = 12 * 1024 * 1024;
/** All common image formats are identified by magic bytes, not the claimed MIME label. */
const ALLOWED = [
  { ext: 'jpg', mime: 'image/jpeg', matches: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', mime: 'image/png', matches: (b: Buffer) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) },
  { ext: 'webp', mime: 'image/webp', matches: (b: Buffer) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
  { ext: 'gif', mime: 'image/gif', matches: (b: Buffer) => /^GIF8[79]a/.test(b.toString('ascii', 0, 6)) },
  { ext: 'bmp', mime: 'image/bmp', matches: (b: Buffer) => b.toString('ascii', 0, 2) === 'BM' },
  {
    ext: 'tiff',
    mime: 'image/tiff',
    matches: (b: Buffer) =>
      b.subarray(0, 4).equals(Buffer.from([0x49, 0x49, 0x2a, 0x00])) ||
      b.subarray(0, 4).equals(Buffer.from([0x4d, 0x4d, 0x00, 0x2a])),
  },
  {
    ext: 'heic',
    mime: 'image/heic',
    matches: (b: Buffer) =>
      b.toString('ascii', 4, 8) === 'ftyp' &&
      ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(b.toString('ascii', 8, 12)),
  },
  {
    ext: 'avif',
    mime: 'image/avif',
    matches: (b: Buffer) =>
      b.toString('ascii', 4, 8) === 'ftyp' &&
      ['avif', 'avis'].includes(b.toString('ascii', 8, 12)),
  },
];

function publicBase(req: Request): string {
  const configured = config.publicApiBaseUrl;
  if (configured) return configured.replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

/** POST /uploads/image — authenticated base64 image upload stored on this server. */
export const uploadImage = asyncHandler(async (req: AuthedRequest, res: Response) => {
  const { data, mimeType } = (req.body ?? {}) as { data?: unknown; mimeType?: unknown };
  if (typeof data !== 'string' || data.length === 0) {
    return res.status(400).json({ error: 'Image data is required.' });
  }

  const cleaned = data.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(cleaned)) {
    return res.status(400).json({ error: 'Invalid base64 image data.' });
  }

  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    return res.status(400).json({ error: 'Image must be smaller than 12 MB.' });
  }

  const claimed = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
  if (claimed && !claimed.startsWith('image/')) {
    return res.status(400).json({ error: 'Only image files are supported.' });
  }
  const type = ALLOWED.find((item) => item.matches(buffer));
  if (!type) {
    return res.status(400).json({ error: 'Unsupported image format.' });
  }

  const filename = `${String(req.user!.id).slice(0, 8)}-${Date.now()}-${crypto
    .randomBytes(6)
    .toString('hex')}.${type.ext}`;
  await fs.promises.writeFile(path.join(UPLOAD_DIR, filename), buffer, { mode: 0o644 });

  return res.status(201).json({ url: `${publicBase(req)}/uploads/${filename}` });
});

const router = express.Router();

router.get('/health', (_req, res) => res.json({ ok: true, dir: UPLOAD_DIR }));
// Mounted before the global 2mb JSON parser: photos need a larger body.
// base64 adds ~33% overhead, so allow up to ~16mb of encoded data for a 12mb photo.
router.post('/image', express.json({ limit: '18mb' }), generalLimiter, authMiddleware, uploadImage);

// Returned URLs are fetched directly by the app, potentially from another origin.
const serveUploads = express.static(UPLOAD_DIR, {
  fallthrough: true,
  setHeaders: (res) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=86400');
  },
});
router.use(serveUploads);

export default router;
