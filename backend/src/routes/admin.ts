import { Router } from 'express';

import {
  isValidUuid,
  ALL_ROLES,
  cityDisplayName,
  cityNameKey,
} from '../config/constants';
import { query, withTransaction } from '../db/pool';
import type { AuthedRequest } from '../middleware/auth';
import { authMiddleware, adminMiddleware } from '../middleware/auth';
import { publicProfile, publicProperty, mapPayment, LISTING_SQL } from '../utils/mappers';
import type { ProfileRow, PropertyRow, PaymentRow } from '../utils/mappers';
import asyncHandler from '../utils/asyncHandler';

const router = Router();

// Everything here requires an admin token
router.use(authMiddleware, adminMiddleware);

// GET /admin/data — everything the admin dashboard needs in one round trip
router.get(
  '/data',
  asyncHandler(async (_req, res) => {
    const [profiles, properties, payments] = await Promise.all([
      query<ProfileRow>(
        'SELECT id, phone, email, name, role, avatar_url, free_listing_used, onboarding_completed, phone_verified, is_blocked, blocked_reason, created_at FROM profiles ORDER BY created_at DESC'
      ),
      query<PropertyRow>(`${LISTING_SQL} ORDER BY p.created_at DESC`),
      query<PaymentRow>(
        `SELECT p.*, pr.title AS property_title, o.name AS user_name
         FROM payments p
         LEFT JOIN properties pr ON pr.id = p.property_id
         LEFT JOIN profiles o ON o.id = p.user_id
         ORDER BY p.created_at DESC`
      ),
    ]);
    return res.json({
      profiles: profiles.rows.map(publicProfile),
      properties: properties.rows.map(publicProperty),
      payments: payments.rows.map(mapPayment),
    });
  })
);

