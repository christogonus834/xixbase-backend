'use strict';
const cfg = require('../config');
const log = require('../lib/log');
const { getStore } = require('../store');
const { validate } = require('../lib/validate');
const { bad, ApiError } = require('../lib/http');
const { referenceCode } = require('../lib/crypto');
const { ENQUIRY_INPUT } = require('../schemas');
const email = require('./email');

async function recipients() {
  const s = await getStore().findOne('site_settings', [['key', 'eq', 'site']]);
  const fromSettings = s && s.value && Array.isArray(s.value.notify_emails) ? s.value.notify_emails : [];
  return Array.from(new Set([...fromSettings, ...cfg.brevo.notifyEmails]));
}

/* Sends staff + visitor emails and records the outcome on the enquiry row. Never throws. */
async function deliver(enq) {
  const store = getStore();
  let status = 'skipped';
  try {
    const to = (await recipients()).map((e) => ({ email: e }));
    const n = email.staffNotification(enq);
    const r1 = await email.send({ to, subject: n.subject, html: n.html, text: n.text, replyTo: { email: enq.email, name: enq.full_name }, tags: ['enquiry-staff'] });
    status = r1.status;
    if (cfg.brevo.sendConfirmation && r1.status !== 'failed') {
      const c = email.visitorConfirmation(enq);
      await email.send({ to: [{ email: enq.email, name: enq.full_name }], subject: c.subject, html: c.html, text: c.text, tags: ['enquiry-confirmation'] });
    }
  } catch (e) { status = 'failed'; log.error('enquiry delivery crashed', { reason: e.message }); }
  try { await store.update('enquiries', enq.id, { email_status: status, email_attempts: (enq.email_attempts || 0) + 1 }); } catch (e) { /* non-fatal */ }
  return status;
}

async function create(input, ctx) {
  const { value, errors } = validate(ENQUIRY_INPUT, input, { strict: true });
  if (value.acknowledged !== true && !errors.acknowledged) errors.acknowledged = 'Please acknowledge the Privacy Policy.';
  const store = getStore();

  // Resolve service from the CATALOGUE — never trust a client-supplied label.
  let service = null; let serviceLabel = 'Other / Not sure';
  if (value.serviceSlug && !errors.serviceSlug) {
    if (value.serviceSlug !== 'other') {
      service = await store.findOne('services', [['slug', 'eq', value.serviceSlug], ['status', 'eq', 'published']]);
      if (!service) errors.serviceSlug = 'Choose one of the listed services.'; else serviceLabel = service.name;
    }
  }
  if (Object.keys(errors).length) throw bad(errors);

  // Duplicate-submit guard: same email + same text within 10 minutes returns the original reference.
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const dup = await store.findOne('enquiries', [['email', 'eq', value.email], ['project_summary', 'eq', value.projectSummary], ['created_at', 'gte', since]]);
  if (dup) return { referenceCode: dup.reference_code, duplicate: true };

  let enq;
  for (let i = 0; i < 5 && !enq; i++) {
    try {
      enq = await store.insert('enquiries', {
        reference_code: referenceCode(), full_name: value.fullName, email: value.email, organization: value.organization,
        phone: value.phone, service_id: service ? service.id : null, service_label: serviceLabel,
        project_summary: value.projectSummary, budget_range: value.budgetRange, desired_timeline: value.desiredTimeline,
        preferred_contact_method: value.preferredContactMethod, privacy_notice_version: value.privacyNoticeVersion,
        status: 'new', assigned_to: null, source_path: value.sourcePath, closed_at: null,
        email_status: 'pending', email_attempts: 0,
      });
    } catch (e) { if (e.code !== 'UNIQUE') throw new ApiError(500, 'SERVER_ERROR', 'Could not save your enquiry.'); }
  }
  if (!enq) throw new ApiError(500, 'SERVER_ERROR', 'Could not save your enquiry.');
  setImmediate(() => deliver(enq)); // persisted first; email failures can never lose the enquiry
  return { referenceCode: enq.reference_code };
}

/* Background retry for enquiries whose notification failed/pending (every 5 min, max 5 attempts, last 24h). */
function startRetryLoop() {
  const t = setInterval(async () => {
    try {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { rows } = await getStore().list('enquiries', { where: [['email_status', 'in', ['failed', 'pending']], ['created_at', 'gte', since], ['email_attempts', 'lt', 5]], limit: 20 });
      for (const e of rows) { if (Date.now() - Date.parse(e.created_at) < 120000) continue; await deliver(e); }
    } catch (e) { log.error('retry loop error', { reason: e.message }); }
  }, 5 * 60 * 1000);
  if (t.unref) t.unref();
  return t;
}
module.exports = { create, deliver, startRetryLoop };
