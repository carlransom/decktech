'use strict';
/* Shared admin-key + origin checks for DeckTech Analytics / Email Capture. */
const crypto = require('crypto');

function keyOk(given) {
  const want = process.env.ANALYTICS_ADMIN_KEY || '';
  if (!want || !given) return false;
  const a = Buffer.from(String(given)), b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function adminKeyFrom(req) {
  return req.headers && (req.headers['x-admin-key'] || req.headers['X-Admin-Key']);
}
function originAllowed(req) {
  const allowed = (process.env.ANALYTICS_ALLOWED_ORIGINS || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const origin = (req.headers && (req.headers.origin || req.headers.Origin)) || '';
  return !allowed.length || !origin || allowed.includes(origin);
}
module.exports = { keyOk, adminKeyFrom, originAllowed };
