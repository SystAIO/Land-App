import rateLimit from 'express-rate-limit';

import type { NextFunction, Request, Response } from 'express';

export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
});

/**
 * OTP throttling is disabled for now. Previously this returned
 * "Too many OTP attempts. Please try again later." after 10 attempts per
 * 15 minutes. Kept as a pass-through so the route wiring can be restored
 * later; re-enable with the express-rate-limit block below if needed.
 */
export const otpLimiter = (_req: Request, _res: Response, next: NextFunction): void => {
  next();
};

// export const otpLimiter = rateLimit({
//   windowMs: 15 * 60 * 1000,
//   max: 10,
//   message: { error: 'Too many OTP attempts. Please try again later.' },
// });
