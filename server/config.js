'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const envFile = path.join(root, '.env');
try { if (fs.existsSync(envFile)) process.loadEnvFile(envFile); } catch (e) { /* Node < 20.12: set variables in the host instead */ }

const env = process.env;
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));
const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const isProd = env.NODE_ENV === 'production';

const cfg = {
  isProd,
  root,
  port: Number(env.PORT) || 3000,
  dataDir: env.DATA_DIR || path.join(root, 'data'),
  uploadDir: env.UPLOAD_DIR || path.join(root, 'uploads'),
  // Public URL of the FRONTEND (Vercel). Used in sitemap/emails and to accept admin requests that arrive through the Vercel proxy.
  siteUrl: (env.SITE_URL || 'http://localhost:' + (Number(env.PORT) || 3000)).replace(/\/$/, ''),
  allowedOrigins: list(env.ALLOWED_ORIGINS).concat(env.SITE_URL ? [env.SITE_URL] : []).map((o) => o.replace(/\/$/, '')),
  trustProxy: env.TRUST_PROXY ? (Number.isNaN(Number(env.TRUST_PROXY)) ? env.TRUST_PROXY : Number(env.TRUST_PROXY)) : false,
  secret: env.SESSION_SECRET || 'dev-only-secret-do-not-use-in-production-0000',
  store: env.STORE || (env.SUPABASE_URL ? 'supabase' : 'local'),
  supabase: { url: env.SUPABASE_URL, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY, bucket: env.SUPABASE_BUCKET || 'media' },
  brevo: {
    apiKey: env.BREVO_API_KEY || '',
    senderEmail: env.BREVO_SENDER_EMAIL || '',
    senderName: env.BREVO_SENDER_NAME || 'XIX BASE',
    notifyEmails: list(env.NOTIFY_EMAILS),
    sendConfirmation: bool(env.SEND_CONFIRMATION, true),
  },
  limits: {
    enquiry15m: Number(env.ENQUIRY_LIMIT_PER_15MIN) || 5,
    login15m: Number(env.LOGIN_LIMIT_PER_15MIN) || 10,
  },
  session: { ttlMs: 8 * 60 * 60 * 1000, cookie: 'xb_session', maxFailedLogins: 5, lockMs: 15 * 60 * 1000 },
  upload: { maxBytes: 5 * 1024 * 1024 },
};

cfg.validate = function validate() {
  const problems = [];
  if (isProd && (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32)) problems.push('SESSION_SECRET must be set to at least 32 characters in production.');
  if (cfg.store === 'supabase' && (!cfg.supabase.url || !cfg.supabase.serviceKey)) problems.push('STORE=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  if (isProd && cfg.store === 'local') problems.push('STORE=local is for development only. Use STORE=supabase in production.');
  if (isProd && !env.SITE_URL) problems.push('SITE_URL must be set to your frontend URL (e.g. https://www.xixbase.com).');
  if (cfg.brevo.apiKey && !cfg.brevo.senderEmail) problems.push('BREVO_API_KEY is set but BREVO_SENDER_EMAIL is missing.');
  return problems;
};

module.exports = cfg;
