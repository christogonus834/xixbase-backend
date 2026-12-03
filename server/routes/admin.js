'use strict';
const express = require('express');
const cfg = require('../config');
const { getStore } = require('../store');
const storage = require('../storage');
const { RESOURCES, SETTINGS_FIELDS, ENQUIRY_STATUSES, ICONS } = require('../schemas');
const { validate } = require('../lib/validate');
const { slugify, toCsv, detectImage } = require('../lib/sanitize');
const { hashPassword, verifyPassword, dummyVerify, token, sha256, safeEqual, uuid } = require('../lib/crypto');
const { rateLimit, parseCookies, setCookie, sameOrigin } = require('../lib/security');
const { ApiError, bad, notFound, forbidden, unauthorized, wrap, ok } = require('../lib/http');
const { audit } = require('../services/audit');
const enquiries = require('../services/enquiries');

const ROLES = ['super_admin', 'content_editor', 'sales'];
const pubUser = (u) => ({ id: u.id, email: u.email, display_name: u.display_name, role: u.role, is_active: u.is_active, can_export: !!u.can_export, last_login_at: u.last_login_at || null, created_at: u.created_at });
const need = (...roles) => (req, res, next) => (roles.includes(req.user.role) ? next() : next(forbidden()));
const CONTENT = ['super_admin', 'content_editor'];
const LEADS = ['super_admin', 'sales'];
const pageParams = (req, max = 100) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), max);
  return { page, limit, offset: (page - 1) * limit };
};
const q = (req) => (typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '');

