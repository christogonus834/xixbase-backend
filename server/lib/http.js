'use strict';
class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status; this.code = code; this.fields = fields || undefined;
  }
}
const bad = (fields, message) => new ApiError(422, 'VALIDATION_ERROR', message || 'Some fields need attention.', fields);
const notFound = (what) => new ApiError(404, 'NOT_FOUND', (what || 'Resource') + ' not found.');
const forbidden = () => new ApiError(403, 'FORBIDDEN', 'You do not have permission to do that.');
const unauthorized = () => new ApiError(401, 'UNAUTHENTICATED', 'Please sign in.');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const ok = (res, data, extra) => res.json({ success: true, data, ...(extra || {}) });
module.exports = { ApiError, bad, notFound, forbidden, unauthorized, wrap, ok };
