'use strict';
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const N = 16384, R = 8, P = 1, KEYLEN = 64;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}
async function verifyPassword(password, stored) {
  try {
    const [alg, n, r, p, salt, key] = String(stored).split('$');
    if (alg !== 'scrypt') return false;
    const expected = Buffer.from(key, 'base64');
    const got = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, { N: +n, r: +r, p: +p });
    return crypto.timingSafeEqual(got, expected);
  } catch (e) { return false; }
}
let dummy;
// Used so that unknown-email logins take as long as real ones (no user enumeration by timing)
async function dummyVerify(password) {
  dummy = dummy || (await hashPassword('dummy-password-for-timing'));
  await verifyPassword(password, dummy);
  return false;
}
const token = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const hmac = (secret, s) => crypto.createHmac('sha256', secret).update(String(s)).digest('hex');
function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
// Unambiguous alphabet (no 0/O/1/I/L)
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function referenceCode() {
  const b = crypto.randomBytes(8);
  let s = ''; for (let i = 0; i < 8; i++) s += ALPHA[b[i] % ALPHA.length];
  return 'XB-' + s;
}
const uuid = () => crypto.randomUUID();
module.exports = { hashPassword, verifyPassword, dummyVerify, token, sha256, hmac, safeEqual, referenceCode, uuid };
