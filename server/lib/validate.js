'use strict';
/* Small, dependency-free schema validator.
   - Unknown keys are DROPPED (mass-assignment protection).
   - "min" / "publishRequired" only bite when ctx.strict (i.e. when publishing); "required" always does.
   - Strings are stripped of control characters and trimmed. Output encoding is the renderer's job. */

const CTRL_LINE = /[\u0000-\u001F\u007F]/g;          // single-line strings: drop all control chars (incl. newlines)
const CTRL_TEXT = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g; // multi-line: keep \n \r \t

const isStr = (v) => typeof v === 'string';
const clean = (v, multiline) => String(v).replace(multiline ? CTRL_TEXT : CTRL_LINE, '').replace(/\r\n?/g, '\n').trim();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isSafeUrl(v, { allowPath } = {}) {
  if (allowPath && /^\/(?!\/)[A-Za-z0-9_\-./%]*$/.test(v) && !v.includes('..')) return true;
  try { const u = new URL(v); return u.protocol === 'https:' && !!u.hostname; } catch (e) { return false; }
}

function field(name, spec, raw, ctx, errors) {
  const label = spec.label || name;
  const empty = raw === undefined || raw === null || (isStr(raw) && raw.trim() === '');
  if (empty) {
    if (spec.required || (ctx.strict && spec.publishRequired)) { errors[name] = label + ' is required.'; return undefined; }
    if (spec.default !== undefined) return spec.default;
    if (spec.type === 'stringList' || spec.type === 'qaList' || spec.type === 'imageList' || spec.type === 'emailList') return [];
    if (spec.type === 'bool') return false;
    return null;
  }
  switch (spec.type) {
    case 'string': case 'text': {
      if (!isStr(raw)) { errors[name] = label + ' must be text.'; return; }
      const v = clean(raw, spec.type === 'text');
      if (spec.max && v.length > spec.max) { errors[name] = label + ' must be at most ' + spec.max + ' characters.'; return; }
      const min = spec.min && (ctx.strict || spec.required) ? spec.min : 0;
      if (min && v.length < min) { errors[name] = label + ' must be at least ' + min + ' characters.'; return; }
      if (spec.pattern && !spec.pattern.test(v)) { errors[name] = spec.patternMsg || label + ' is not valid.'; return; }
      return v;
    }
    case 'slug': {
      const v = isStr(raw) ? raw.trim().toLowerCase() : '';
      if (!SLUG.test(v) || v.length < 2 || v.length > (spec.max || 120)) { errors[name] = 'Use lowercase letters, numbers and single hyphens only.'; return; }
      return v;
    }
    case 'email': {
      const v = isStr(raw) ? clean(raw) : '';
      if (v.length > 254 || !EMAIL.test(v)) { errors[name] = 'Enter a valid email address.'; return; }
      return v;
    }
    case 'int': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isInteger(n) || (spec.min !== undefined && n < spec.min) || (spec.max !== undefined && n > spec.max)) { errors[name] = label + ' must be a whole number' + (spec.min !== undefined ? ' between ' + spec.min + ' and ' + spec.max : '') + '.'; return; }
      return n;
    }
    case 'bool': {
      if (raw === true || raw === 'true' || raw === 1) return true;
      if (raw === false || raw === 'false' || raw === 0) return false;
      errors[name] = label + ' must be true or false.'; return;
    }
    case 'enum': {
      if (!spec.values.includes(raw)) { errors[name] = label + ' must be one of: ' + spec.values.join(', ') + '.'; return; }
      return raw;
    }
    case 'url': case 'image': {
      const v = isStr(raw) ? clean(raw) : '';
      if (v.length > 600 || !isSafeUrl(v, { allowPath: spec.type === 'image' || spec.allowPath })) { errors[name] = label + ' must be a secure (https) link' + (spec.type === 'image' ? ' or an uploaded file' : '') + '.'; return; }
      return v;
    }
    case 'stringList': {
      if (!Array.isArray(raw)) { errors[name] = label + ' must be a list.'; return; }
      const out = raw.filter(isStr).map((s) => clean(s)).filter(Boolean);
      if (spec.maxItems && out.length > spec.maxItems) { errors[name] = label + ': at most ' + spec.maxItems + ' items.'; return; }
      if (out.some((s) => s.length > (spec.itemMax || 200))) { errors[name] = label + ': each item must be at most ' + (spec.itemMax || 200) + ' characters.'; return; }
      return out;
    }
    case 'emailList': {
      if (!Array.isArray(raw)) { errors[name] = label + ' must be a list.'; return; }
      const out = raw.filter(isStr).map((s) => clean(s)).filter(Boolean);
      if (out.length > (spec.maxItems || 10) || out.some((s) => !EMAIL.test(s) || s.length > 254)) { errors[name] = label + ' must contain valid email addresses.'; return; }
      return out;
    }
    case 'qaList': {
      if (!Array.isArray(raw)) { errors[name] = label + ' must be a list.'; return; }
      const out = [];
      for (const it of raw) {
        if (!it || !isStr(it.q) || !isStr(it.a)) continue;
        const q = clean(it.q), a = clean(it.a, true);
        if (!q && !a) continue;
        if (!q || !a || q.length > 200 || a.length > 1500) { errors[name] = label + ': each item needs a question (≤200) and an answer (≤1500).'; return; }
        out.push({ q, a });
      }
      if (spec.maxItems && out.length > spec.maxItems) { errors[name] = label + ': at most ' + spec.maxItems + ' items.'; return; }
      return out;
    }
    case 'imageList': {
      if (!Array.isArray(raw)) { errors[name] = label + ' must be a list.'; return; }
      const out = [];
      for (const it of raw) {
        if (!it || !isStr(it.url) || !it.url.trim()) continue;
        const url = clean(it.url); const alt = isStr(it.alt) ? clean(it.alt) : '';
        if (!isSafeUrl(url, { allowPath: true }) || url.length > 600) { errors[name] = label + ': every image must be an https link or an uploaded file.'; return; }
        if (alt.length > 200) { errors[name] = label + ': alt text is limited to 200 characters.'; return; }
        out.push({ url, alt });
      }
      if (spec.maxItems && out.length > spec.maxItems) { errors[name] = label + ': at most ' + spec.maxItems + ' images.'; return; }
      return out;
    }
    case 'object': {
      if (typeof raw !== 'object' || Array.isArray(raw)) { errors[name] = label + ' is invalid.'; return; }
      const sub = validate(spec.fields, raw, { ...ctx, partial: false });
      if (Object.keys(sub.errors).length) { for (const k of Object.keys(sub.errors)) errors[name + '.' + k] = sub.errors[k]; return; }
      return sub.value;
    }
    default:
      errors[name] = 'Unsupported field type.'; return;
  }
}

/* validate(spec, input, {partial, strict}) -> { value, errors }
   partial: only validate keys present in input (PATCH).  strict: apply publish-time minimums. */
function validate(spec, input, ctx = {}) {
  const errors = {}; const value = {};
  const src = input && typeof input === 'object' ? input : {};
  for (const name of Object.keys(spec)) {
    if (ctx.partial && !(name in src)) continue;
    const v = field(name, spec[name], src[name], ctx, errors);
    if (v !== undefined) value[name] = v;
  }
  return { value, errors };
}

module.exports = { validate, isSafeUrl, clean, SLUG, EMAIL };
