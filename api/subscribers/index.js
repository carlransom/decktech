'use strict';
/* GET    /api/subscribers?siteId=<id>          list
   DELETE /api/subscribers?siteId=<id>&email=<> removal request
   Auth (Phase 3): admin key, admin Google sign-in, or a provisioned client
   Google sign-in for their own siteId only. No campaign sending anywhere. */
const { authorize } = require('../shared/auth');
const { listSubscribers, deleteSubscriber, validEmail } = require('../shared/subscribers');

module.exports = async function (context, req) {
  const q = req.query || {};
  const { who, ok } = await authorize(req, q.siteId || '');
  if (!ok) {
    context.res = {
      status: who.authenticated ? 403 : 401,
      body: { error: who.authenticated ? 'not provisioned for this site' : 'sign-in required' },
    };
    return;
  }
  try {
    if (String(req.method || 'GET').toUpperCase() === 'DELETE') {
      if (!q.siteId || !validEmail(q.email || '')) {
        context.res = { status: 400, body: { error: 'siteId and valid email required' } };
        return;
      }
      const removed = await deleteSubscriber(q.siteId, q.email);
      context.res = { status: 200, body: { ok: true, removed } };
      return;
    }
    const subscribers = await listSubscribers({ siteId: q.siteId || '' });
    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: { subscribers, count: subscribers.length },
    };
  } catch (err) {
    context.log.error('subscribers failed', err && err.message);
    context.res = { status: 500, body: { error: 'query failed' } };
  }
};