// POST /admin/properties/:id/status { status, note? }
router.post(
  '/properties/:id/status',
  asyncHandler(async (req: AuthedRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid property id' });
    }
    const { status, note } = (req.body ?? {}) as { status?: string; note?: unknown };
    if (!['pending', 'approved', 'declined'].includes(status ?? '')) {
      return res.status(400).json({ error: 'Invalid listing status.' });
    }
    if (status === 'declined' && (!note || String(note).trim().length < 5)) {
      return res
        .status(400)
        .json({ error: 'A short reason is required when declining.' });
    }
    const { rows: current } = await query<{ status: string }>(
      'SELECT status FROM properties WHERE id = $1',
      [req.params.id]
    );
    if (current.length === 0) return res.status(404).json({ error: 'Property not found.' });
    // Double-click safe: applying the same status twice is a no-op.
    if (current[0].status === status) {
      return res.json({ message: `Listing is already ${status}.` });
    }
    // Admins must not publish an unfinished seller draft.
    if (current[0].status === 'draft') {
      return res
        .status(409)
        .json({ error: 'The seller has not submitted this draft for review yet.' });
    }
    const { rowCount } = await query(
      `UPDATE properties
         SET status = $1,
             admin_note = CASE WHEN $1 = 'declined' THEN trim($2) ELSE NULL END,
             updated_at = NOW()
       WHERE id = $3`,
      [status, status === 'declined' ? String(note).trim() : null, req.params.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Property not found.' });

    // Only an approved listing introduces a city to the shared selector.
    // Casing, extra spaces and common aliases collapse to the same name_key.
    if (status === 'approved') {
      const { rows: places } = await query<{
        city: string;
        state: string;
        latitude: string | number;
        longitude: string | number;
      }>(
        'SELECT city, state, latitude, longitude FROM properties WHERE id = $1',
        [req.params.id]
      );
      const place = places[0];
      if (place) {
        const nameKey = cityNameKey(place.city);
        if (nameKey) {
          await query(
            `INSERT INTO cities (name, name_key, state, latitude, longitude, source)
             VALUES ($1, $2, $3, $4, $5, 'listing')
             ON CONFLICT (name_key) DO NOTHING`,
            [
              cityDisplayName(place.city),
              nameKey,
              place.state ?? '',
              Number(place.latitude),
              Number(place.longitude),
            ]
          );
        }
      }
    }
    return res.json({ message: `Listing marked ${status}.` });
  })
);

// POST /admin/properties/:id/featured { featured: boolean }
router.post(
  '/properties/:id/featured',
  asyncHandler(async (req: AuthedRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid property id' });
    }
    const { featured } = (req.body ?? {}) as { featured?: unknown };
    if (typeof featured !== 'boolean') {
      return res.status(400).json({ error: 'featured must be a boolean' });
    }
    const { rowCount } = await query(
      'UPDATE properties SET is_featured = $1, updated_at = NOW() WHERE id = $2',
      [featured, req.params.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Property not found.' });
    return res.json({
      message: featured ? 'Listing featured.' : 'Listing unfeatured.',
    });
  })
);

// DELETE /admin/properties/:id
router.delete(
  '/properties/:id',
  asyncHandler(async (_req, res) => {
    if (!isValidUuid(_req.params.id)) {
      return res.status(400).json({ error: 'Invalid property id' });
    }
    const { rowCount } = await query('DELETE FROM properties WHERE id = $1', [
      _req.params.id,
    ]);
    if (rowCount === 0) return res.status(404).json({ error: 'Property not found.' });
    return res.json({ ok: true });
  })
);

// PUT /admin/users/:id/role { role }
router.put(
  '/users/:id/role',
  asyncHandler(async (req: AuthedRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (req.params.id === req.user!.id) {
      return res.status(400).json({ error: 'You cannot change your own role.' });
    }
    const { role } = (req.body ?? {}) as { role?: string };
    if (!(ALL_ROLES as readonly string[]).includes(role ?? '')) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const { rows: targetRows } = await query<{ role: string }>(
      'SELECT role FROM profiles WHERE id = $1',
      [req.params.id]
    );
    if (targetRows.length === 0) return res.status(404).json({ error: 'User not found.' });
    if (targetRows[0].role === 'admin' && role !== 'admin') {
      const { rows: admins } = await query<{ count: string }>(
        "SELECT count(*)::text AS count FROM profiles WHERE role = 'admin'"
      );
      if (Number(admins[0]?.count ?? 0) <= 1) {
        return res.status(400).json({ error: 'The last admin cannot be demoted.' });
      }
    }
    const { rowCount } = await query(
      'UPDATE profiles SET role = $1, updated_at = NOW() WHERE id = $2',
      [role, req.params.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'User not found.' });
    return res.json({ message: `Role updated to ${role}.` });
  })
);

// POST /admin/users/:id/block { blocked: boolean, reason? }
router.post(
  '/users/:id/block',
  asyncHandler(async (req: AuthedRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (req.params.id === req.user!.id) {
      return res.status(400).json({ error: 'You cannot block your own account.' });
    }
    const { blocked, reason } = (req.body ?? {}) as { blocked?: unknown; reason?: unknown };
    if (typeof blocked !== 'boolean') {
      return res.status(400).json({ error: 'blocked must be a boolean' });
    }
    const { rows: targetRows } = await query<{ role: string }>(
      'SELECT role FROM profiles WHERE id = $1',
      [req.params.id]
    );
    if (targetRows.length === 0) return res.status(404).json({ error: 'User not found.' });
    if (blocked && targetRows[0].role === 'admin') {
      const { rows: admins } = await query<{ count: string }>(
        "SELECT count(*)::text AS count FROM profiles WHERE role = 'admin' AND is_blocked = false"
      );
      if (Number(admins[0]?.count ?? 0) <= 1) {
        return res.status(400).json({ error: 'The last active admin cannot be blocked.' });
      }
    }
    const { rowCount } = await query(
      `UPDATE profiles
         SET is_blocked = $1,
             blocked_reason = CASE WHEN $1 THEN left(trim($2), 300) ELSE NULL END,
             updated_at = NOW()
       WHERE id = $3`,
      [blocked, typeof reason === 'string' ? reason : null, req.params.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'User not found.' });
    return res.json({ message: blocked ? 'User blocked.' : 'User unblocked.' });
  })
);

// DELETE /admin/users/:id — remove the account, its listings and its own payments.
router.delete(
  '/users/:id',
  asyncHandler(async (req: AuthedRequest, res) => {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (req.params.id === req.user!.id) {
      return res.status(400).json({ error: 'You cannot remove your own account.' });
    }
    const { rows: targetRows } = await query<{ role: string }>(
      'SELECT role FROM profiles WHERE id = $1',
      [req.params.id]
    );
    if (targetRows.length === 0) return res.status(404).json({ error: 'User not found.' });
    if (targetRows[0].role === 'admin') {
      const { rows: admins } = await query<{ count: string }>(
        "SELECT count(*)::text AS count FROM profiles WHERE role = 'admin' AND is_blocked = false"
      );
      if (Number(admins[0]?.count ?? 0) <= 1) {
        return res.status(400).json({ error: 'The last active admin cannot be removed.' });
      }
    }
    await withTransaction(async (client) => {
      // Payments have ON DELETE RESTRICT on user_id; clear this user's receipts
      // first. Other users' receipts keep their row (property link becomes NULL).
      await client.query('DELETE FROM payments WHERE user_id = $1', [req.params.id]);
      await client.query('DELETE FROM profiles WHERE id = $1', [req.params.id]);
    });
    return res.json({ ok: true });
  })
);

export default router;
