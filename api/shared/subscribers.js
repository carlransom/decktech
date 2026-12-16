'use strict';
/* Email capture (Phase 2) — capture only, no campaigns are sent from here.
   Subscribers land in their own Azure Table (default DeckTechSubscribers),
   partition = siteId, rowKey = sha256(siteId + ':' + email) so the same
   person signing up twice updates one row instead of duplicating. */
const crypto = require('crypto');
const { getTable } = require('./store');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const FIELDS = ['name', 'source', 'medium', 'campaign', 'referrer', 'path',
  'device', 'browser', 'os', 'lang', 'tz', 'visitorId', 'consentText'];

function normalizeEmail(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
function validEmail(v) {
  const e = normalizeEmail(v);
  return e.length >= 5 && e.length <= 254 && EMAIL_RE.test(e) && !e.includes('..');
}
function cleanSiteId(v) {
  return String(v || 'site').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 64) || 'site';
}
function rowKeyFor(siteId, email) {
  return crypto.createHash('sha256').update(siteId + ':' + normalizeEmail(email)).digest('hex');
}
/* Returns a clean subscriber or null. Consent is required: capture is
   single opt-in with an explicit, unchecked-by-default consent box, and we
   keep the exact consent text + timestamp the person agreed to. */
function cleanSubscriber(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!validEmail(raw.email)) return null;
  if (raw.consent !== true && raw.consent !== 'true' && raw.consent !== 'on') return null;
  const sub = {
    v: 1,
    siteId: cleanSiteId(raw.siteId),
    email: normalizeEmail(raw.email),
    status: 'subscribed',
    consent: true,
  };
  for (const f of FIELDS) sub[f] = String(raw[f] == null ? '' : raw[f]).slice(0, f === 'referrer' || f === 'consentText' ? 300 : 120);
  const t = new Date(raw.ts);
  sub.ts = (isNaN(t) ? new Date() : t).toISOString();
  return sub;
}

async function subscribersTable() {
  return getTable(process.env.ANALYTICS_SUBSCRIBERS_TABLE || 'DeckTechSubscribers');
}

/* Upsert: first signup creates the row; repeats refresh lastSeen/source and
   bump signupCount, preserving firstSeen. Returns {created:boolean}. */
async function saveSubscriber(sub, clientOverride) {
  const client = clientOverride || await subscribersTable();
  const rowKey = rowKeyFor(sub.siteId, sub.email);
  let existing = null;
  try { existing = await client.getEntity(sub.siteId, rowKey); }
  catch (err) { if (!err || err.statusCode !== 404) throw err; }
  let prev = {};
  if (existing && existing.payload) { try { prev = JSON.parse(existing.payload); } catch (_) { prev = {}; } }
  const merged = Object.assign({}, prev, sub, {
    firstSeen: prev.firstSeen || sub.ts,
    lastSeen: sub.ts,
    signupCount: (parseInt(prev.signupCount, 10) || 0) + 1,
  });
  await client.upsertEntity({
    partitionKey: sub.siteId,
    rowKey,
    email: sub.email,
    status: merged.status,
    firstSeen: merged.firstSeen,
    lastSeen: merged.lastSeen,
    payload: JSON.stringify(merged),
  }, 'Replace');
  return { created: !existing, subscriber: merged };
}

async function listSubscribers({ siteId, cap = 10000 }, clientOverride) {
  const client = clientOverride || await subscribersTable();
  const filter = siteId
    ? `PartitionKey eq '${cleanSiteId(siteId).replace(/'/g, "''")}'` : undefined;
  const iter = client.listEntities(filter ? { queryOptions: { filter } } : undefined);
  const subs = [];
  for await (const e of iter) {
    try { subs.push(JSON.parse(e.payload)); } catch (_) { /* skip bad row */ }
    if (subs.length >= cap) break;
  }
  subs.sort((a, b) => ((a.firstSeen || a.ts) < (b.firstSeen || b.ts) ? -1 : 1));
  return subs;
}

/* Hard delete — for removal requests. Export-then-delete is the owner's call. */
async function deleteSubscriber(siteId, email, clientOverride) {
  const client = clientOverride || await subscribersTable();
  const sid = cleanSiteId(siteId);
  try {
    await client.deleteEntity(sid, rowKeyFor(sid, email));
    return true;
  } catch (err) {
    if (err && err.statusCode === 404) return false;
    throw err;
  }
}

module.exports = {
  normalizeEmail, validEmail, cleanSiteId, rowKeyFor, cleanSubscriber,
  saveSubscriber, listSubscribers, deleteSubscriber,
};
