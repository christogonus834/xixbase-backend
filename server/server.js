'use strict';
const cfg = require('./config');
const log = require('./lib/log');
const problems = cfg.validate();
if (problems.length) { problems.forEach((p) => log.error('config: ' + p)); if (cfg.isProd) process.exit(1); }

const { createApp } = require('./app');
const { startRetryLoop } = require('./services/enquiries');
const { getStore } = require('./store');

const app = createApp();
const server = app.listen(cfg.port, () => {
  log.info('XIX BASE listening', { port: cfg.port, store: cfg.store, brevo: !!cfg.brevo.apiKey, env: cfg.isProd ? 'production' : 'development' });
  getStore().ping().then((ok) => { if (!ok) log.warn('database not reachable yet — check Supabase credentials and that supabase/schema.sql was run'); });
});
// Render's free plan has no shell, so seed on boot when an admin login is provided in the environment. Idempotent: never overwrites content.
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) require('../scripts/seed').run().catch((e) => log.error('auto-seed failed: ' + e.message));
startRetryLoop();
server.keepAliveTimeout = 65000; server.headersTimeout = 66000;
const stop = () => server.close(() => process.exit(0));
process.on('SIGTERM', stop); process.on('SIGINT', stop);
process.on('unhandledRejection', (e) => log.error('unhandledRejection', { reason: e && e.message }));
