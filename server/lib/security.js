'use strict';
const cfg = require('../config');
const { sha256 } = require('./crypto');

/* ---------- Security headers (Helmet-equivalent, no dependency) ---------- */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://images.unsplash.com https://plus.unsplash.com https://*.supabase.co",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].concat(cfg.isProd ? ['upgrade-insecure-requests'] : []).join('; ');

function securityHeaders(req, res, next) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  if (cfg.isProd) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
}

/* ---------- Rate limiting (fixed window, in memory) ----------
   Fine for a single instance. If you run several instances, swap the Map for Redis/Upstash. */
function rateLimit({ windowMs, max, key, name, message }) {
  const hits = new Map();
  const timer = setInterval(() => { const t = Date.now(); for (const [k, v] of hits) if (v.reset <= t) hits.delete(k); }, Math.min(windowMs, 60000));
  if (timer.unref) timer.unref();
  const mw = function (req, res, next) {
    const k = (key ? key(req) : req.ip) || 'unknown';
    const t = Date.now(); let h = hits.get(k);
    if (!h || h.reset <= t) { h = { n: 0, reset: t + windowMs }; hits.set(k, h); }
    h.n += 1;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - h.n)));
    if (h.n > max) {
      const wait = Math.ceil((h.reset - t) / 1000);
      res.setHeader('Retry-After', String(wait));
      return res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: message || 'Too many requests. Please try again later.' } });
    }
    next();
  };
  mw.reset = () => hits.clear(); // for tests
  return mw;
}

/* ---------- Cookies ---------- */
function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((p) => {
    const i = p.indexOf('='); if (i < 1) return;
    const k = p.slice(0, i).trim(); let v = p.slice(i + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
  });
  return out;
}
function setCookie(res, name, value, { maxAgeMs, clear } = {}) {
  const parts = [name + '=' + encodeURIComponent(clear ? '' : value), 'Path=/', 'HttpOnly', 'SameSite=Strict'];
  if (cfg.isProd) parts.push('Secure');
  if (clear) parts.push('Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT'); else if (maxAgeMs) parts.push('Max-Age=' + Math.floor(maxAgeMs / 1000));
  res.setHeader('Set-Cookie', parts.join('; '));
}

/* ---------- Same-origin check for state-changing requests (defence in depth with the CSRF token) ---------- */
function sameOrigin(req) {
  const origin = req.headers.origin; if (!origin) return true; // non-browser clients / same-origin GET navigations
  try { const u = new URL(origin); return u.host === req.headers.host || cfg.allowedOrigins.indexOf(u.origin) > -1; } catch (e) { return false; }
}

const ipHash = (req) => sha256((req.ip || '') + cfg.secret).slice(0, 24);

module.exports = { securityHeaders, rateLimit, parseCookies, setCookie, sameOrigin, ipHash, CSP };
