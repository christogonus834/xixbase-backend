'use strict';
/* End-to-end tests: boots the real server code against a throwaway local store and exercises the HTTP API.
   Run:  npm test     (uses real Express if installed, otherwise the bundled test-only stand-in) */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xix-test-'));
Object.assign(process.env, {
  NODE_ENV: 'test', STORE: 'local', DATA_DIR: path.join(tmp, 'data'), UPLOAD_DIR: path.join(tmp, 'uploads'),
  SESSION_SECRET: 'test-secret-test-secret-test-secret-123456', ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: 'correct horse battery staple',
  ADMIN_NAME: 'Boss', ENQUIRY_LIMIT_PER_15MIN: '14', LOGIN_LIMIT_PER_15MIN: '60', BREVO_API_KEY: 'test-key', BREVO_SENDER_EMAIL: 'noreply@xixbase.test',
  NOTIFY_EMAILS: 'staff@xixbase.test', SEND_CONFIRMATION: 'true', SITE_URL: 'http://localhost:0',
});
let usingShim = false;
try { require.resolve('express'); } catch (e) { process.env.NODE_PATH = path.join(__dirname, 'shim', 'node_modules'); require('module').Module._initPaths(); usingShim = true; }

// seed (child process, same env)
execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'seed.js')], { env: process.env, stdio: 'pipe' });

// capture Brevo calls, pass everything else through
const realFetch = global.fetch; const brevo = { calls: [], mode: 'ok' };
global.fetch = (url, opts) => {
  if (String(url).includes('api.brevo.com')) {
    brevo.calls.push({ url: String(url), headers: opts.headers, body: JSON.parse(opts.body) });
    if (brevo.mode === 'ok') return Promise.resolve({ ok: true, status: 201, json: async () => ({ messageId: '<abc@brevo>' }) });
    return Promise.resolve({ ok: false, status: 401, json: async () => ({}) });
  }
  return realFetch(url, opts);
};

const log = require('../server/lib/log'); log.info = () => {}; log.warn = () => {}; log.error = () => {};
const { createApp } = require('../server/app');
const { getStore } = require('../server/store');

