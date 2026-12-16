'use strict';
/* Client registry (Phase 3) — who may see which site's dashboard.
   A Google account alone grants nothing: a buyer is provisioned here after
   purchase (Square order -> admin adds email + siteId via /api/clients).
   Azure Table `DeckTechClients` (override: DECKTECH_CLIENTS_TABLE),
   partition 'client', rowKey = sha256(email). Same storage account as
   Phases 1-2 — no Firebase, no new bill. */
const crypto = require('crypto');
const { getTable } = require('./store');
const { normalizeEmail, validEmail, cleanSiteId } = require('./subscribers');

const PLANS = ['starter', 'signature', 'premium', 'care'];
const STATUSES = ['active', 'paused'];

function rowKeyFor(email) {
  return crypto.createHash('sha256').update(normalizeEmail(email)).digest('hex');
}
function cleanSites(raw) {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return [...new Set(list.map((s) => cleanSiteId(String(s).trim())).filter((s) => s && s !== 'site'))].slice(0, 20);
}
/* Returns a clean client record or null. */
function cleanClient(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!validEmail(raw.email)) return null;
  const siteIds = cleanSites(raw.siteIds);
  if (!siteIds.length) return null;
  return {
    v: 1,
    email: normalizeEmail(raw.email),
    name: String(raw.name || '').slice(0, 120),
    siteIds,
    plan: PLANS.includes(raw.plan) ? raw.plan : 'premium',
    status: STATUSES.includes(raw.status) ? raw.status : 'active',
    note: String(raw.note || '').slice(0, 300),
  };
}

async function clientsTable() {
  return getTable(process.env.DECKTECH_CLIENTS_TABLE || 'DeckTechClients');
}

async function getClient(email, clientOverride) {
  if (!validEmail(email)) return null;
  const client = clientOverride || await clientsTable();
  try {
    const e = await client.getEntity('client', rowKeyFor(email));
    return e && e.payload ? JSON.parse(e.payload) : null;
  } catch (err) {
    if (err && err.statusCode === 404) return null;
    throw err;
  }
}

async function saveClient(rec, clientOverride) {
  const client = clientOverride || await clientsTable();
  const now = new Date().toISOString();
  const existing = await getClient(rec.email, client).catch(() => null);
  const merged = Object.assign({}, existing || {}, rec, {
    createdAt: (existing && existing.createdAt) || now,
    updatedAt: now,
  });
  await client.upsertEntity({
    partitionKey: 'client',
    rowKey: rowKeyFor(rec.email),
    email: rec.email,
    status: merged.status,
    payload: JSON.stringify(merged),
  }, 'Replace');
  return { created: !existing, client: merged };
}

async function listClients(clientOverride) {
  const client = clientOverride || await clientsTable();
  const iter = client.listEntities({
    queryOptions: { filter: "PartitionKey eq 'client'" },
  });
  const out = [];
  for await (const e of iter) {
    try { out.push(JSON.parse(e.payload)); } catch (_) { /* skip bad row */ }
    if (out.length >= 10000) break;
  }
  out.sort((a, b) => (a.email < b.email ? -1 : 1));
  return out;
}

async function deleteClient(email, clientOverride) {
  const client = clientOverride || await clientsTable();
  try {
    await client.deleteEntity('client', rowKeyFor(email));
    return true;
  } catch (err) {
    if (err && err.statusCode === 404) return false;
    throw err;
  }
}

module.exports = {
  cleanClient, cleanSites, getClient, saveClient, listClients, deleteClient,
};
