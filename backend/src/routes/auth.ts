import crypto from 'crypto';
import { Router } from 'express';

import type { AuthedRequest } from '../middleware/auth';
import { EMAIL_RE, SELF_ROLES } from '../config/constants';
import { safeEqual, signToken } from '../utils/crypto';
import { authMiddleware } from '../middleware/auth';
import { authLimiter, otpLimiter } from '../middleware/rateLimit';
import { query, withTransaction } from '../db/pool';
import config from '../config';
import { publicProfile } from '../utils/mappers';
import type { ProfileRow } from '../utils/mappers';
import { sendEmail } from '../utils/email';
import {
  passwordResetOtpTemplate,
  verificationOtpTemplate,
} from '../utils/emailTemplates';
import asyncHandler from '../utils/asyncHandler';

const SELECT_PROFILE =
  'id, phone, email, name, role, avatar_url, free_listing_used, onboarding_completed, phone_verified, email_verified, is_blocked, blocked_reason, created_at';

type OtpPurpose = 'email_verification' | 'password_reset';

const router = Router();

function normalizeEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}

function isValidPassword(input: unknown): input is string {
  return typeof input === 'string' && input.length >= 8 && input.length <= 128;
}

function generateOtp(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

/** OTPs are stored as keyed hashes, never in plaintext. */
function hashOtp(email: string, purpose: OtpPurpose, otp: string): string {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${email}|${purpose}|${otp}`)
    .digest('hex');
}

async function hashPassword(password: string): Promise<string> {
  const { rows } = await query<{ hash: string }>(
    'SELECT crypt($1, gen_salt(\'bf\')) AS hash',
    [password]
  );
  return rows[0].hash;
}

async function passwordMatches(password: string, hash: string | null): Promise<boolean> {
  if (!hash) return false;
  const { rows } = await query<{ ok: boolean }>(
    'SELECT (crypt($1, $2) = $2) AS ok',
    [password, hash]
  );
  return rows[0]?.ok === true;
}

function tokenFor(profile: ProfileRow): string {
  return signToken({ sub: profile.id, role: profile.role, email: profile.email });
}

async function issueOtp(
  email: string,
  purpose: OtpPurpose,
  name: string | null
): Promise<void> {
  const { rows: recent } = await query<{ created_at: string }>(
    `SELECT created_at FROM public.email_otps
      WHERE lower(email) = $1 AND purpose = $2
      ORDER BY created_at DESC LIMIT 1`,
    [email, purpose]
  );
  if (recent[0] && Date.now() - new Date(recent[0].created_at).getTime() < 60_000) {
    throw Object.assign(new Error('RATE_LIMITED'), { status: 429 });
  }

  const otp = generateOtp();
  const otpHash = hashOtp(email, purpose, otp);

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE public.email_otps SET consumed_at = NOW()
        WHERE lower(email) = $1 AND purpose = $2 AND consumed_at IS NULL`,
      [email, purpose]
    );
    await client.query(
      `INSERT INTO public.email_otps (email, purpose, otp_hash, expires_at)
       VALUES ($1, $2, $3, NOW() + ($4 || ' minutes')::interval)`,
      [email, purpose, otpHash, String(config.emailOtpTtlMinutes)]
    );
  });

  const template =
    purpose === 'email_verification'
      ? verificationOtpTemplate({ name, otp, expiryMinutes: config.emailOtpTtlMinutes })
      : passwordResetOtpTemplate({ name, otp, expiryMinutes: config.emailOtpTtlMinutes });

  try {
    await sendEmail({ to: email, toName: name ?? undefined, ...template });
  } catch (err) {
    console.error('Email delivery failed:', err instanceof Error ? err.message : 'unknown error');
    await query(
      `DELETE FROM public.email_otps
        WHERE lower(email) = $1 AND purpose = $2 AND consumed_at IS NULL`,
      [email, purpose]
    );
    throw Object.assign(new Error('EMAIL_SEND_FAILED'), { status: 502 });
  }
}

