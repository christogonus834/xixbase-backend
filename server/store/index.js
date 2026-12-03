'use strict';
const cfg = require('../config');
let instance;
function getStore() {
  if (instance) return instance;
  instance = cfg.store === 'supabase'
    ? require('./supabase')({ url: cfg.supabase.url, serviceKey: cfg.supabase.serviceKey })
    : require('./local')(cfg.dataDir);
  return instance;
}
module.exports = { getStore, setStore: (s) => { instance = s; } };
