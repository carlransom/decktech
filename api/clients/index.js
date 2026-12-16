'use strict';
/* Client provisioning (Phase 3) — admin only (x-admin-key, or Google
   sign-in with an email in DECKTECH_ADMIN_EMAILS).
   GET    /api/clients                 list provisioned clients
   POST   /api/clients                 upsert {email, siteIds[], plan, status, name, note}
   DELETE /api/clients?email=<>        remove access entirely
   Flow: Square order lands -> POST the buyer's Google email + their siteId
   -> they sign in on the dashboard and see only their own numbers.
   Pausing instead of deleting: POST same email with status 'paused'. */
const { identify } = require('../shared/auth');
const { cleanClient, saveClient, listClients, deleteClient } = require('../shared/clients');
const { validEmail } = require('../shared/subscribers');

module.exports = async function (context, req) {
  const who = await identify(req);
  if (who.role !== 'admin') {
    context.res = { status: 401, body: { error: 'admin required' } };
    return;
  }
  const method = String(req.method || 'GET').toUpperCase();
  const q = req.query || {};
  try {
    if (method === 'DELETE') {
      if (!validEmail(q.email || '')) {
        context.res = { status: 400, body: { error: 'valid email required' } };
        return;
      }
      const removed = await deleteClient(q.email);
      context.res = { status: 200, body: { ok: true, removed } };
      return;
    }
    if (method === 'POST') {
      let raw = req.body;
      if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (_) { raw = null; } }
      const rec = cleanClient(raw);
      if (!rec) {
        context.res = { status: 400, body: { error: 'valid email and at least one siteId required' } };
        return;
      }
      const { created, client } = await saveClient(rec);
      context.res = { status: 200, body: { ok: true, created, client } };
      return;
    }
    const clients = await listClients();
    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: { clients, count: clients.length },
    };
  } catch (err) {
    context.log.error('clients failed', err && err.message);
    context.res = { status: 500, body: { error: 'request failed' } };
  }
};
