'use strict';
/* npm run seed  — idempotent. Creates the first super admin (from ADMIN_EMAIL / ADMIN_PASSWORD) and loads the starter content
   (services, sample projects, sample articles, FAQs, site settings). Existing records are never overwritten. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const cfg = require('../server/config');
const { getStore } = require('../server/store');
const { hashPassword } = require('../server/lib/crypto');

const JS = path.join(cfg.root, 'seed-data');
const ctx = { window: {} }; vm.createContext(ctx);
['data.js', 'images.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f }));
const W = ctx.window;

async function run() {
  const store = getStore();
  console.log('Store:', store.kind);
  if (!(await store.ping())) throw new Error('Cannot reach the database. Check SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY and that supabase/schema.sql has been run.');

  // --- first admin ---
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase(); const pw = process.env.ADMIN_PASSWORD || '';
  if (email && pw) {
    if (pw.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters.');
    const existing = await store.findOne('admin_users', [['email', 'eq', email]]);
    if (existing && process.env.ADMIN_RESET_PASSWORD === 'true') { await store.update('admin_users', existing.id, { password_hash: await hashPassword(pw), is_active: true, failed_attempts: 0, locked_until: null }); console.log('Admin password RESET and account unlocked:', email, '(remove ADMIN_RESET_PASSWORD now)'); }
    else if (existing) console.log('Admin already exists:', email, '(set ADMIN_RESET_PASSWORD=true to reset its password)');
    else { await store.insert('admin_users', { email, password_hash: await hashPassword(pw), display_name: process.env.ADMIN_NAME || 'Site Admin', role: 'super_admin', is_active: true, can_export: true, failed_attempts: 0 }); console.log('Created super admin:', email); }
  } else console.log('Skipping admin creation (set ADMIN_EMAIL and ADMIN_PASSWORD in .env to create one).');

  const now = new Date().toISOString();
  async function add(table, row) { if (await store.findOne(table, [['slug', 'eq', row.slug]])) return false; await store.insert(table, row); return true; }
  let n = 0;
  for (const [i, s] of W.SERVICES.entries()) n += await add('services', { name: s.name, slug: s.slug, short_description: s.short, headline: s.headline, body: s.body, problems: s.problems, deliverables: s.deliverables, process_steps: s.process, faqs: s.faqs.map(([q, a]) => ({ q, a })), icon: s.icon, image_url: W.imgFor(s.image, 1200), image_alt: '', status: 'published', sort_order: (i + 1) * 10, published_at: now });
  console.log('services added:', n); n = 0;
  for (const [i, p] of W.PROJECTS.entries()) n += await add('projects', { title: p.title, slug: p.slug, service_slug: p.service_slug, project_type: p.project_type, summary: p.summary, description: p.description, images: p.images, link_url: p.link_url || null, link_label: p.link_label || null, year: p.year, tags: p.tags, is_sample: true, featured: !!p.featured, status: 'published', sort_order: (i + 1) * 10, published_at: now });
  console.log('projects added:', n); n = 0;
  for (const a of W.ARTICLES) n += await add('articles', { title: a.title, slug: a.slug, excerpt: a.excerpt, body: a.body.join('\n\n'), author_name: a.author, category: a.category, tags: [], image_url: W.imgFor(a.image, 1200), image_alt: '', is_sample: true, status: 'published', sort_order: 0, published_at: now });
  console.log('articles added:', n);
  if (!(await store.count('faqs', []))) { for (const [i, f] of W.GENERAL_FAQS.entries()) await store.insert('faqs', { question: f[0], answer: f[1], status: 'published', sort_order: (i + 1) * 10, published_at: now }); console.log('faqs added:', W.GENERAL_FAQS.length); }
  if (!(await store.findOne('site_settings', [['key', 'eq', 'site']]))) {
    const notify = (process.env.NOTIFY_EMAILS || '').split(',').map((s) => s.trim()).filter(Boolean);
    await store.insert('site_settings', { key: 'site', value: { company_name: 'XIX BASE', tagline: 'Software, security and design — built to last.', cta_label: 'Discuss a Project', socials: {}, notify_emails: notify } });
    console.log('site settings created — add your verified contact details in Admin > Settings');
  }
  console.log('Done.');
}

module.exports = { run };
if (require.main === module) run().catch((e) => { console.error('Seed failed:', e.message); process.exit(1); });
