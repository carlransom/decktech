'use strict';
/* Google sign-in (Phase 3) — verify Google ID tokens server-side.
   The dashboard uses Google Identity Services to get an ID token (JWT);
   the API verifies signature (Google JWKS), issuer, audience and expiry
   before trusting the email inside. No client secret is needed for this
   flow — only the public OAuth client ID, set as env GOOGLE_CLIENT_ID.
   Zero dependencies: Node crypto does RS256 + JWK import. */
const crypto = require('crypto');

const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
let jwksCache = { keys: null, fetchedAt: 0 };

function b64urlJson(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

async function fetchJwks(fetchImpl) {
  const now = Date.now();
  if (jwksCache.keys && now - jwksCache.fetchedAt < 3600e3) return jwksCache.keys;
  const doFetch = fetchImpl || globalThis.fetch;
  if (!doFetch) throw new Error('fetch unavailable');
  const res = await doFetch(JWKS_URL);
  if (!res.ok) throw new Error('JWKS fetch failed: ' + res.status);
  const body = await res.json();
  jwksCache = { keys: body.keys || [], fetchedAt: now };
  return jwksCache.keys;
}

/* Returns {email, name, sub} for a valid token, or null. Never throws on
   bad input — an invalid token is just "not signed in". */
async function verifyIdToken(token, opts = {}) {
  try {
    const clientId = opts.clientId || process.env.GOOGLE_CLIENT_ID || '';
    if (!clientId || !token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const header = b64urlJson(parts[0]);
    const payload = b64urlJson(parts[1]);
    if (header.alg !== 'RS256' || !header.kid) return null;
    if (!ISSUERS.includes(payload.iss)) return null;
    if (payload.aud !== clientId) return null;
    const nowSec = Math.floor((opts.now || Date.now()) / 1000);
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (payload.nbf && payload.nbf > nowSec + 60) return null;
    if (payload.email_verified !== true && payload.email_verified !== 'true') return null;
    const email = String(payload.email || '').trim().toLowerCase();
    if (!email) return null;
    const keys = opts.jwks || await fetchJwks(opts.fetchImpl);
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    const ok = crypto.verify(
      'RSA-SHA256',
      Buffer.from(parts[0] + '.' + parts[1]),
      key,
      Buffer.from(parts[2], 'base64url')
    );
    if (!ok) return null;
    return { email, name: String(payload.name || ''), sub: String(payload.sub || '') };
  } catch (_) {
    return null;
  }
}

function bearerFrom(req) {
  const h = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const m = /^Bearer\s+(.+)$/i.exec(String(h).trim());
  return m ? m[1] : '';
}

module.exports = { verifyIdToken, bearerFrom, JWKS_URL };
