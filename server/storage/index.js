'use strict';
/* File storage for admin uploads.  local: ./public/uploads   supabase: public Storage bucket. */
const fs = require('fs');
const path = require('path');
const cfg = require('../config');
const { getStore } = require('../store');

module.exports = {
  async save(buffer, name, mime) {
    if (cfg.store === 'supabase') {
      const sb = getStore().client;
      const { error } = await sb.storage.from(cfg.supabase.bucket).upload(name, buffer, { contentType: mime, upsert: false, cacheControl: '31536000' });
      if (error) throw new Error('storage upload failed: ' + error.message);
      const { data } = sb.storage.from(cfg.supabase.bucket).getPublicUrl(name);
      return { url: data.publicUrl, path: name };
    }
    const dir = cfg.uploadDir;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), buffer);
    return { url: '/uploads/' + name, path: name };
  },
  async remove(p) {
    if (!p || p.includes('/') || p.includes('..')) return;
    if (cfg.store === 'supabase') { await getStore().client.storage.from(cfg.supabase.bucket).remove([p]); return; }
    try { fs.unlinkSync(path.join(cfg.uploadDir, p)); } catch (e) { /* already gone */ }
  },
};
