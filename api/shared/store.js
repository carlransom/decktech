'use strict';
/* Shared Azure Table Storage access for DeckTech Analytics (Phase 1) + Email Capture (Phase 2).
   Env: ANALYTICS_STORAGE_CONNECTION (required), ANALYTICS_TABLE (optional). */
const clientPromises = {};
function getTable(name) {
  if (!clientPromises[name]) {
    const conn = process.env.ANALYTICS_STORAGE_CONNECTION;
    if (!conn) throw new Error('ANALYTICS_STORAGE_CONNECTION not set');
    /* Lazy require so pure helpers stay testable without node_modules. */
    const { TableClient } = require('@azure/data-tables');
    const client = TableClient.fromConnectionString(conn, name);
    clientPromises[name] = client.createTable().then(() => client, (err) => {
      if (err && err.statusCode === 409) return client; /* already exists */
      delete clientPromises[name];
      throw err;
    });
  }
  return clientPromises[name];
}
function table() { return getTable(process.env.ANALYTICS_TABLE || 'DeckTechAnalytics'); }

const FIELDS = ['type', 'siteId', 'ts', 'visitorId', 'sessionId', 'path', 'title',
  'label', 'href', 'destHost', 'source', 'medium', 'campaign', 'referrer',
  'device', 'browser', 'os', 'viewport', 'lang', 'tz'];
function cleanEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = String(raw.type || '').slice(0, 40);
  if (!/^[a-z][a-z0-9_-]*$/i.test(type)) return null;
  const ev = { v: 1 };
  for (const f of FIELDS) ev[f] = String(raw[f] == null ? '' : raw[f]).slice(0, f === 'href' || f === 'referrer' ? 300 : 120);
  ev.type = type;
  ev.siteId = (ev.siteId || 'site').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 64) || 'site';
  const t = new Date(ev.ts);
  ev.ts = (isNaN(t) ? new Date() : t).toISOString();
  return ev;
}

async function saveEvent(ev) {
  const client = await table();
  const rowKey = ev.ts.replace(/[:.]/g, '-') + '_' +
    Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  await client.createEntity({
    partitionKey: ev.siteId,
    rowKey,
    type: ev.type,
    ts: ev.ts,
    payload: JSON.stringify(ev),
  });
}

async function listEvents({ siteId, sinceIso, cap = 10000 }) {
  const client = await table();
  const filters = [];
  if (siteId) filters.push(`PartitionKey eq '${String(siteId).replace(/'/g, "''")}'`);
  if (sinceIso) filters.push(`ts ge '${sinceIso}'`);
  const iter = client.listEntities({
    queryOptions: filters.length ? { filter: filters.join(' and ') } : undefined,
  });
  const events = [];
  for await (const e of iter) {
    try { events.push(JSON.parse(e.payload)); } catch (_) { /* skip bad row */ }
    if (events.length >= cap) break;
  }
  events.sort((a, b) => (a.ts < b.ts ? -1 : 1));
  return events;
}

module.exports = { cleanEvent, saveEvent, listEvents, getTable };
