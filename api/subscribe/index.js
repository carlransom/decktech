'use strict';
/* POST /api/subscribe — email capture only. Stores the subscriber; sends
   nothing. Honeypot field "company" filled = bot: accept silently, store
   nothing. Origin allowlist via ANALYTICS_ALLOWED_ORIGINS (shared w/ Phase 1). */
const { originAllowed } = require('../shared/admin');
const { cleanSubscriber, saveSubscriber } = require('../shared/subscribers');

module.exports = async function (context, req) {
  if (!originAllowed(req)) {
    context.res = { status: 403, body: { error: 'origin not allowed' } };
    return;
  }
  let raw = req.body;
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch (_) { raw = null; } }
  if (raw && String(raw.company || '').trim()) {
    context.res = { status: 200, body: { ok: true } }; /* honeypot: pretend success */
    return;
  }
  const sub = cleanSubscriber(raw);
  if (!sub) {
    context.res = { status: 400, body: { error: 'valid email and consent required' } };
    return;
  }
  try {
    const { created } = await saveSubscriber(sub);
    context.res = { status: 200, body: { ok: true, status: created ? 'subscribed' : 'already-subscribed' } };
  } catch (err) {
    context.log.error('subscribe failed', err && err.message);
    context.res = { status: 500, body: { error: 'store failed' } };
  }
};
