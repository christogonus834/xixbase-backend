'use strict';
const express = require('express');
const cfg = require('./config');
const log = require('./lib/log');
const { uuid } = require('./lib/crypto');
const { securityHeaders } = require('./lib/security');
const { ApiError } = require('./lib/http');
const { escHtml } = require('./lib/sanitize');
const { getStore } = require('./store');
const { publicRouter } = require('./routes/public');
const { adminRouter } = require('./routes/admin');

/* Public pages exist only on the frontend (Vercel); the sitemap lists them. */
const PAGES = ['/', '/services', '/projects', '/products', '/about', '/insights', '/faq', '/contact', '/privacy', '/terms'];

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (cfg.trustProxy) app.set('trust proxy', cfg.trustProxy);

  /* ---- global middleware ---- */
  app.use((req, res, next) => {
    req.id = uuid(); res.setHeader('X-Request-Id', req.id);
    const t = Date.now();
    res.on('finish', () => log.info('req', { id: req.id, method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - t }));
    next();
  });
  app.use(securityHeaders);
  app.use((req, res, next) => { if (req.path.startsWith('/admin') || req.path.startsWith('/api')) res.setHeader('X-Robots-Tag', 'noindex, nofollow'); next(); });

  /* ---- API ---- */
  const pub = publicRouter(); const adm = adminRouter();
  app.use('/api/v1', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
  app.use('/api/v1/admin', express.json({ limit: '300kb' }), adm);
  app.use('/api/v1', express.json({ limit: '50kb' }), pub);
  app.use('/api', (req, res) => res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found.' } }));

  /* ---- SEO files ---- */
  app.get('/sitemap.xml', async (req, res, next) => {
    try {
      const urls = PAGES.slice();
      const s = getStore();
      for (const [tbl, prefix] of [['services', '/services/'], ['projects', '/projects/'], ['articles', '/insights/']]) {
        const { rows } = await s.list(tbl, { where: [['status', 'eq', 'published']], limit: 500 });
        rows.forEach((r) => urls.push(prefix + r.slug));
      }
      res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.map((u) => '<url><loc>' + escHtml(cfg.siteUrl + (u === '/' ? '' : u)) + '</loc></url>').join('') + '</urlset>');
    } catch (e) { next(e); }
  });

  /* ---- uploaded files (only used with STORE=local; Supabase serves its own public URLs) ---- */
  app.use('/uploads', (req, res, next) => { res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); next(); }, express.static(cfg.uploadDir, { index: false, dotfiles: 'ignore', maxAge: cfg.isProd ? '30d' : 0 }));

  app.get('/', (req, res) => res.json({ name: 'XIX BASE API', status: 'ok' }));
  app.use((req, res) => res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Not found.' } }));

  /* ---- errors ---- */
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    let status = 500, code = 'SERVER_ERROR', message = 'Something went wrong on our side.', fields;
    if (err instanceof ApiError) { status = err.status; code = err.code; message = err.message; fields = err.fields; }
    else if (err && err.type === 'entity.too.large') { status = 413; code = 'TOO_LARGE'; message = 'That request is too large.'; }
    else if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) { status = 400; code = 'BAD_JSON'; message = 'The request body is not valid JSON.'; }
    else log.error('unhandled error', { id: req.id, path: req.path, reason: err && err.message }); // never leaks stack traces to clients
    if (res.headersSent) return;
    if (req.path.startsWith('/api')) return res.status(status).json({ success: false, error: { code, message, requestId: req.id }, fieldErrors: fields });
    res.status(status).type('text/plain').send(status === 500 ? 'Something went wrong. Reference: ' + req.id : message);
  });
  return app;
}
module.exports = { createApp };
