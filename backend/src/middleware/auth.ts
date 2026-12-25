import type { NextFunction, Request, Response } from 'express';

import { query } from '../db/pool';
import asyncHandler from '../utils/asyncHandler';
import { verifyToken } from '../utils/crypto';

export interface AuthedRequest extends Request {
  user?: {
    id: string;
    role: string;
    email: string | null;
  };
}

export const authMiddleware = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers?.authorization;
    const token = header && header.split(' ')[1];
    if (!token) {
      res.status(401).json({ error: 'Access token required' });
      return;
    }
    try {
      const payload = verifyToken(token);
      // Blocked accounts lose API access immediately, even with a valid token.
      const { rows } = await query<{ is_blocked: boolean }>(
        'SELECT is_blocked FROM profiles WHERE id = $1',
        [payload.sub]
      );
      if (rows.length === 0) {
        res.status(401).json({ error: 'Account not found' });
        return;
      }
      if (rows[0].is_blocked) {
        res.status(403).json({ error: 'This account has been blocked' });
        return;
      }
      (req as AuthedRequest).user = {
        id: payload.sub,
        role: payload.role,
        email: payload.email ?? null,
      };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  }
);

/**
 * Admin rights are read from the database, not from the token's role claim.
 * A demoted admin therefore loses access immediately instead of keeping it
 * until their 30-day JWT expires.
 */
export const adminMiddleware = asyncHandler(
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as AuthedRequest).user!.id;
    const { rows } = await query<{ role: string }>(
      'SELECT role FROM profiles WHERE id = $1',
      [userId]
    );
    if (rows.length === 0 || rows[0].role !== 'admin') {
      res.status(403).json({ error: 'Admin access required' });
      return;
    }
    next();
  }
);
