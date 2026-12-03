'use strict';
/* Local JSON-file store: for development and demos without Supabase.
   Implements the exact same interface as store/supabase.js. NOT for production. */
const fs = require('fs');
const path = require('path');
const { uuid } = require('../lib/crypto');

function matches(row, where) {
  return (where || []).every(([c, op, v]) => {
    const x = row[c];
    switch (op) {
      case 'eq': return x === v;
      case 'neq': return x !== v;
      case 'in': return v.includes(x);
      case 'gte': return x !== null && x !== undefined && x >= v;
      case 'gt': return x !== null && x !== undefined && x > v;
      case 'lte': return x !== null && x !== undefined && x <= v;
      case 'lt': return x !== null && x !== undefined && x < v;
      case 'null': return v ? (x === null || x === undefined) : (x !== null && x !== undefined);
      default: throw new Error('bad op ' + op);
    }
  });
}
function cmp(a, b) { if (a === b) return 0; if (a === null || a === undefined) return 1; if (b === null || b === undefined) return -1; return a < b ? -1 : 1; }

module.exports = function createLocalStore(dir) {
  const file = path.join(dir, 'db.json');
  let db = {};
  try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { db = {}; }
  const save = () => {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, file);
  };
  const tbl = (t) => (db[t] = db[t] || []);
  const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
  const now = () => new Date().toISOString();
  const UNIQUE = { admin_users: ['email'], services: ['slug'], projects: ['slug'], products: ['slug'], articles: ['slug'], enquiries: ['reference_code'], site_settings: ['key'], sessions: ['token_hash'] };

  return {
    kind: 'local',
    async list(t, { where, search, order, limit = 50, offset = 0 } = {}) {
      let rows = tbl(t).filter((r) => matches(r, where));
      if (search && search.q) {
        const q = search.q.toLowerCase();
        rows = rows.filter((r) => search.cols.some((c) => String(r[c] === null || r[c] === undefined ? '' : r[c]).toLowerCase().includes(q)));
      }
      const count = rows.length;
      if (order && order.length) rows = rows.slice().sort((a, b) => { for (const [c, d] of order) { const r = cmp(a[c], b[c]); if (r) return d === 'desc' ? -r : r; } return 0; });
      return { rows: clone(rows.slice(offset, offset + limit)), count };
    },
    async get(t, id) { return clone(tbl(t).find((r) => r.id === id) || null); },
    async findOne(t, where) { return clone(tbl(t).find((r) => matches(r, where)) || null); },
    async count(t, where) { return tbl(t).filter((r) => matches(r, where)).length; },
    async insert(t, row) {
      const r = { id: uuid(), created_at: now(), ...clone(row) };
      if (t !== 'audit_logs' && t !== 'enquiry_notes' && t !== 'enquiry_events' && t !== 'sessions' && t !== 'media') r.updated_at = r.updated_at || r.created_at;
      for (const u of UNIQUE[t] || []) if (tbl(t).some((x) => x[u] === r[u] && r[u] !== undefined && r[u] !== null)) { const e = new Error('duplicate'); e.code = 'UNIQUE'; e.column = u; throw e; }
      tbl(t).push(r); save(); return clone(r);
    },
    async update(t, id, patch) {
      const r = tbl(t).find((x) => x.id === id); if (!r) return null;
      for (const u of UNIQUE[t] || []) if (patch[u] !== undefined && tbl(t).some((x) => x !== r && x[u] === patch[u])) { const e = new Error('duplicate'); e.code = 'UNIQUE'; e.column = u; throw e; }
      Object.assign(r, clone(patch)); if ('updated_at' in r || t !== 'sessions') r.updated_at = now();
      save(); return clone(r);
    },
    async remove(t, id) { const i = tbl(t).findIndex((x) => x.id === id); if (i < 0) return false; tbl(t).splice(i, 1); save(); return true; },
    async removeWhere(t, where) { const before = tbl(t).length; db[t] = tbl(t).filter((r) => !matches(r, where)); save(); return before - db[t].length; },
    async ping() { return true; },
  };
};
