import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import config from './config';
import { generalLimiter } from './middleware/rateLimit';

import authRouter, { profileCompatRouter } from './routes/auth';
import listingsRouter from './routes/listings';
import favoritesRouter from './routes/favorites';
import paymentsRouter, { webhookHandler } from './routes/payments';
import adminRouter from './routes/admin';
import citiesRouter from './routes/cities';
import geocodeRouter from './routes/geocode';
import uploadsRouter from './routes/uploads';

const app = express();

// nginx is the single reverse-proxy hop in front of Express; trusting it lets
// express-rate-limit use the real client IP instead of 127.0.0.1 for everyone.
app.set('trust proxy', 1);

app.use(helmet());
app.use(cors({ origin: config.corsOrigin, credentials: true }));

// Razorpay webhook needs raw body for signature verification
app.post('/payments/webhook', express.raw({ type: 'application/json' }), webhookHandler);

// Photo uploads use a larger JSON body and serve their own static files.
// Mounted before the global parser so images are not rejected by the 2mb limit.
app.use('/uploads', uploadsRouter);

app.use(express.json({ limit: '2mb' }));
app.use(generalLimiter);

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'systio-land', uptime: process.uptime() });
});

app.use('/auth', authRouter);
app.use(profileCompatRouter); // GET /profile alias used by the mobile app
app.use('/listings', listingsRouter);
app.use('/cities', citiesRouter);
app.use('/geocode', geocodeRouter);
app.use('/favorites', favoritesRouter);
app.use('/', paymentsRouter); // exposes /listings/:id/submit, /payments/verify, /payments/history
app.use('/admin', adminRouter);

// 404 + error handler
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
);

export default app;
