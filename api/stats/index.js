'use strict';
/* GET /api/stats?siteId=<id>&days=30
   Auth (Phase 3): admin key, admin Google sign-in, or a provisioned client
   Google sign-in - clients may only read their own siteId (never all-sites). */
const { listEvents } = require('../shared/store');
const { authorize } = require('../shared/auth');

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
  const days = Math.min(Math.max(parseInt(q.days, 10) || 30, 1), 3650);
  const since = new Date(Date.now() - days * 864e5).toISOString();
  try {
    const events = await listEvents({ siteId: q.siteId || '', sinceIso: since });
    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: { events, count: events.length, days },
    };
  } catch (err) {
    context.log.error('stats failed', err && err.message);
    context.res = { status: 500, body: { error: 'query failed' } };
  }
};
