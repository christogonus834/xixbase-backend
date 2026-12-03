'use strict';
// Tiny structured logger. NEVER pass request bodies or personal data in here.
const REDACT = /(password|token|secret|key|authorization|cookie|email|phone|summary)/i;
function clean(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = Array.isArray(obj) ? [] : {};
  for (const k of Object.keys(obj)) out[k] = REDACT.test(k) ? '[redacted]' : clean(obj[k]);
  return out;
}
function write(level, msg, meta) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...(meta ? clean(meta) : {}) });
  (level === 'error' ? process.stderr : process.stdout).write(line + '\n');
}
module.exports = {
  info: (m, x) => write('info', m, x),
  warn: (m, x) => write('warn', m, x),
  error: (m, x) => write('error', m, x),
  silent: false,
};
