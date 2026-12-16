'use strict';
/* POST /api/track — receives one analytics event from tracker.js.
   Optional env ANALYTICS_ALLOWED_ORIGINS: comma-separated origins allowed
   to post (e.g. "https://decktechstudios.com,https://links.client.com").
   Leave unset during setup; set it before selling the dashboard. */
const { cleanEvent, saveEvent } = require('../shared/store');
const { originAllowed } = require('../shared/admin');

module.exports = async function (context, req) {
  if (!originAllowed(req)) {
    context.res = { status: 403, body: { error: 'origin not allowed' } };
    return;
  }
  let raw = req.body;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (_) { raw = null; } }
  const ev = cleanEvent(raw);
  if (!ev) { context.res = { status: 400, body: { error: 'invalid event' } }; return; }
  try {
    await saveEvent(ev);
    context.res = { status: 204 };
  } catch (err) {
    context.log.error('track failed', err && err.message);
    context.res = { status: 500, body: { error: 'store failed' } };
  }
};
