'use strict';
const express = require('express');
const cfg = require('../config');
const { getStore } = require('../store');
const { RESOURCES, SETTINGS_PUBLIC } = require('../schemas');
const { wrap, ok, notFound, ApiError } = require('../lib/http');
const { rateLimit } = require('../lib/security');
const enquiries = require('../services/enquiries');

const pick = (row, cols) => { const o = {}; for (const c of cols) o[c] = row[c] === undefined ? null : row[c]; return o; };
const cache = (res) => res.setHeader('Cache-Control', 'public, max-age=30');

const DEFAULT_SITE = { company_name: 'XIX BASE', tagline: 'Software, security and design — built to last.', cta_label: 'Discuss a Project', socials: {} };

async function siteSettings() {
  const row = await getStore().findOne('site_settings', [['key', 'eq', 'site']]);
  const v = Object.assign({}, DEFAULT_SITE, row ? row.value : {});
  const out = {}; for (const k of SETTINGS_PUBLIC) if (v[k] !== undefined && v[k] !== null && v[k] !== '') out[k] = v[k];
  return out;
}

function publicRouter() {
  const r = express.Router();
  const enquiryLimiter15 = rateLimit({ windowMs: 15 * 60 * 1000, max: cfg.limits.enquiry15m, message: 'Too many enquiries from this connection. Please try again later.' });
  const enquiryLimiterDay = rateLimit({ windowMs: 24 * 3600 * 1000, max: 20, message: 'Daily enquiry limit reached. Please try again tomorrow.' });
  r.enquiryLimiters = [enquiryLimiter15, enquiryLimiterDay];

  r.get('/health', wrap(async (req, res) => {
    const dbOk = await getStore().ping().catch(() => false);
    res.status(dbOk ? 200 : 503).json({ status: dbOk ? 'ok' : 'degraded' });
  }));

  r.get('/site', wrap(async (req, res) => { cache(res); ok(res, await siteSettings()); }));

  async function listPublished(name, extraWhere = [], limit = 100) {
    const def = RESOURCES[name];
    const { rows } = await getStore().list(def.table, { where: [['status', 'eq', 'published'], ...extraWhere], order: def.order, limit });
    return rows.map((x) => pick(x, def.public));
  }
  async function onePublished(name, slug) {
    const def = RESOURCES[name];
    if (!/^[a-z0-9-]{1,160}$/.test(slug)) throw notFound(def.singular);
    const row = await getStore().findOne(def.table, [['slug', 'eq', slug], ['status', 'eq', 'published']]); // drafts & archived are never disclosed (UAC-05)
    if (!row) throw notFound(def.singular);
    return pick(row, def.public);
  }

  r.get('/services', wrap(async (req, res) => { cache(res); ok(res, await listPublished('services')); }));
  r.get('/services/:slug', wrap(async (req, res) => { cache(res); ok(res, await onePublished('services', req.params.slug)); }));

  r.get('/projects', wrap(async (req, res) => {
    cache(res);
    const where = [];
    if (typeof req.query.type === 'string' && /^[a-z0-9-]{1,120}$/.test(req.query.type)) where.push(['service_slug', 'eq', req.query.type]);
    if (req.query.featured === '1') where.push(['featured', 'eq', true]);
    const lim = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 100);
    ok(res, await listPublished('projects', where, lim));
  }));
  r.get('/projects/:slug', wrap(async (req, res) => { cache(res); ok(res, await onePublished('projects', req.params.slug)); }));

  r.get('/products', wrap(async (req, res) => { cache(res); ok(res, (await listPublished('products')).filter((p) => p.lifecycle_status !== 'archived')); }));
  r.get('/articles', wrap(async (req, res) => { cache(res); ok(res, (await listPublished('articles')).map((a) => Object.assign(a, { body: undefined }))); }));
  r.get('/articles/:slug', wrap(async (req, res) => { cache(res); ok(res, await onePublished('articles', req.params.slug)); }));
  r.get('/faqs', wrap(async (req, res) => { cache(res); ok(res, await listPublished('faqs')); }));

  r.post('/enquiries', r.enquiryLimiters[0], r.enquiryLimiters[1], wrap(async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (typeof body.website === 'string' && body.website.trim() !== '') { // honeypot tripped: look successful, store nothing
      return res.status(201).json({ success: true, data: { referenceCode: 'XB-' + Math.random().toString(36).slice(2, 10).toUpperCase(), message: 'Your enquiry has been received.' } });
    }
    const result = await enquiries.create(body, { ip: req.ip });
    res.status(201).json({ success: true, data: { referenceCode: result.referenceCode, message: 'Your enquiry has been received.' } });
  }));

  return r;
}
module.exports = { publicRouter, siteSettings };
