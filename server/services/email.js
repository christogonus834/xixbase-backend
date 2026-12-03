'use strict';
/* Brevo transactional email (https://developers.brevo.com/reference/sendtransacemail).
   The API key lives ONLY in server env vars. If it is not set, sending is skipped (and reported as "skipped"). */
const cfg = require('../config');
const log = require('../lib/log');
const { escHtml } = require('../lib/sanitize');

const ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function send({ to, subject, html, text, replyTo, tags }) {
  const b = cfg.brevo;
  if (!b.apiKey || !b.senderEmail) return { status: 'skipped' };
  if (!to || !to.length) return { status: 'skipped' };
  const payload = { sender: { email: b.senderEmail, name: b.senderName }, to, subject, htmlContent: html, textContent: text };
  if (replyTo) payload.replyTo = replyTo;
  if (tags) payload.tags = tags;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'api-key': b.apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) { const j = await res.json().catch(() => ({})); return { status: 'sent', id: j.messageId }; }
      lastErr = new Error('brevo http ' + res.status);
      if (res.status !== 429 && res.status < 500) break; // 4xx (bad key/sender/payload): retrying won't help
    } catch (e) { lastErr = e; }
    await sleep(attempt * 800);
  }
  log.error('brevo send failed', { reason: lastErr && lastErr.message });
  return { status: 'failed' };
}

const shell = (inner) => '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;color:#2d2d2d"><div style="background:#171717;padding:18px 24px"><b style="color:#F47A20;font-size:20px">XIX BASE</b></div><div style="padding:24px;border:1px solid #e5e7eb;border-top:0">' + inner + '</div></div>';
const row = (k, v) => '<tr><td style="padding:6px 12px 6px 0;color:#6b7280;vertical-align:top;white-space:nowrap">' + escHtml(k) + '</td><td style="padding:6px 0">' + escHtml(v || '—').replace(/\n/g, '<br>') + '</td></tr>';

function staffNotification(e) {
  const inbox = cfg.siteUrl + '/admin/#/enquiries/' + e.id;
  return {
    subject: 'New enquiry ' + e.reference_code + ' — ' + e.service_label,
    html: shell('<h2 style="margin:0 0 12px">New website enquiry</h2><table style="font-size:14px;border-collapse:collapse">' +
      row('Reference', e.reference_code) + row('Name', e.full_name) + row('Email', e.email) + row('Organization', e.organization) + row('Phone', e.phone) +
      row('Service', e.service_label) + row('Budget', e.budget_range) + row('Timeline', e.desired_timeline) + row('Prefers', e.preferred_contact_method) +
      row('Summary', e.project_summary) + '</table><p style="margin-top:20px"><a href="' + escHtml(inbox) + '" style="background:#F47A20;color:#111;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:bold">Open in admin</a></p>'),
    text: 'New enquiry ' + e.reference_code + '\nName: ' + e.full_name + '\nEmail: ' + e.email + '\nService: ' + e.service_label + '\n\n' + e.project_summary + '\n\n' + inbox,
  };
}
function visitorConfirmation(e) {
  return {
    subject: 'We received your enquiry (' + e.reference_code + ')',
    html: shell('<h2 style="margin:0 0 12px">Thanks, ' + escHtml(e.full_name.split(' ')[0]) + '.</h2><p>We have received your enquiry about <b>' + escHtml(e.service_label) + '</b>.</p><p>Your reference: <b style="letter-spacing:1px">' + escHtml(e.reference_code) + '</b></p><p style="color:#6b7280;font-size:13px">This email confirms receipt only. Please do not reply with passwords, keys or other sensitive information.</p>'),
    text: 'Thanks ' + e.full_name + '. We received your enquiry about ' + e.service_label + '. Reference: ' + e.reference_code + '. This confirms receipt only; please do not send passwords or keys by email.',
  };
}
module.exports = { send, staffNotification, visitorConfirmation };