function adminRouter() {
  const r = express.Router();
  const store = () => getStore();
  const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: cfg.limits.login15m, name: 'login', message: 'Too many sign-in attempts. Please wait and try again.' });
  const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: 600 });
  r.loginLimiter = loginLimiter;
  r.use(apiLimiter);

  /* ---------------- authentication ---------------- */
  async function loadSession(req) {
    const raw = parseCookies(req.headers.cookie)[cfg.session.cookie];
    if (!raw || raw.length > 200) return null;
    const s = await store().findOne('sessions', [['token_hash', 'eq', sha256(raw)]]);
    if (!s) return null;
    if (Date.parse(s.expires_at) < Date.now()) { await store().remove('sessions', s.id); return null; }
    const u = await store().get('admin_users', s.admin_user_id);
    if (!u || !u.is_active) { await store().remove('sessions', s.id); return null; }
    return { s, u };
  }
  const authenticate = wrap(async (req, res, next) => {
    const x = await loadSession(req);
    if (!x) throw unauthorized();
    req.user = pubUser(x.u); req.session = x.s;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (!sameOrigin(req)) throw forbidden();
      if (!safeEqual(req.headers['x-csrf-token'] || '', x.s.csrf_token)) throw new ApiError(403, 'CSRF', 'Your session check failed. Please reload the page.');
    }
    next();
  });

  r.post('/auth/login', loginLimiter, wrap(async (req, res) => {
    const generic = new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !password || password.length > 200 || email.length > 254) throw generic;
    const u = await store().findOne('admin_users', [['email', 'eq', email.trim().toLowerCase()]]);
    if (!u) { await dummyVerify(password); await audit(req, { action: 'auth.login', resource_type: 'session', outcome: 'failure', actor_id: null, metadata: { reason: 'unknown_user' } }); throw generic; }
    if (u.locked_until && Date.parse(u.locked_until) > Date.now()) { await dummyVerify(password); await audit(req, { action: 'auth.login', resource_type: 'session', outcome: 'failure', actor_id: u.id, metadata: { reason: 'locked' } }); throw generic; }
    const good = u.is_active && u.password_hash && (await verifyPassword(password, u.password_hash));
    if (!good) {
      const attempts = (u.failed_attempts || 0) + 1; const patch = { failed_attempts: attempts };
      if (attempts >= cfg.session.maxFailedLogins) { patch.failed_attempts = 0; patch.locked_until = new Date(Date.now() + cfg.session.lockMs).toISOString(); }
      await store().update('admin_users', u.id, patch);
      await audit(req, { action: 'auth.login', resource_type: 'session', outcome: 'failure', actor_id: u.id, metadata: { reason: 'bad_password' } });
      throw generic;
    }
    await store().update('admin_users', u.id, { failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() });
    // housekeeping: purge expired sessions for this user
    await store().removeWhere('sessions', [['admin_user_id', 'eq', u.id], ['expires_at', 'lt', new Date().toISOString()]]);
    const raw = token(32); const csrf = token(24);
    await store().insert('sessions', { admin_user_id: u.id, token_hash: sha256(raw), csrf_token: csrf, expires_at: new Date(Date.now() + cfg.session.ttlMs).toISOString(), last_seen_at: new Date().toISOString() });
    setCookie(res, cfg.session.cookie, raw, { maxAgeMs: cfg.session.ttlMs });
    req.user = pubUser(u);
    await audit(req, { action: 'auth.login', resource_type: 'session' });
    ok(res, { user: pubUser(u), csrfToken: csrf });
  }));

  r.post('/auth/logout', authenticate, wrap(async (req, res) => {
    await store().remove('sessions', req.session.id);
    setCookie(res, cfg.session.cookie, '', { clear: true });
    await audit(req, { action: 'auth.logout', resource_type: 'session' });
    ok(res, { loggedOut: true });
  }));

  r.get('/auth/me', authenticate, wrap(async (req, res) => ok(res, { user: req.user, csrfToken: req.session.csrf_token })));

  r.post('/auth/change-password', authenticate, wrap(async (req, res) => {
    const { current, next } = req.body || {};
    if (typeof current !== 'string' || typeof next !== 'string') throw bad({ next: 'Enter your current and new password.' });
    if (next.length < 12 || next.length > 200) throw bad({ next: 'Use at least 12 characters.' });
    const u = await store().get('admin_users', req.user.id);
    if (!(await verifyPassword(current, u.password_hash))) throw bad({ current: 'Current password is incorrect.' });
    await store().update('admin_users', u.id, { password_hash: await hashPassword(next) });
    await store().removeWhere('sessions', [['admin_user_id', 'eq', u.id], ['id', 'neq', req.session.id]]);
    await audit(req, { action: 'auth.password_change', resource_type: 'admin_user', resource_id: u.id });
    ok(res, { changed: true });
  }));

  /* ---------------- meta, options, dashboard ---------------- */
  const specOut = (f) => { const o = {}; for (const [k, s] of Object.entries(f)) o[k] = { type: s.type, label: s.label || k, values: s.values, min: s.min, max: s.max, required: !!s.required, publishRequired: !!s.publishRequired, maxItems: s.maxItems, fields: s.fields ? specOut(s.fields) : undefined }; return o; };
  r.get('/meta', authenticate, wrap(async (req, res) => {
    const resources = {};
    for (const [k, d] of Object.entries(RESOURCES)) resources[k] = { singular: d.singular, plural: d.plural, fields: specOut(d.fields), ui: d.ui, publishable: d.publishable };
    ok(res, { user: req.user, resources, settings: specOut(SETTINGS_FIELDS), enquiryStatuses: ENQUIRY_STATUSES, icons: ICONS, maxUploadBytes: cfg.upload.maxBytes, storeKind: store().kind, brevoConfigured: !!cfg.brevo.apiKey });
  }));

  r.get('/options/services', authenticate, need(...CONTENT, 'sales'), wrap(async (req, res) => {
    const { rows } = await store().list('services', { where: [['status', 'neq', 'archived']], order: [['sort_order', 'asc']], limit: 100 });
    ok(res, rows.map((s) => ({ value: s.slug, label: s.name })));
  }));
  r.get('/options/staff', authenticate, need(...LEADS), wrap(async (req, res) => {
    const { rows } = await store().list('admin_users', { where: [['is_active', 'eq', true], ['role', 'in', LEADS]], order: [['display_name', 'asc']], limit: 100 });
    ok(res, rows.map((u) => ({ value: u.id, label: u.display_name })));
  }));

  r.get('/dashboard', authenticate, wrap(async (req, res) => {
    const s = store(); const out = { role: req.user.role };
    if (LEADS.includes(req.user.role)) {
      out.enquiries = { new: await s.count('enquiries', [['status', 'eq', 'new']]), open: await s.count('enquiries', [['status', 'in', ['new', 'in_review', 'qualified', 'proposal']]]), total: await s.count('enquiries', []) };
      out.recentEnquiries = (await s.list('enquiries', { order: [['created_at', 'desc']], limit: 5 })).rows.map((e) => ({ id: e.id, reference_code: e.reference_code, full_name: e.full_name, service_label: e.service_label, status: e.status, created_at: e.created_at }));
    }
    if (CONTENT.includes(req.user.role)) {
      out.content = {};
      for (const k of ['services', 'projects', 'products', 'articles', 'faqs']) out.content[k] = { published: await s.count(RESOURCES[k].table, [['status', 'eq', 'published']]), total: await s.count(RESOURCES[k].table, []) };
    }
    if (req.user.role === 'super_admin') out.recentActivity = (await s.list('audit_logs', { order: [['created_at', 'desc']], limit: 8 })).rows.map((a) => ({ id: a.id, action: a.action, actor: a.actor_label, outcome: a.outcome, created_at: a.created_at }));
    ok(res, out);
  }));

  /* ---------------- generic CRUD for content resources ---------------- */
  async function uniqueSlug(def, base, excludeId, auto) {
    let slug = base, n = 1;
    for (;;) {
      const hit = await store().findOne(def.table, [['slug', 'eq', slug]]);
      if (!hit || hit.id === excludeId) return slug;
      if (!auto) throw bad({ slug: 'That URL slug is already used.' }, 'Slug already exists.');
      n += 1; slug = base.slice(0, 110) + '-' + n;
    }
  }
  async function applyProjectRules(value, row) {
    const merged = Object.assign({}, row || {}, value);
    if ('service_slug' in value || 'project_type' in value) {
      if (!merged.service_slug) throw bad({ service_slug: 'Choose a project type.' });
      if (merged.service_slug === 'other') {
        if (!merged.project_type) throw bad({ project_type: 'Enter a custom type label for "Other".' });
      } else {
        const svc = await store().findOne('services', [['slug', 'eq', merged.service_slug]]);
        if (!svc) throw bad({ service_slug: 'Unknown project type.' });
        value.project_type = svc.name;
      }
    }
  }
  const strictCheck = (def, merged) => { const { errors } = validate(def.fields, merged, { strict: true }); if (Object.keys(errors).length) throw bad(errors, 'Fix the highlighted fields before publishing.'); };

  for (const [name, def] of Object.entries(RESOURCES)) {
    const base = '/' + name;
    const cols = Object.keys(def.fields).concat(['created_at', 'updated_at', 'published_at']);

    r.get(base, authenticate, need(...CONTENT), wrap(async (req, res) => {
      const { page, limit, offset } = pageParams(req);
      const where = [];
      if (typeof req.query.status === 'string' && req.query.status !== 'all' && def.fields.status.values.includes(req.query.status)) where.push(['status', 'eq', req.query.status]);
      let order = def.order;
      if (typeof req.query.sort === 'string' && cols.includes(req.query.sort)) order = [[req.query.sort, req.query.dir === 'desc' ? 'desc' : 'asc']];
      const { rows, count } = await store().list(def.table, { where, search: q(req) ? { q: q(req), cols: def.search } : undefined, order, limit, offset });
      ok(res, rows, { meta: { page, limit, total: count } });
    }));

    r.get(base + '/:id', authenticate, need(...CONTENT), wrap(async (req, res) => {
      const row = await store().get(def.table, req.params.id); if (!row) throw notFound(def.singular);
      ok(res, row);
    }));

    r.post(base, authenticate, need(...CONTENT), wrap(async (req, res) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const publishing = body.status === 'published';
      const { value, errors } = validate(def.fields, body, { strict: publishing });
      if (Object.keys(errors).length) throw bad(errors);
      if (name === 'projects') await applyProjectRules(value, null);
      if (def.slugFrom) value.slug = await uniqueSlug(def, value.slug || slugify(value[def.slugFrom]), null, !value.slug);
      if (value.status === 'published') value.published_at = new Date().toISOString();
      const row = await store().insert(def.table, Object.assign(value, { created_by: req.user.id, updated_by: req.user.id }));
      await audit(req, { action: name + '.create', resource_type: name, resource_id: row.id, metadata: { status: row.status, fields: Object.keys(value) } });
      res.status(201).json({ success: true, data: row });
    }));

    r.patch(base + '/:id', authenticate, need(...CONTENT), wrap(async (req, res) => {
      const row = await store().get(def.table, req.params.id); if (!row) throw notFound(def.singular);
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const finalStatus = body.status !== undefined ? body.status : row.status;
      const { value, errors } = validate(def.fields, body, { partial: true, strict: finalStatus === 'published' });
      if (Object.keys(errors).length) throw bad(errors);
      if (name === 'projects') await applyProjectRules(value, row);
      if (value.slug && value.slug !== row.slug) value.slug = await uniqueSlug(def, value.slug, row.id, false);
      if (def.slugFrom && 'slug' in body && !value.slug) delete value.slug;
      if (finalStatus === 'published') strictCheck(def, Object.assign({}, row, value));  // UAC-13: invalid content cannot be published
      if (finalStatus === 'published' && !row.published_at) value.published_at = new Date().toISOString();
      value.updated_by = req.user.id;
      const updated = await store().update(def.table, row.id, value);
      const changedStatus = value.status && value.status !== row.status;
      await audit(req, { action: name + (changedStatus ? '.status_' + value.status : '.update'), resource_type: name, resource_id: row.id, metadata: { fields: Object.keys(value).filter((k) => k !== 'updated_by'), from: changedStatus ? row.status : undefined, to: changedStatus ? value.status : undefined } });
      ok(res, updated);
    }));

    r.delete(base + '/:id', authenticate, need(...CONTENT), wrap(async (req, res) => {
      const row = await store().get(def.table, req.params.id); if (!row) throw notFound(def.singular);
      if (req.user.role !== 'super_admin' && row.status && row.status !== 'draft') throw new ApiError(403, 'FORBIDDEN', 'Only a super admin can delete published or archived items. Archive it instead.');
      await store().remove(def.table, row.id);
      await audit(req, { action: name + '.delete', resource_type: name, resource_id: row.id, metadata: { status: row.status } });
      ok(res, { deleted: true });
    }));
  }

  /* ---------------- enquiries ---------------- */
  function enquiryWhere(req) {
    const where = [];
    const st = req.query.status;
    if (typeof st === 'string' && ENQUIRY_STATUSES.includes(st)) where.push(['status', 'eq', st]);
    if (st === 'open') where.push(['status', 'in', ['new', 'in_review', 'qualified', 'proposal']]);
    if (typeof req.query.service === 'string' && req.query.service) where.push(['service_label', 'eq', req.query.service.slice(0, 120)]);
    if (typeof req.query.assigned === 'string' && /^[0-9a-f-]{36}$/.test(req.query.assigned)) where.push(['assigned_to', 'eq', req.query.assigned]);
    const d = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    if (d(req.query.from)) where.push(['created_at', 'gte', d(req.query.from) + 'T00:00:00.000Z']);
    if (d(req.query.to)) where.push(['created_at', 'lte', d(req.query.to) + 'T23:59:59.999Z']);
    return where;
  }
  const ESEARCH = ['full_name', 'email', 'organization', 'reference_code', 'project_summary'];
  const staffMap = async () => { const m = {}; (await store().list('admin_users', { limit: 200 })).rows.forEach((u) => { m[u.id] = u.display_name; }); return m; };

  r.get('/enquiries', authenticate, need(...LEADS), wrap(async (req, res) => {
    const { page, limit, offset } = pageParams(req);
    const { rows, count } = await store().list('enquiries', { where: enquiryWhere(req), search: q(req) ? { q: q(req), cols: ESEARCH } : undefined, order: [['created_at', 'desc']], limit, offset });
    const sm = await staffMap();
    ok(res, rows.map((e) => ({ id: e.id, reference_code: e.reference_code, full_name: e.full_name, email: e.email, organization: e.organization, service_label: e.service_label, status: e.status, assigned_to: e.assigned_to, assigned_name: sm[e.assigned_to] || null, email_status: e.email_status, created_at: e.created_at })), { meta: { page, limit, total: count } });
  }));

  r.get('/enquiries-export', authenticate, need(...LEADS), wrap(async (req, res) => {
    const u = await store().get('admin_users', req.user.id);
    if (req.user.role !== 'super_admin' && !u.can_export) throw forbidden();
    const { rows } = await store().list('enquiries', { where: enquiryWhere(req), search: q(req) ? { q: q(req), cols: ESEARCH } : undefined, order: [['created_at', 'desc']], limit: 5000 });
    const sm = await staffMap();
    const cols = ['reference_code', 'created_at', 'status', 'full_name', 'email', 'organization', 'phone', 'service_label', 'budget_range', 'desired_timeline', 'preferred_contact_method', 'project_summary', 'assigned_name'];
    const csv = toCsv(rows.map((e) => Object.assign({}, e, { assigned_name: sm[e.assigned_to] || '' })), cols);
    await audit(req, { action: 'enquiry.export', resource_type: 'enquiry', metadata: { count: rows.length } });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="enquiries-' + new Date().toISOString().slice(0, 10) + '.csv"');
    res.send('﻿' + csv);
  }));

  r.get('/enquiries/:id', authenticate, need(...LEADS), wrap(async (req, res) => {
    const e = await store().get('enquiries', req.params.id); if (!e) throw notFound('Enquiry');
    const notes = (await store().list('enquiry_notes', { where: [['enquiry_id', 'eq', e.id]], order: [['created_at', 'desc']], limit: 200 })).rows;
    const events = (await store().list('enquiry_events', { where: [['enquiry_id', 'eq', e.id]], order: [['created_at', 'desc']], limit: 200 })).rows;
    const sm = await staffMap();
    ok(res, Object.assign({}, e, { assigned_name: sm[e.assigned_to] || null, notes: notes.map((n) => Object.assign({}, n, { author_name: sm[n.author_id] || 'Unknown' })), events: events.map((x) => Object.assign({}, x, { actor_name: sm[x.actor_id] || 'System' })) }));
  }));

  r.patch('/enquiries/:id', authenticate, need(...LEADS), wrap(async (req, res) => {
    const e = await store().get('enquiries', req.params.id); if (!e) throw notFound('Enquiry');
    const body = req.body || {}; const patch = {}; const events = [];
    if ('status' in body) {
      if (!ENQUIRY_STATUSES.includes(body.status)) throw bad({ status: 'Choose a valid status.' });
      if (body.status !== e.status) { patch.status = body.status; patch.closed_at = ['won', 'lost', 'closed'].includes(body.status) ? new Date().toISOString() : null; events.push({ event_type: 'status_change', old_value: { status: e.status }, new_value: { status: body.status } }); }
    }
    if ('assigned_to' in body) {
      const to = body.assigned_to || null;
      if (to) { const u = await store().get('admin_users', String(to)); if (!u || !u.is_active || !LEADS.includes(u.role)) throw bad({ assigned_to: 'Choose an active sales or admin user.' }); }
      if (to !== e.assigned_to) { patch.assigned_to = to; events.push({ event_type: 'assignment', old_value: { assigned_to: e.assigned_to }, new_value: { assigned_to: to } }); }
    }
    if (!Object.keys(patch).length) return ok(res, e);
    const updated = await store().update('enquiries', e.id, patch);
    for (const ev of events) await store().insert('enquiry_events', Object.assign({ enquiry_id: e.id, actor_id: req.user.id }, ev));
    await audit(req, { action: 'enquiry.update', resource_type: 'enquiry', resource_id: e.id, metadata: { fields: Object.keys(patch), status: patch.status } });
    ok(res, updated);
  }));

  r.post('/enquiries/:id/notes', authenticate, need(...LEADS), wrap(async (req, res) => {
    const e = await store().get('enquiries', req.params.id); if (!e) throw notFound('Enquiry');
    const note = typeof (req.body || {}).note === 'string' ? req.body.note.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim() : '';
    if (!note || note.length > 2000) throw bad({ note: 'Write a note (up to 2,000 characters).' });
    const n = await store().insert('enquiry_notes', { enquiry_id: e.id, author_id: req.user.id, note });
    await audit(req, { action: 'enquiry.note', resource_type: 'enquiry', resource_id: e.id });
    res.status(201).json({ success: true, data: Object.assign({}, n, { author_name: req.user.display_name }) });
  }));

  r.post('/enquiries/:id/resend', authenticate, need(...LEADS), wrap(async (req, res) => {
    const e = await store().get('enquiries', req.params.id); if (!e) throw notFound('Enquiry');
    const status = await enquiries.deliver(e);
    await audit(req, { action: 'enquiry.resend_email', resource_type: 'enquiry', resource_id: e.id, metadata: { status } });
    ok(res, { email_status: status });
  }));

  r.delete('/enquiries/:id', authenticate, need('super_admin'), wrap(async (req, res) => {
    const e = await store().get('enquiries', req.params.id); if (!e) throw notFound('Enquiry');
    await store().removeWhere('enquiry_notes', [['enquiry_id', 'eq', e.id]]);
    await store().removeWhere('enquiry_events', [['enquiry_id', 'eq', e.id]]);
    await store().remove('enquiries', e.id);
    await audit(req, { action: 'enquiry.delete', resource_type: 'enquiry', resource_id: e.id });
    ok(res, { deleted: true });
  }));

  /* ---------------- users (super admin) ---------------- */
  const USER_SPEC = {
    email: { type: 'email', required: true, label: 'Email' },
    display_name: { type: 'string', min: 2, max: 120, required: true, label: 'Name' },
    role: { type: 'enum', values: ROLES, required: true, label: 'Role' },
    is_active: { type: 'bool', default: true, label: 'Active' },
    can_export: { type: 'bool', default: false, label: 'Can export enquiries' },
  };
  const activeSupers = async (excludeId) => (await store().list('admin_users', { where: [['role', 'eq', 'super_admin'], ['is_active', 'eq', true]], limit: 200 })).rows.filter((u) => u.id !== excludeId).length;

  r.get('/users', authenticate, need('super_admin'), wrap(async (req, res) => {
    const { rows } = await store().list('admin_users', { order: [['created_at', 'asc']], limit: 200 });
    ok(res, rows.map(pubUser));
  }));
  r.post('/users', authenticate, need('super_admin'), wrap(async (req, res) => {
    const { value, errors } = validate(USER_SPEC, req.body, {});
    const pw = (req.body || {}).password;
    if (typeof pw !== 'string' || pw.length < 12 || pw.length > 200) errors.password = 'Use a temporary password of at least 12 characters.';
    if (Object.keys(errors).length) throw bad(errors);
    value.email = value.email.toLowerCase();
    if (await store().findOne('admin_users', [['email', 'eq', value.email]])) throw bad({ email: 'A user with this email already exists.' });
    const u = await store().insert('admin_users', Object.assign(value, { password_hash: await hashPassword(pw), failed_attempts: 0 }));
    await audit(req, { action: 'user.create', resource_type: 'admin_user', resource_id: u.id, metadata: { role: u.role } });
    res.status(201).json({ success: true, data: pubUser(u) });
  }));
  r.patch('/users/:id', authenticate, need('super_admin'), wrap(async (req, res) => {
    const u = await store().get('admin_users', req.params.id); if (!u) throw notFound('User');
    const spec = Object.assign({}, USER_SPEC); delete spec.email;
    const { value, errors } = validate(spec, req.body, { partial: true });
    const pw = (req.body || {}).password;
    if (pw !== undefined && pw !== '' && (typeof pw !== 'string' || pw.length < 12 || pw.length > 200)) errors.password = 'Use at least 12 characters.';
    if (Object.keys(errors).length) throw bad(errors);
    const losingSuper = u.role === 'super_admin' && u.is_active && (('role' in value && value.role !== 'super_admin') || ('is_active' in value && value.is_active === false));
    if (losingSuper && (await activeSupers(u.id)) < 1) throw new ApiError(409, 'LAST_SUPER_ADMIN', 'You cannot remove or deactivate the last active super admin.');
    const patch = Object.assign({}, value);
    if (typeof pw === 'string' && pw) { patch.password_hash = await hashPassword(pw); patch.failed_attempts = 0; patch.locked_until = null; }
    const updated = await store().update('admin_users', u.id, patch);
    if (patch.password_hash || patch.is_active === false || ('role' in patch && patch.role !== u.role)) await store().removeWhere('sessions', [['admin_user_id', 'eq', u.id]]);
    await audit(req, { action: 'user.update', resource_type: 'admin_user', resource_id: u.id, metadata: { fields: Object.keys(value).concat(patch.password_hash ? ['password'] : []) } });
    ok(res, pubUser(updated));
  }));

  /* ---------------- settings (super admin) ---------------- */
  r.get('/settings', authenticate, need('super_admin'), wrap(async (req, res) => {
    const row = await store().findOne('site_settings', [['key', 'eq', 'site']]);
    ok(res, row ? row.value : {});
  }));
  r.put('/settings', authenticate, need('super_admin'), wrap(async (req, res) => {
    const { value, errors } = validate(SETTINGS_FIELDS, req.body, {});
    if (Object.keys(errors).length) throw bad(errors);
    const row = await store().findOne('site_settings', [['key', 'eq', 'site']]);
    if (row) await store().update('site_settings', row.id, { value, updated_by: req.user.id });
    else await store().insert('site_settings', { key: 'site', value, updated_by: req.user.id });
    await audit(req, { action: 'settings.update', resource_type: 'site_settings', metadata: { fields: Object.keys(value) } });
    ok(res, value);
  }));

  /* ---------------- audit log (super admin) ---------------- */
  r.get('/audit-logs', authenticate, need('super_admin'), wrap(async (req, res) => {
    const { page, limit, offset } = pageParams(req);
    const where = [];
    if (typeof req.query.action === 'string' && /^[a-z_.]{1,60}$/.test(req.query.action)) where.push(['action', 'eq', req.query.action]);
    const { rows, count } = await store().list('audit_logs', { where, order: [['created_at', 'desc']], limit, offset });
    ok(res, rows.map((a) => ({ id: a.id, created_at: a.created_at, actor: a.actor_label || '—', action: a.action, resource_type: a.resource_type, resource_id: a.resource_id, outcome: a.outcome, metadata: a.metadata })), { meta: { page, limit, total: count } });
  }));

  /* ---------------- media uploads ---------------- */
  r.get('/media', authenticate, need(...CONTENT), wrap(async (req, res) => {
    const { page, limit, offset } = pageParams(req, 100);
    const { rows, count } = await store().list('media', { order: [['created_at', 'desc']], limit, offset });
    ok(res, rows, { meta: { page, limit, total: count } });
  }));
  // Raw binary body (Content-Type: image/*). Type is verified from the file's bytes, not the header.
  r.post('/media', authenticate, need(...CONTENT), express.raw({ type: ['image/*', 'application/octet-stream'], limit: cfg.upload.maxBytes }), wrap(async (req, res) => {
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || !buf.length) throw bad({ file: 'No image received.' });
    const kind = detectImage(buf);
    if (!kind) throw bad({ file: 'Only JPEG, PNG, WebP or GIF images are allowed.' });
    const alt = typeof req.query.alt === 'string' ? req.query.alt.slice(0, 200) : '';
    const orig = typeof req.query.filename === 'string' ? req.query.filename.replace(/[^\w.\- ]/g, '').slice(0, 80) : 'upload';
    const saved = await storage.save(buf, uuid() + kind.ext, kind.mime);
    const row = await store().insert('media', { url: saved.url, path: saved.path, mime: kind.mime, size_bytes: buf.length, alt, original_name: orig, uploaded_by: req.user.id });
    await audit(req, { action: 'media.upload', resource_type: 'media', resource_id: row.id, metadata: { bytes: buf.length, mime: kind.mime } });
    res.status(201).json({ success: true, data: row });
  }));
  r.delete('/media/:id', authenticate, need(...CONTENT), wrap(async (req, res) => {
    const m = await store().get('media', req.params.id); if (!m) throw notFound('File');
    await storage.remove(m.path); await store().remove('media', m.id);
    await audit(req, { action: 'media.delete', resource_type: 'media', resource_id: m.id });
    ok(res, { deleted: true });
  }));

  return r;
}
module.exports = { adminRouter };
