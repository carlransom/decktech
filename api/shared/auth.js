'use strict';
/* Who is asking, and what may they see? (Phase 3)
   Three ways in, strongest first:
   1. Admin key header (x-admin-key) — Carl's break-glass, sees everything.
   2. Google ID token whose email is in DECKTECH_ADMIN_EMAILS — admin.
   3. Google ID token whose email is provisioned in the client registry —
      sees only their own siteIds, and only while status is 'active'.
   Anyone else with a Google account authenticates but is authorized for
   nothing until provisioned after purchase. */
const { keyOk, adminKeyFrom } = require('./admin');
const { verifyIdToken, bearerFrom } = require('./google');
const { getClient } = require('./clients');
const { cleanSiteId } = require('./subscribers');

function adminEmails() {
  return (process.env.DECKTECH_ADMIN_EMAILS || '')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

/* deps are injectable for tests: {verifyToken, lookupClient}. */
async function identify(req, deps = {}) {
  if (keyOk(adminKeyFrom(req))) {
    return { authenticated: true, role: 'admin', via: 'admin-key', email: '', sites: null };
  }
  const token = bearerFrom(req);
  if (!token) return { authenticated: false, role: 'none', sites: [] };
  const verify = deps.verifyToken || ((t) => verifyIdToken(t));
  const user = await verify(token);
  if (!user) return { authenticated: false, role: 'none', sites: [] };
  if (adminEmails().includes(user.email)) {
    return { authenticated: true, role: 'admin', via: 'google', email: user.email, name: user.name, sites: null };
  }
  const lookup = deps.lookupClient || ((email) => getClient(email));
  let rec = null;
  try { rec = await lookup(user.email); } catch (_) { rec = null; }
  if (rec && rec.status === 'active') {
    return {
      authenticated: true, role: 'client', via: 'google',
      email: user.email, name: user.name, sites: rec.siteIds || [], plan: rec.plan,
    };
  }
  return {
    authenticated: true, role: 'none', via: 'google',
    email: user.email, name: user.name, sites: [],
    provisioned: !!rec, /* paused clients land here too */
  };
}

/* May this identity read/write data for siteId? Admin: any (incl. all-sites
   when siteId is empty). Client: only a named site they own — an empty
   siteId (all sites) is never allowed for clients. */
function canAccessSite(who, siteId) {
  if (!who || !who.authenticated) return false;
  if (who.role === 'admin') return true;
  if (who.role !== 'client' || !siteId) return false;
  return (who.sites || []).includes(cleanSiteId(siteId));
}

async function authorize(req, siteId, deps) {
  const who = await identify(req, deps);
  return { who, ok: canAccessSite(who, siteId) };
}

module.exports = { identify, canAccessSite, authorize, adminEmails };