let passed = 0, failed = 0; const failures = [];
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'not equal') + ': got ' + JSON.stringify(a) + ' expected ' + JSON.stringify(b)); };
const ok = (c, m) => { if (!c) throw new Error(m || 'expected truthy'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let BASE;
function client() {
  const c = { cookie: '', csrf: '' };
  c.req = async (method, p, { json, body, headers = {}, raw, csrf = true } = {}) => {
    const h = Object.assign({}, headers);
    if (c.cookie) h.cookie = c.cookie;
    if (csrf && c.csrf && method !== 'GET') h['x-csrf-token'] = c.csrf;
    let b = body;
    if (json !== undefined) { h['content-type'] = 'application/json'; b = JSON.stringify(json); }
    const res = await fetch(BASE + p, { method, headers: h, body: b, redirect: 'manual' });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (sc.length) { const v = sc[0].split(';')[0]; c.cookie = v.endsWith('=') ? '' : v; }
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch (e) { data = null; }
    return { status: res.status, headers: res.headers, text, json: data, setCookie: sc };
  };
  c.login = async (email, password) => { const r = await c.req('POST', '/api/v1/admin/auth/login', { json: { email, password } }); if (r.status === 200) c.csrf = r.json.data.csrfToken; return r; };
  return c;
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const goodEnquiry = (o) => Object.assign({ fullName: 'Ada Obi', email: 'ada@example.com', organization: 'Example Ltd', serviceSlug: 'software-development', projectSummary: 'We need a customer booking portal and an internal admin dashboard.', budgetRange: 'not_sure', desiredTimeline: '1_3_months', preferredContactMethod: 'email', privacyNoticeVersion: '2026-10', acknowledged: true }, o || {});

const admin = client(); const editor = client(); const sales = client(); const anon = client();
const PW = 'correct horse battery staple';

/* ===================== PUBLIC SITE ===================== */
test('health endpoint reports ok', async () => { const r = await anon.req('GET', '/api/v1/health'); eq(r.status, 200); eq(r.json.status, 'ok'); });
test('security headers are set and x-powered-by is hidden', async () => {
  const r = await anon.req('GET', '/');
  ok(/default-src 'self'/.test(r.headers.get('content-security-policy')), 'CSP'); eq(r.headers.get('x-content-type-options'), 'nosniff'); eq(r.headers.get('x-frame-options'), 'DENY');
  ok(!r.headers.get('x-powered-by'), 'x-powered-by present'); ok(r.headers.get('referrer-policy'), 'referrer-policy');
});
test('services: 10 published incl. Bug Bounty, ordered', async () => {
  const r = await anon.req('GET', '/api/v1/services'); eq(r.status, 200); eq(r.json.data.length, 10);
  ok(r.json.data.some((s) => s.slug === 'bug-bounty'), 'bug-bounty'); ok(!('created_by' in r.json.data[0]), 'internal field leaked'); ok(!('status' in r.json.data[0]), 'status leaked');
});
test('service detail + unknown slug 404 + bad slug 404', async () => {
  eq((await anon.req('GET', '/api/v1/services/cybersecurity')).status, 200);
  eq((await anon.req('GET', '/api/v1/services/nope')).status, 404);
  eq((await anon.req('GET', '/api/v1/services/..%2f..%2fetc')).status, 404);
});
test('projects: 4 featured samples with 4 images each; filter by type', async () => {
  const r = await anon.req('GET', '/api/v1/projects?featured=1&limit=4'); eq(r.json.data.length, 4);
  r.json.data.forEach((p) => { eq(p.images.length, 4); ok(p.is_sample === true, 'sample flag'); });
  const f = await anon.req('GET', '/api/v1/projects?type=bug-bounty'); eq(f.json.data.length, 1); eq(f.json.data[0].project_type, 'Bug Bounty & Vulnerability Research');
});
test('articles list hides body; detail has it; faqs and products respond', async () => {
  const l = await anon.req('GET', '/api/v1/articles'); ok(l.json.data.length >= 3); ok(l.json.data[0].body === undefined || l.json.data[0].body === null, 'body in list');
  const d = await anon.req('GET', '/api/v1/articles/' + l.json.data[0].slug); ok(d.json.data.body.length > 100);
  ok((await anon.req('GET', '/api/v1/faqs')).json.data.length >= 5); eq((await anon.req('GET', '/api/v1/products')).json.data.length, 0);
});
test('site settings are public but never expose notify_emails', async () => {
  const r = await anon.req('GET', '/api/v1/site'); eq(r.status, 200); ok(!('notify_emails' in r.json.data));
});
test('API-only server: root is JSON, no pages or source files are served, unknown paths 404', async () => {
  const root = await anon.req('GET', '/'); eq(root.status, 200); eq(root.json.status, 'ok');
  for (const p of ['/index.html', '/admin/', '/server/config.js', '/.env', '/data/db.json', '/package.json', '/%2e%2e/package.json', '/definitely-not-a-page']) { const r = await anon.req('GET', p); ok(r.status === 404 || r.status === 400, p + ' served with ' + r.status); }
});
test('sitemap lists frontend pages and published records (frontend URL, not API URL)', async () => {
  const sm = await anon.req('GET', '/sitemap.xml'); eq(sm.status, 200);
  ok(sm.text.includes('http://localhost:0/services/bug-bounty') && sm.text.includes('/projects/sample-clinic-booking-portal') && sm.text.includes('http://localhost:0/contact'), 'sitemap entries');
});
/* ===================== ENQUIRIES ===================== */
test('enquiry: invalid input -> 422 with field errors', async () => {
  const r = await anon.req('POST', '/api/v1/enquiries', { json: { fullName: 'A', email: 'nope', serviceSlug: '', projectSummary: 'short', acknowledged: false, privacyNoticeVersion: '2026-10' } });
  eq(r.status, 422); const f = r.json.fieldErrors; ok(f.fullName && f.email && f.serviceSlug && f.projectSummary && f.acknowledged, 'field errors: ' + JSON.stringify(f));
});
test('enquiry: valid -> 201, stored, staff + visitor emails sent through Brevo', async () => {
  brevo.calls.length = 0;
  const r = await anon.req('POST', '/api/v1/enquiries', { json: goodEnquiry({ fullName: 'Ada <b>Obi</b>' }) });
  eq(r.status, 201); ok(/^XB-[A-Z2-9]{8}$/.test(r.json.data.referenceCode), 'ref');
  const row = await getStore().findOne('enquiries', [['reference_code', 'eq', r.json.data.referenceCode]]);
  ok(row && row.status === 'new' && row.service_label === 'Custom Software Development', 'stored w/ server-resolved label');
  await sleep(400);
  eq(brevo.calls.length, 2, 'two emails'); const staff = brevo.calls[0];
  eq(staff.url, 'https://api.brevo.com/v3/smtp/email'); eq(staff.headers['api-key'], 'test-key'); eq(staff.body.to[0].email, 'staff@xixbase.test');
  ok(!staff.body.htmlContent.includes('<b>Obi</b>') && staff.body.htmlContent.includes('&lt;b&gt;Obi&lt;/b&gt;'), 'HTML-escaped in email');
  eq(brevo.calls[1].body.to[0].email, 'ada@example.com');
  eq((await getStore().findOne('enquiries', [['id', 'eq', row.id]])).email_status, 'sent');
});
test('enquiry: same submission twice returns the same reference (no duplicates)', async () => {
  const a = await anon.req('POST', '/api/v1/enquiries', { json: goodEnquiry({ email: 'dup@example.com' }) });
  const b = await anon.req('POST', '/api/v1/enquiries', { json: goodEnquiry({ email: 'dup@example.com' }) });
  eq(a.json.data.referenceCode, b.json.data.referenceCode); eq(await getStore().count('enquiries', [['email', 'eq', 'dup@example.com']]), 1);
});
test('enquiry: unknown/draft service and client-supplied status are not trusted', async () => {
  eq((await anon.req('POST', '/api/v1/enquiries', { json: goodEnquiry({ serviceSlug: 'made-up', email: 'x1@example.com' }) })).status, 422);
  const r = await anon.req('POST', '/api/v1/enquiries', { json: goodEnquiry({ email: 'x2@example.com', status: 'won', assigned_to: 'abc', serviceLabel: 'HACK', serviceSlug: 'other' }) });
  eq(r.status, 201); const row = await getStore().findOne('enquiries', [['email', 'eq', 'x2@example.com']]); eq(row.status, 'new'); eq(row.assigned_to, null); eq(row.service_label, 'Other / Not sure');
});
test('enquiry: honeypot looks successful but stores nothing', async () => {
  const r = await anon.req('POST', '/api/v1/enquiries', { json: goodEnquiry({ email: 'bot@example.com', website: 'http://spam' }) });
  eq(r.status, 201); eq(await getStore().count('enquiries', [['email', 'eq', 'bot@example.com']]), 0);
});
test('enquiry: malformed bodies are rejected safely (4xx, no stack trace)', async () => {
  const bad = await anon.req('POST', '/api/v1/enquiries', { body: '{"fullName":', headers: { 'content-type': 'application/json' } });
  eq(bad.status, 400); ok(!/at .*\.js/.test(bad.text), 'stack trace leaked');
  eq((await anon.req('POST', '/api/v1/enquiries', { json: [1, 2, 3] })).status, 422);
  eq((await anon.req('POST', '/api/v1/enquiries', { json: { fullName: { $ne: 1 }, email: ['a'], projectSummary: 5 } })).status, 422);
  const big = await anon.req('POST', '/api/v1/enquiries', { json: { projectSummary: 'x'.repeat(80000) } }); eq(big.status, 413);
});
test('enquiry: rate limit kicks in (429 + Retry-After) without leaking internals', async () => {
  let hit; for (let i = 0; i < 12 && !hit; i++) { const r = await anon.req('POST', '/api/v1/enquiries', { json: goodEnquiry({ email: 'rl' + i + '@example.com' }) }); if (r.status === 429) hit = r; }
  ok(hit, 'never rate limited'); ok(hit.headers.get('retry-after'), 'retry-after'); eq(hit.json.error.code, 'RATE_LIMITED');
});
test('enquiry: email provider failure never loses the enquiry', async () => {
  brevo.mode = 'fail'; const srv = require('../server/services/enquiries');
  const row = await getStore().insert('enquiries', { reference_code: 'XB-TESTFAIL', full_name: 'Fail Case', email: 'f@example.com', service_label: 'Other / Not sure', project_summary: 'x'.repeat(30), privacy_notice_version: '1', status: 'new', email_status: 'pending', email_attempts: 0 });
  const st = await srv.deliver(row); brevo.mode = 'ok';
  eq(st, 'failed'); const after = await getStore().get('enquiries', row.id); eq(after.email_status, 'failed'); ok(after, 'still stored');
});

/* ===================== ADMIN AUTH ===================== */
test('admin api requires auth', async () => {
  for (const p of ['/api/v1/admin/enquiries', '/api/v1/admin/services', '/api/v1/admin/users', '/api/v1/admin/meta', '/api/v1/admin/audit-logs']) eq((await anon.req('GET', p)).status, 401, p);
  eq((await anon.req('POST', '/api/v1/admin/services', { json: { name: 'Hack' } })).status, 401);
});
test('login: wrong password and unknown email give the SAME generic error', async () => {
  const a = await client().login('boss@example.com', 'wrong-password-123'); const b = await client().login('nobody@example.com', 'wrong-password-123');
  eq(a.status, 401); eq(b.status, 401); eq(a.json.error.message, b.json.error.message);
});
test('login: success sets HttpOnly SameSite=Strict cookie; token is not stored raw', async () => {
  const r = await admin.login('Boss@Example.com', PW); eq(r.status, 200); eq(r.json.data.user.role, 'super_admin'); ok(!('password_hash' in r.json.data.user));
  const sc = r.setCookie[0]; ok(/HttpOnly/.test(sc) && /SameSite=Strict/.test(sc), 'cookie flags: ' + sc);
  const raw = decodeURIComponent(sc.split(';')[0].split('=')[1]); const s = await getStore().list('sessions', {}); ok(s.rows.every((x) => x.token_hash !== raw), 'raw token stored');
});
test('state-changing requests need the CSRF token and a same-origin Origin', async () => {
  eq((await admin.req('POST', '/api/v1/admin/faqs', { json: { question: 'Q?????', answer: 'Answer text here' }, csrf: false })).status, 403);
  eq((await admin.req('POST', '/api/v1/admin/faqs', { json: { question: 'Q?????', answer: 'Answer text here' }, headers: { origin: 'https://evil.example' } })).status, 403);
  eq((await admin.req('GET', '/api/v1/admin/auth/me')).status, 200);
});
test('account lockout after repeated failures (even with the right password)', async () => {
  await admin.req('POST', '/api/v1/admin/users', { json: { email: 'lock@example.com', display_name: 'Lock Me', role: 'sales', password: 'a-long-temporary-pass-1' } });
  for (let i = 0; i < 5; i++) eq((await client().login('lock@example.com', 'nope-nope-nope-1')).status, 401);
  eq((await client().login('lock@example.com', 'a-long-temporary-pass-1')).status, 401, 'locked account must refuse');
});

/* ===================== USERS & ROLES ===================== */
test('create editor + sales users; weak passwords rejected; duplicate email rejected', async () => {
  eq((await admin.req('POST', '/api/v1/admin/users', { json: { email: 'e@example.com', display_name: 'Eddie', role: 'content_editor', password: 'short' } })).status, 422);
  eq((await admin.req('POST', '/api/v1/admin/users', { json: { email: 'e@example.com', display_name: 'Eddie Editor', role: 'content_editor', password: 'editor-pass-1234' } })).status, 201);
  eq((await admin.req('POST', '/api/v1/admin/users', { json: { email: 's@example.com', display_name: 'Sally Sales', role: 'sales', password: 'sales-pass-12345' } })).status, 201);
  eq((await admin.req('POST', '/api/v1/admin/users', { json: { email: 'e@example.com', display_name: 'Dup', role: 'sales', password: 'editor-pass-1234' } })).status, 422);
  eq((await editor.login('e@example.com', 'editor-pass-1234')).status, 200); eq((await sales.login('s@example.com', 'sales-pass-12345')).status, 200);
});
test('RBAC: editor cannot touch users/enquiries/settings/audit; sales cannot edit content', async () => {
  for (const p of ['/api/v1/admin/users', '/api/v1/admin/enquiries', '/api/v1/admin/settings', '/api/v1/admin/audit-logs']) eq((await editor.req('GET', p)).status, 403, 'editor ' + p);
  for (const p of ['/api/v1/admin/services', '/api/v1/admin/projects', '/api/v1/admin/users', '/api/v1/admin/media']) eq((await sales.req('GET', p)).status, 403, 'sales ' + p);
  eq((await sales.req('POST', '/api/v1/admin/services', { json: { name: 'Nope Service' } })).status, 403);
  eq((await sales.req('GET', '/api/v1/admin/enquiries')).status, 200); eq((await editor.req('GET', '/api/v1/admin/services')).status, 200);
});
test('last active super admin cannot be deactivated or demoted', async () => {
  const me = admin.meId || (await admin.req('GET', '/api/v1/admin/auth/me')).json.data.user.id;
  eq((await admin.req('PATCH', '/api/v1/admin/users/' + me, { json: { is_active: false } })).status, 409);
  eq((await admin.req('PATCH', '/api/v1/admin/users/' + me, { json: { role: 'sales' } })).status, 409);
});
test('deactivating a user ends their session immediately', async () => {
  const list = (await admin.req('GET', '/api/v1/admin/users')).json.data; const sallyId = list.find((u) => u.email === 's@example.com').id;
  eq((await sales.req('GET', '/api/v1/admin/auth/me')).status, 200);
  eq((await admin.req('PATCH', '/api/v1/admin/users/' + sallyId, { json: { is_active: false } })).status, 200);
  eq((await sales.req('GET', '/api/v1/admin/auth/me')).status, 401);
  eq((await admin.req('PATCH', '/api/v1/admin/users/' + sallyId, { json: { is_active: true, can_export: false } })).status, 200); eq((await sales.login('s@example.com', 'sales-pass-12345')).status, 200);
});

/* ===================== CONTENT CRUD ===================== */
let svcId;
test('service: draft saves with minimal fields; publishing incomplete content is blocked (UAC-13)', async () => {
  const c = await editor.req('POST', '/api/v1/admin/services', { json: { name: 'Managed Hosting' } }); eq(c.status, 201); svcId = c.json.data.id; eq(c.json.data.slug, 'managed-hosting'); eq(c.json.data.status, 'draft');
  eq((await anon.req('GET', '/api/v1/services/managed-hosting')).status, 404, 'draft leaked (UAC-05)');
  const p = await editor.req('PATCH', '/api/v1/admin/services/' + svcId, { json: { status: 'published' } }); eq(p.status, 422); ok(p.json.fieldErrors.short_description && p.json.fieldErrors.body, 'missing fields listed');
});
test('service: valid publish goes live; edit reflects; archive hides', async () => {
  const p = await editor.req('PATCH', '/api/v1/admin/services/' + svcId, { json: { short_description: 'Reliable managed hosting with monitoring, backups and updates handled for you.', body: 'We host and look after your applications so your team can focus on the product itself.', status: 'published', deliverables: ['Hosting', 'Monitoring'] } });
  eq(p.status, 200); ok(p.json.data.published_at, 'published_at set');
  eq((await anon.req('GET', '/api/v1/services/managed-hosting')).status, 200);
  eq((await editor.req('PATCH', '/api/v1/admin/services/' + svcId, { json: { headline: 'Hosting that just runs' } })).status, 200);
  eq((await anon.req('GET', '/api/v1/services/managed-hosting')).json.data.headline, 'Hosting that just runs');
  eq((await editor.req('PATCH', '/api/v1/admin/services/' + svcId, { json: { status: 'archived' } })).status, 200);
  eq((await anon.req('GET', '/api/v1/services/managed-hosting')).status, 404);
});
test('slugs: duplicate auto-slug gets a suffix; manual duplicate is rejected; bad slug rejected', async () => {
  const a = await editor.req('POST', '/api/v1/admin/services', { json: { name: 'Managed Hosting' } }); eq(a.json.data.slug, 'managed-hosting-2');
  const b = await editor.req('POST', '/api/v1/admin/services', { json: { name: 'Another One', slug: 'managed-hosting' } }); eq(b.status, 422); ok(b.json.fieldErrors.slug);
  eq((await editor.req('POST', '/api/v1/admin/services', { json: { name: 'Third One', slug: 'Bad Slug!' } })).status, 422);
  await admin.req('DELETE', '/api/v1/admin/services/' + a.json.data.id);
});
test('mass assignment: unknown / protected fields are ignored', async () => {
  const c = await editor.req('POST', '/api/v1/admin/services', { json: { name: 'Mass Assign Test', id: 'evil', created_by: 'evil', published_at: '2000-01-01', role: 'super_admin' } });
  eq(c.status, 201); ok(c.json.data.id !== 'evil' && c.json.data.created_by !== 'evil' && !('role' in c.json.data) && !c.json.data.published_at, 'protected fields were accepted');
  await admin.req('DELETE', '/api/v1/admin/services/' + c.json.data.id);
});
test('delete rules: editor may delete drafts only; super admin may delete anything', async () => {
  const d = await editor.req('POST', '/api/v1/admin/faqs', { json: { question: 'Is this a draft?', answer: 'Yes it is a draft FAQ.' } }); eq(d.status, 201);
  eq((await editor.req('DELETE', '/api/v1/admin/faqs/' + d.json.data.id)).status, 200);
  const p = await editor.req('POST', '/api/v1/admin/faqs', { json: { question: 'Is this published?', answer: 'Yes it is published.', status: 'published' } });
  eq((await editor.req('DELETE', '/api/v1/admin/faqs/' + p.json.data.id)).status, 403); eq((await admin.req('DELETE', '/api/v1/admin/faqs/' + p.json.data.id)).status, 200);
  eq((await admin.req('DELETE', '/api/v1/admin/faqs/not-a-real-id')).status, 404);
});
test('list: search, status filter, pagination are server-side and bounded', async () => {
  const all = await admin.req('GET', '/api/v1/admin/services?limit=3&page=2'); eq(all.json.meta.limit, 3); eq(all.json.data.length, 3); ok(all.json.meta.total >= 10);
  eq((await admin.req('GET', '/api/v1/admin/services?q=cyber')).json.data.every((s) => /cyber/i.test(s.name + s.short_description)), true);
  eq((await admin.req('GET', '/api/v1/admin/services?limit=100000')).json.meta.limit, 100);
  eq((await admin.req('GET', '/api/v1/admin/services?status=draft')).json.data.every((s) => s.status === 'draft'), true);
});

/* ===================== PROJECTS ===================== */
let projId;
test('projects: type resolved from service, max 4 images, https-only link, safe image URLs', async () => {
  const img = (n) => ({ url: 'https://images.unsplash.com/photo-1614064641938-3bbee52942c7?w=' + n, alt: 'pic ' + n });
  const base = { title: 'Fintech Pentest', service_slug: 'bug-bounty', summary: 'A scoped security assessment of a payments application with prioritised findings.', images: [img(1), img(2), img(3), img(4)], link_url: 'https://example.com/case', link_label: 'View project', year: 2026, tags: ['security'], featured: true };
  eq((await editor.req('POST', '/api/v1/admin/projects', { json: Object.assign({}, base, { images: [img(1), img(2), img(3), img(4), img(5)] }) })).status, 422, '5 images');
  eq((await editor.req('POST', '/api/v1/admin/projects', { json: Object.assign({}, base, { link_url: 'http://example.com' }) })).status, 422, 'http link');
  eq((await editor.req('POST', '/api/v1/admin/projects', { json: Object.assign({}, base, { link_url: 'javascript:alert(1)' }) })).status, 422, 'js link');
  eq((await editor.req('POST', '/api/v1/admin/projects', { json: Object.assign({}, base, { images: [{ url: 'javascript:alert(1)', alt: 'x' }] }) })).status, 422, 'js image');
  eq((await editor.req('POST', '/api/v1/admin/projects', { json: Object.assign({}, base, { images: [{ url: 'data:text/html;base64,AAAA', alt: 'x' }] }) })).status, 422, 'data image');
  eq((await editor.req('POST', '/api/v1/admin/projects', { json: Object.assign({}, base, { service_slug: 'no-such-service' }) })).status, 422, 'bad type');
  const c = await editor.req('POST', '/api/v1/admin/projects', { json: Object.assign({}, base, { status: 'published' }) }); eq(c.status, 201); projId = c.json.data.id;
  eq(c.json.data.project_type, 'Bug Bounty & Vulnerability Research'); eq(c.json.data.is_sample, false); eq(c.json.data.images.length, 4);
  const pub = await anon.req('GET', '/api/v1/projects/' + c.json.data.slug); eq(pub.status, 200); eq(pub.json.data.link_url, 'https://example.com/case');
});
test('projects: "Other" requires a custom label; publishing needs summary + image', async () => {
  eq((await editor.req('POST', '/api/v1/admin/projects', { json: { title: 'Custom Thing', service_slug: 'other' } })).status, 422);
  const c = await editor.req('POST', '/api/v1/admin/projects', { json: { title: 'Custom Thing', service_slug: 'other', project_type: 'Hardware integration' } }); eq(c.status, 201); eq(c.json.data.project_type, 'Hardware integration');
  eq((await editor.req('PATCH', '/api/v1/admin/projects/' + c.json.data.id, { json: { status: 'published' } })).status, 422);
  await editor.req('DELETE', '/api/v1/admin/projects/' + c.json.data.id);
});
test('projects: unpublish hides it from the public API', async () => {
  eq((await editor.req('PATCH', '/api/v1/admin/projects/' + projId, { json: { status: 'draft' } })).status, 200);
  eq((await anon.req('GET', '/api/v1/projects')).json.data.some((p) => p.id === projId), false);
});

/* ===================== XSS / SAFE CONTENT ===================== */
test('script content is stored as inert text and never executed server-side (escaped on render)', async () => {
  const c = await editor.req('POST', '/api/v1/admin/articles', { json: { title: '<script>alert(1)</script> Title', excerpt: 'An excerpt long enough to satisfy the minimum length requirement here.', body: 'x'.repeat(120) + '<img src=x onerror=alert(1)>', status: 'published' } });
  eq(c.status, 201); const r = await anon.req('GET', '/api/v1/articles/' + c.json.data.slug); ok(r.json.data.body.includes('<img'), 'stored as text'); eq(r.headers.get('content-type').split(';')[0], 'application/json');
  const page = await anon.req('GET', '/insights/' + c.json.data.slug); ok(!page.text.includes('<script>alert(1)</script>'), 'title injected into HTML'); ok(!/<img src=x/.test(page.text), 'body injected into HTML');
  await admin.req('DELETE', '/api/v1/admin/articles/' + c.json.data.id);
});

/* ===================== ENQUIRY INBOX ===================== */
let enqId;
test('inbox: list/filter/search/detail; status+assignment audited as events; notes stay internal', async () => {
  const l = await sales.req('GET', '/api/v1/admin/enquiries?status=new'); eq(l.status, 200); ok(l.json.meta.total >= 3); enqId = l.json.data.find((e) => e.email === 'ada@example.com').id;
  ok((await sales.req('GET', '/api/v1/admin/enquiries?q=ada%40example')).json.data.length >= 1);
  const staff = (await sales.req('GET', '/api/v1/admin/options/staff')).json.data; const sallyId = staff.find((s) => s.label === 'Sally Sales').value;
  eq((await sales.req('PATCH', '/api/v1/admin/enquiries/' + enqId, { json: { status: 'bogus' } })).status, 422);
  eq((await sales.req('PATCH', '/api/v1/admin/enquiries/' + enqId, { json: { status: 'qualified', assigned_to: sallyId } })).status, 200);
  eq((await sales.req('POST', '/api/v1/admin/enquiries/' + enqId + '/notes', { json: { note: 'Called, wants a proposal.' } })).status, 201);
  eq((await sales.req('POST', '/api/v1/admin/enquiries/' + enqId + '/notes', { json: { note: '' } })).status, 422);
  const d = (await sales.req('GET', '/api/v1/admin/enquiries/' + enqId)).json.data; eq(d.status, 'qualified'); eq(d.assigned_name, 'Sally Sales'); eq(d.notes.length, 1); ok(d.events.length >= 2, 'events');
  eq((await sales.req('PATCH', '/api/v1/admin/enquiries/' + enqId, { json: { assigned_to: admin.csrf } })).status, 422, 'bogus assignee');
  eq((await sales.req('PATCH', '/api/v1/admin/enquiries/' + enqId, { json: { status: 'won' } })).status, 200); ok((await sales.req('GET', '/api/v1/admin/enquiries/' + enqId)).json.data.closed_at, 'closed_at');
  ok(!JSON.stringify((await anon.req('GET', '/api/v1/services')).json).includes('Called, wants'), 'note leaked publicly');
});
test('export: super admin only by default; formulas are neutralised (CSV injection)', async () => {
  eq((await sales.req('GET', '/api/v1/admin/enquiries-export')).status, 403);
  await anon.req('POST', '/api/v1/enquiries', { json: goodEnquiry({ fullName: '=HYPERLINK("http://evil","x")', email: 'csv@example.com' }) }).catch(() => {});
  await getStore().insert('enquiries', { reference_code: 'XB-CSVTEST1', full_name: '=cmd|"/c calc"!A1', email: 'csv2@example.com', service_label: 'Other / Not sure', project_summary: '@SUM(1+1) is a long enough summary', privacy_notice_version: '1', status: 'new', email_status: 'skipped', email_attempts: 0 });
  const r = await admin.req('GET', '/api/v1/admin/enquiries-export'); eq(r.status, 200); ok(/text\/csv/.test(r.headers.get('content-type'))); ok(r.text.includes('"\'=cmd|'), 'formula not neutralised'); ok(r.text.includes('"\'@SUM'), '@ not neutralised'); ok(!/(^|,)"=cmd/.test(r.text));
  const id = (await admin.req('GET', '/api/v1/admin/users')).json.data.find((u) => u.email === 's@example.com').id;
  eq((await admin.req('PATCH', '/api/v1/admin/users/' + id, { json: { can_export: true } })).status, 200); eq((await sales.req('GET', '/api/v1/admin/enquiries-export')).status, 200);
});
test('only super admin can delete an enquiry (data-deletion requests)', async () => {
  const row = await getStore().findOne('enquiries', [['reference_code', 'eq', 'XB-CSVTEST1']]);
  eq((await sales.req('DELETE', '/api/v1/admin/enquiries/' + row.id)).status, 403); eq((await admin.req('DELETE', '/api/v1/admin/enquiries/' + row.id)).status, 200);
});

/* ===================== UPLOADS ===================== */
let mediaId;
test('upload: real PNG accepted and served; content type from bytes, not header', async () => {
  const r = await editor.req('POST', '/api/v1/admin/media?filename=my%20pic.png&alt=Logo', { body: PNG, headers: { 'content-type': 'image/png' } }); eq(r.status, 201); mediaId = r.json.data.id;
  ok(/^\/uploads\/[0-9a-f-]{36}\.png$/.test(r.json.data.url), 'url ' + r.json.data.url); eq(r.json.data.mime, 'image/png');
  const g = await anon.req('GET', r.json.data.url); eq(g.status, 200); eq(g.headers.get('content-type'), 'image/png'); eq(g.headers.get('x-content-type-options'), 'nosniff');
});
test('upload: SVG / HTML / script disguised as image, and oversize, are rejected', async () => {
  eq((await editor.req('POST', '/api/v1/admin/media', { body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'), headers: { 'content-type': 'image/svg+xml' } })).status, 422);
  eq((await editor.req('POST', '/api/v1/admin/media', { body: Buffer.from('<html><script>alert(1)</script></html>'.padEnd(64, ' ')), headers: { 'content-type': 'image/png' } })).status, 422, 'html as png');
  eq((await editor.req('POST', '/api/v1/admin/media', { body: Buffer.alloc(6 * 1024 * 1024, 1), headers: { 'content-type': 'image/png' } })).status, 413);
  eq((await anon.req('POST', '/api/v1/admin/media', { body: PNG, headers: { 'content-type': 'image/png' } })).status, 401);
});
test('upload: delete removes the file', async () => {
  const m = (await editor.req('GET', '/api/v1/admin/media')).json.data[0]; eq((await editor.req('DELETE', '/api/v1/admin/media/' + m.id)).status, 200); eq((await anon.req('GET', m.url)).status, 404);
});

/* ===================== SETTINGS / META / DASHBOARD / AUDIT ===================== */
test('settings: super admin saves; public site exposes only safe fields', async () => {
  eq((await editor.req('PUT', '/api/v1/admin/settings', { json: { company_name: 'x' } })).status, 403);
  eq((await admin.req('PUT', '/api/v1/admin/settings', { json: { company_name: 'XIX BASE', email: 'hello@xixbase.com', phone: '+234 800 000 0000', notify_emails: ['a@xixbase.com'], socials: { linkedin: 'https://linkedin.com/company/xixbase' } } })).status, 200);
  eq((await admin.req('PUT', '/api/v1/admin/settings', { json: { socials: { linkedin: 'javascript:alert(1)' } } })).status, 422);
  eq((await admin.req('PUT', '/api/v1/admin/settings', { json: { email: 'not-an-email' } })).status, 422);
  const pub = (await anon.req('GET', '/api/v1/site')).json.data; eq(pub.email, 'hello@xixbase.com'); ok(!('notify_emails' in pub), 'notify_emails leaked');
});
test('cross-origin: admin writes accepted from the configured frontend origin only', async () => {
  const bad = await editor.req('DELETE', '/api/v1/admin/media/00000000-0000-0000-0000-000000000000', { headers: { origin: 'https://evil.example' } }); eq(bad.status, 403, 'evil origin');
  const good = await editor.req('DELETE', '/api/v1/admin/media/00000000-0000-0000-0000-000000000000', { headers: { origin: 'http://localhost:0' } }); ok(good.status !== 403, 'frontend origin blocked: ' + good.status);
});

test('meta + dashboard respond per role', async () => {
  const m = await admin.req('GET', '/api/v1/admin/meta'); eq(m.status, 200); ok(m.json.data.resources.projects.fields.images.maxItems === 4);
  const d = await admin.req('GET', '/api/v1/admin/dashboard'); ok(d.json.data.enquiries && d.json.data.content.projects && d.json.data.recentActivity);
  ok(!(await editor.req('GET', '/api/v1/admin/dashboard')).json.data.enquiries, 'editor sees enquiries counts');
});
test('audit log: records actions with safe metadata (no passwords/tokens/enquiry text)', async () => {
  const a = await admin.req('GET', '/api/v1/admin/audit-logs?limit=100'); eq(a.status, 200); const actions = a.json.data.map((x) => x.action);
  ['auth.login', 'services.create', 'projects.create', 'enquiry.update', 'user.create', 'media.upload', 'settings.update'].forEach((x) => ok(actions.includes(x), 'missing audit action ' + x));
  const blob = JSON.stringify(a.json.data); ok(!blob.includes(PW) && !blob.includes('editor-pass') && !blob.includes('Called, wants') && !blob.includes('booking portal'), 'sensitive data in audit log');
  ok(a.json.data.some((x) => x.action === 'auth.login' && x.outcome === 'failure'), 'failed login not audited');
});
test('change password: needs the current one, ends other sessions', async () => {
  const c = client(); await c.login('e@example.com', 'editor-pass-1234');
  eq((await c.req('POST', '/api/v1/admin/auth/change-password', { json: { current: 'wrong-wrong-1234', next: 'brand-new-password-9' } })).status, 422);
  eq((await c.req('POST', '/api/v1/admin/auth/change-password', { json: { current: 'editor-pass-1234', next: 'short' } })).status, 422);
  eq((await c.req('POST', '/api/v1/admin/auth/change-password', { json: { current: 'editor-pass-1234', next: 'brand-new-password-9' } })).status, 200);
  eq((await editor.req('GET', '/api/v1/admin/auth/me')).status, 401, 'old session still valid'); eq((await c.req('GET', '/api/v1/admin/auth/me')).status, 200);
});
test('logout kills the session server-side', async () => {
  const c = client(); await c.login('boss@example.com', PW); const old = c.cookie; eq((await c.req('POST', '/api/v1/admin/auth/logout')).status, 200);
  const r = await fetch(BASE + '/api/v1/admin/auth/me', { headers: { cookie: old } }); eq(r.status, 401);
});
test('unknown API routes return JSON 404; errors never include stack traces', async () => {
  const r = await anon.req('GET', '/api/v1/nope'); eq(r.status, 404); eq(r.json.error.code, 'NOT_FOUND');
  const bad = await admin.req('PATCH', '/api/v1/admin/services/x', { body: '{bad', headers: { 'content-type': 'application/json' } }); ok(bad.status === 400); ok(!/\bat\b.*\.js:\d+/.test(bad.text));
});

/* ===================== runner ===================== */
(async () => {
  const app = createApp(); const server = await new Promise((res) => { const s = app.listen(0, '127.0.0.1', () => res(s)); });
  BASE = 'http://127.0.0.1:' + server.address().port;
  console.log('XIX BASE end-to-end tests' + (usingShim ? '  (using bundled Express stand-in)' : '  (using real Express)') + '\n');
  for (const [name, fn] of tests) {
    try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; failures.push([name, e]); console.log('  ✗ ' + name + '\n      ' + e.message); }
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  server.close(); fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
})();