/** Atomically verifies and consumes the newest unconsumed OTP for the given purpose. */
async function consumeOtp(
  email: string,
  purpose: OtpPurpose,
  otp: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      id: string;
      otp_hash: string;
      attempts: number;
    }>(
      `SELECT id, otp_hash, attempts FROM public.email_otps
        WHERE lower(email) = $1 AND purpose = $2
          AND consumed_at IS NULL AND expires_at > NOW()
        ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [email, purpose]
    );
    const record = rows[0];
    if (!record) {
      return { ok: false as const, error: 'Invalid or expired code. Request a new one.' };
    }
    if (record.attempts >= config.emailOtpMaxAttempts) {
      await client.query('UPDATE public.email_otps SET consumed_at = NOW() WHERE id = $1', [
        record.id,
      ]);
      return { ok: false as const, error: 'Too many incorrect attempts. Request a new code.' };
    }
    if (!safeEqual(record.otp_hash, hashOtp(email, purpose, otp))) {
      await client.query(
        'UPDATE public.email_otps SET attempts = attempts + 1 WHERE id = $1',
        [record.id]
      );
      return { ok: false as const, error: 'Incorrect verification code. Please try again.' };
    }
    await client.query('UPDATE public.email_otps SET consumed_at = NOW() WHERE id = $1', [
      record.id,
    ]);
    return { ok: true as const };
  });
}

// POST /auth/signup — create an unverified account and email a 6-digit code
router.post(
  '/signup',
  authLimiter,
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!email) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (!isValidPassword(password)) {
      return res
        .status(400)
        .json({ error: 'Password must be between 8 and 128 characters.' });
    }

    const { rows: existing } = await query<{
      id: string;
      email_verified: boolean;
      name: string | null;
    }>('SELECT id, email_verified, name FROM public.profiles WHERE lower(email) = $1', [email]);
    if (existing.length > 0) {
      // An unfinished sign-up can resume by receiving a fresh code instead of
      // dead-ending on "account already exists".
      if (!existing[0].email_verified) {
        try {
          await issueOtp(email, 'email_verification', existing[0].name);
          return res.status(202).json({
            message: 'We sent a new 6-digit verification code to your email.',
            email,
            requiresVerification: true,
          });
        } catch (err) {
          const status = (err as { status?: number }).status ?? 500;
          if (status === 429) {
            return res.status(429).json({ error: 'Please wait a minute before requesting another code.' });
          }
          return res.status(502).json({ error: 'Could not send the verification email. Please try again.' });
        }
      }
      return res
        .status(409)
        .json({ error: 'An account with this email already exists. Try signing in.' });
    }

    const passwordHash = await hashPassword(password);
    try {
      await query(
        `INSERT INTO public.profiles (email, name, role, password_hash, email_verified, onboarding_completed)
         VALUES ($1, '', 'owner', $2, false, false)`,
        [email, passwordHash]
      );
    } catch {
      return res
        .status(409)
        .json({ error: 'An account with this email already exists. Try signing in.' });
    }

    try {
      await issueOtp(email, 'email_verification', null);
    } catch (err) {
      const status = (err as { status?: number }).status ?? 500;
      if (status === 429) {
        return res.status(429).json({ error: 'Please wait a minute before requesting another code.' });
      }
      await query('DELETE FROM public.profiles WHERE lower(email) = $1 AND email_verified = false', [
        email,
      ]);
      return res.status(502).json({ error: 'Could not send the verification email. Please try again.' });
    }

    return res.status(201).json({
      message: 'We sent a 6-digit verification code to your email.',
      email,
      requiresVerification: true,
    });
  })
);

// POST /auth/resend-email-otp — resend the sign-up verification code
router.post(
  '/resend-email-otp',
  otpLimiter,
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!email) return res.status(400).json({ error: 'Enter a valid email address.' });

    const { rows } = await query<{ name: string | null; email_verified: boolean }>(
      'SELECT name, email_verified FROM public.profiles WHERE lower(email) = $1',
      [email]
    );
    if (rows.length === 0) {
      return res.status(400).json({ error: 'No account found for this email.' });
    }
    if (rows[0].email_verified) {
      return res.status(400).json({ error: 'This email is already verified.' });
    }

    try {
      await issueOtp(email, 'email_verification', rows[0].name);
    } catch (err) {
      const status = (err as { status?: number }).status ?? 500;
      if (status === 429) {
        return res.status(429).json({ error: 'Please wait a minute before requesting another code.' });
      }
      return res.status(502).json({ error: 'Could not send the verification email. Please try again.' });
    }
    return res.json({ message: 'A new verification code has been sent.' });
  })
);

// POST /auth/verify-email — verify the email OTP and establish a session
router.post(
  '/verify-email',
  otpLimiter,
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    if (!email) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!/^\d{6}$/.test(otp)) return res.status(400).json({ error: 'Enter the 6-digit code.' });

    const result = await consumeOtp(email, 'email_verification', otp);
    if (!result.ok) return res.status(400).json({ error: result.error });

    const { rows } = await query<{ is_blocked: boolean }>(
      'SELECT is_blocked FROM public.profiles WHERE lower(email) = $1',
      [email]
    );
    if (rows[0]?.is_blocked) {
      return res.status(403).json({ error: 'This account has been blocked' });
    }

    const { rows: updated } = await query<ProfileRow>(
      `UPDATE public.profiles
          SET email_verified = true, updated_at = NOW()
        WHERE lower(email) = $1
        RETURNING ${SELECT_PROFILE}`,
      [email]
    );
    if (updated.length === 0) return res.status(404).json({ error: 'Account not found.' });

    const profile = updated[0];
    return res.json({
      token: tokenFor(profile),
      profile: publicProfile(profile),
      message: 'Email verified.',
    });
  })
);

// POST /auth/login — email + password sign-in
router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;
    if (!email || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const { rows } = await query<ProfileRow & { password_hash: string | null }>(
      `SELECT ${SELECT_PROFILE}, password_hash FROM public.profiles WHERE lower(email) = $1`,
      [email]
    );
    const profile = rows[0];
    if (!profile) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (profile.is_blocked) {
      return res.status(403).json({ error: 'This account has been blocked' });
    }
    if (!profile.email_verified) {
      return res
        .status(403)
        .json({ error: 'Please verify your email before signing in.' });
    }
    if (!(await passwordMatches(password, profile.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    return res.json({ token: tokenFor(profile), profile: publicProfile(profile) });
  })
);

// POST /auth/forgot-password — email a password-reset OTP (generic response)
router.post(
  '/forgot-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const generic = {
      message: 'If an account exists for this email, we sent a 6-digit reset code.',
    };
    if (!email) return res.status(400).json({ error: 'Enter a valid email address.' });

    const { rows } = await query<{ name: string | null; is_blocked: boolean }>(
      'SELECT name, is_blocked FROM public.profiles WHERE lower(email) = $1',
      [email]
    );
    if (rows.length > 0 && !rows[0].is_blocked) {
      try {
        await issueOtp(email, 'password_reset', rows[0].name);
      } catch (err) {
        console.error(
          'Password reset email failed:',
          err instanceof Error ? err.message : 'unknown error'
        );
        return res.status(502).json({ error: 'Could not send the reset email. Please try again.' });
      }
    }
    return res.json(generic);
  })
);

// POST /auth/reset-password — verify the reset OTP and set a new password
router.post(
  '/reset-password',
  otpLimiter,
  asyncHandler(async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    const newPassword = req.body?.newPassword;
    if (!email) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (!/^\d{6}$/.test(otp)) return res.status(400).json({ error: 'Enter the 6-digit code.' });
    if (!isValidPassword(newPassword)) {
      return res
        .status(400)
        .json({ error: 'New password must be between 8 and 128 characters.' });
    }

    const result = await consumeOtp(email, 'password_reset', otp);
    if (!result.ok) return res.status(400).json({ error: result.error });

    const passwordHash = await hashPassword(newPassword);
    const { rows } = await query<{ id: string }>(
      'UPDATE public.profiles SET password_hash = $1, updated_at = NOW() WHERE lower(email) = $2 RETURNING id',
      [passwordHash, email]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Account not found.' });

    return res.json({ message: 'Password updated. You can now sign in.' });
  })
);

// POST /auth/admin-login — seeded admin, bcrypt check in SQL
router.post(
  '/admin-login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }
    const emailNorm = String(email).trim().toLowerCase();
    const { rows } = await query<ProfileRow>(
      `SELECT ${SELECT_PROFILE} FROM profiles
       WHERE lower(email) = $1 AND password_hash = crypt($2, password_hash)
       LIMIT 1`,
      [emailNorm, String(password)]
    );
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid admin credentials' });
    }
    const profile = rows[0];
    if (profile.is_blocked) {
      return res.status(403).json({ error: 'This account has been blocked' });
    }
    // The role comes from the database row, never from the requested email.
    if (profile.role !== 'admin') {
      return res.status(403).json({ error: 'This account is not an admin account' });
    }
    return res.json({ token: tokenFor(profile), profile: publicProfile(profile) });
  })
);

const getProfile = asyncHandler(async (req: AuthedRequest, res) => {
  const { rows } = await query<ProfileRow>(
    `SELECT ${SELECT_PROFILE} FROM profiles WHERE id = $1`,
    [req.user!.id]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Profile not found.' });
  return res.json({ profile: publicProfile(rows[0]) });
});

// GET /auth/profile — current user
router.get('/profile', authMiddleware, getProfile);

// The mobile app calls GET /profile, so expose the same handler at the root too.
export const profileCompatRouter = Router();
profileCompatRouter.get('/profile', authMiddleware, getProfile);

// POST /auth/save-profile — finish onboarding (name + account type)
router.post(
  '/save-profile',
  authMiddleware,
  asyncHandler(async (req: AuthedRequest, res) => {
    const { name, role } = req.body ?? {};
    if (!name || String(name).trim().length < 2 || String(name).trim().length > 100) {
      return res
        .status(400)
        .json({ error: 'Name must be between 2 and 100 characters' });
    }
    if (!(SELF_ROLES as readonly string[]).includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    const { rows } = await query<ProfileRow>(
      `UPDATE profiles
          SET name = $1, role = $2, onboarding_completed = true, updated_at = NOW()
        WHERE id = $3
        RETURNING ${SELECT_PROFILE}`,
      [String(name).trim(), role, req.user!.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Profile not found.' });
    return res.json({
      token: tokenFor(rows[0]),
      profile: publicProfile(rows[0]),
      message: 'Profile saved.',
    });
  })
);

// POST /auth/update-profile — patch name/role/avatar (never self-promote to admin)
router.post(
  '/update-profile',
  authMiddleware,
  asyncHandler(async (req: AuthedRequest, res) => {
    const { name, role, avatar_url } = req.body ?? {};
    const sets: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (name !== undefined) {
      if (
        typeof name !== 'string' ||
        name.trim().length < 2 ||
        name.trim().length > 100
      ) {
        return res
          .status(400)
          .json({ error: 'Name must be between 2 and 100 characters' });
      }
      sets.push(`name = $${idx}`);
      values.push(name.trim());
      idx += 1;
    }
    if (role !== undefined) {
      if (!(SELF_ROLES as readonly string[]).includes(role)) {
        return res.status(400).json({ error: 'Invalid role. Must be owner, broker or browse.' });
      }
      sets.push(`role = $${idx}`);
      values.push(role);
      idx += 1;
    }
    if (avatar_url !== undefined) {
      if (
        typeof avatar_url !== 'string' ||
        (avatar_url !== '' && !/^https:\/\//i.test(avatar_url))
      ) {
        return res.status(400).json({ error: 'avatar_url must be an https URL' });
      }
      sets.push(`avatar_url = $${idx}`);
      values.push(avatar_url);
      idx += 1;
    }

    if (sets.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    sets.push('updated_at = NOW()');
    values.push(req.user!.id);
    const { rows } = await query<ProfileRow>(
      `UPDATE profiles SET ${sets.join(', ')} WHERE id = $${idx} RETURNING ${SELECT_PROFILE}`,
      values
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Profile not found.' });
    return res.json({
      token: tokenFor(rows[0]),
      profile: publicProfile(rows[0]),
      message: 'Profile updated.',
    });
  })
);

// POST /auth/signout — stateless JWT; kept for API compatibility
router.post('/signout', (_req, res) => {
  res.json({ message: 'Signed out successfully' });
});

export default router;
