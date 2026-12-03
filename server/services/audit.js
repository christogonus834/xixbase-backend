'use strict';
const { getStore } = require('../store');
const { ipHash } = require('../lib/security');
const log = require('../lib/log');

/* Records privileged actions. metadata must be SAFE: field names / ids / counts only — never passwords, tokens or enquiry contents. */
async function audit(req, { action, resource_type, resource_id = null, outcome = 'success', metadata = {}, actor_id } = {}) {
  try {
    await getStore().insert('audit_logs', {
      actor_id: actor_id !== undefined ? actor_id : (req.user ? req.user.id : null),
      actor_label: req.user ? req.user.display_name : null,
      action, resource_type, resource_id, outcome,
      ip_hash: ipHash(req),
      user_agent_summary: String(req.headers['user-agent'] || '').slice(0, 120),
      metadata,
    });
  } catch (e) { log.error('audit write failed', { code: e.code }); }
}
module.exports = { audit };
