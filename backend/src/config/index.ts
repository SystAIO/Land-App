'use strict';

const required = ['DATABASE_URL', 'JWT_SECRET'] as const;
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

const isProd = process.env.NODE_ENV === 'production';
if (isProd && (process.env.JWT_SECRET || '').length < 32) {
  console.error('JWT_SECRET must be at least 32 characters in production.');
  process.exit(1);
}

export interface AppConfig {
  isProd: boolean;
  port: number;
  corsOrigin: string;
  publicApiBaseUrl: string | null;
  databaseUrl: string;
  databaseCa: string | null;
  databaseSsl: boolean;
  jwtSecret: string;
  /** 'brevo' sends through Brevo REST API; 'mock' captures mail in memory (tests only). */
  emailTransport: 'brevo' | 'mock';
  brevoApiKey: string | null;
  brevoSenderName: string;
  brevoSenderEmail: string;
  emailOtpTtlMinutes: number;
  emailOtpMaxAttempts: number;
  /** Listing fee flow. Off by default; set PAYMENTS_ENABLED=true to restore it. */
  paymentsEnabled: boolean;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string | null;
}

const transport = (process.env.EMAIL_TRANSPORT || 'brevo').toLowerCase();

const config: AppConfig = {
  isProd,
  port: Number(process.env.PORT || 3000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost',
  // Public base URL used for uploaded photo links. Falls back to the request host.
  publicApiBaseUrl: process.env.PUBLIC_API_BASE_URL || null,
  databaseUrl: process.env.DATABASE_URL as string,
  databaseCa: process.env.DATABASE_CA || null,
  // Local self-hosted Postgres usually has no SSL. Defaults to true so hosted
  // databases (e.g. Supabase) keep working unchanged.
  databaseSsl: (process.env.DATABASE_SSL ?? 'true').toLowerCase() !== 'false',
  jwtSecret: process.env.JWT_SECRET as string,
  emailTransport: transport === 'mock' && !isProd ? 'mock' : 'brevo',
  brevoApiKey: process.env.BREVO_API_KEY || null,
  brevoSenderName: process.env.BREVO_SENDER_NAME || 'SystIO Land',
  brevoSenderEmail: process.env.BREVO_SENDER_EMAIL || 'no-reply@systaio.land',
  emailOtpTtlMinutes: Math.max(1, Number(process.env.EMAIL_OTP_TTL_MINUTES || 10)),
  emailOtpMaxAttempts: Math.max(1, Number(process.env.EMAIL_OTP_MAX_ATTEMPTS || 5)),
  paymentsEnabled: process.env.PAYMENTS_ENABLED === 'true',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || null,
};

export default config;
