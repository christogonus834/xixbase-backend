'use strict';
/* Supabase (Postgres) store. Uses the SERVICE ROLE key, server-side only.
   All access control is enforced by this API (RLS is enabled with no policies, so the public anon key can read nothing). */
const log = require('../lib/log');

function mapErr(error) {
  const e = new Error(error.message || 'db error');
  e.code = error.code === '23505' ? 'UNIQUE' : error.code;
  const m = /Key \(([^)]+)\)/.exec(error.details || ''); e.column = m ? m[1] : undefined;
  return e;
}

module.exports = function createSupabaseStore({ url, serviceKey }) {
  const { createClient } = require('@supabase/supabase-js'); // lazy: only needed in this mode
  const sb = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const nowIso = () => new Date().toISOString();

  function applyWhere(q, where) {
    for (const [c, op, v] of where || []) {
      switch (op) {
        case 'eq': q = q.eq(c, v); break;
        case 'neq': q = q.neq(c, v); break;
        case 'in': q = q.in(c, v); break;
        case 'gte': q = q.gte(c, v); break;
        case 'gt': q = q.gt(c, v); break;
        case 'lte': q = q.lte(c, v); break;
        case 'lt': q = q.lt(c, v); break;
        case 'null': q = v ? q.is(c, null) : q.not(c, 'is', null); break;
        default: throw new Error('bad op ' + op);
      }
    }
    return q;
  }
  const check = ({ data, error }) => { if (error) throw mapErr(error); return data; };

  return {
    kind: 'supabase', client: sb,
    async list(t, { where, search, order, limit = 50, offset = 0 } = {}) {
      let q = sb.from(t).select('*', { count: 'exact' });
      q = applyWhere(q, where);
      if (search && search.q) {
        const term = search.q.replace(/[,()%*\\"']/g, ' ').trim();
        if (term) q = q.or(search.cols.map((c) => c + '.ilike.%' + term + '%').join(','));
      }
      for (const [c, d] of order || []) q = q.order(c, { ascending: d !== 'desc', nullsFirst: false });
      q = q.range(offset, offset + limit - 1);
      const { data, error, count } = await q;
      if (error) throw mapErr(error);
      return { rows: data || [], count: count || 0 };
    },
    async get(t, id) { return check(await sb.from(t).select('*').eq('id', id).maybeSingle()); },
    async findOne(t, where) { return check(await applyWhere(sb.from(t).select('*'), where).limit(1).maybeSingle()); },
    async count(t, where) {
      const { count, error } = await applyWhere(sb.from(t).select('*', { count: 'exact', head: true }), where);
      if (error) throw mapErr(error); return count || 0;
    },
    async insert(t, row) { return check(await sb.from(t).insert(row).select().single()); },
    async update(t, id, patch) {
      const body = { ...patch }; if (t !== 'sessions') body.updated_at = nowIso();
      return check(await sb.from(t).update(body).eq('id', id).select().maybeSingle());
    },
    async remove(t, id) { const { error, count } = await sb.from(t).delete({ count: 'exact' }).eq('id', id); if (error) throw mapErr(error); return count > 0; },
    async removeWhere(t, where) { const { error, count } = await applyWhere(sb.from(t).delete({ count: 'exact' }), where); if (error) throw mapErr(error); return count || 0; },
    async ping() { const { error } = await sb.from('site_settings').select('key').limit(1); if (error) { log.error('db ping failed', { code: error.code }); return false; } return true; },
  };
};
