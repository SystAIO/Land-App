'use strict';

const required = ['DATABASE_URL', 'JWT_SECRET', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'] as const;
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
  msg91Authkey: string | null;
  msg91TemplateId: string | null;
  testOtpEnabled: boolean;
  testOtp: string;
  /** Listing fee flow. Off by default; set PAYMENTS_ENABLED=true to restore it. */
  paymentsEnabled: boolean;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string | null;
}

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
  msg91Authkey: process.env.MSG91_AUTHKEY || null,
  msg91TemplateId: process.env.MSG91_TEMPLATE_ID || null,
  // Temporary test OTP bypass. Off by default; enable only for staging/testing.
  testOtpEnabled: process.env.TEST_OTP_ENABLED === 'true',
  testOtp: process.env.TEST_OTP || '123456',
  paymentsEnabled: process.env.PAYMENTS_ENABLED === 'true',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID as string,
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET as string,
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || null,
};

export default config;
