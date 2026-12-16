'use strict';
/* GET /api/me — who am I, and which dashboards may I open? (Phase 3)
   Auth: Google ID token (Authorization: Bearer) or x-admin-key.
   Always 200: the dashboard uses this to render sign-in state.
   role 'none' + authenticated true = signed in with Google but not
   provisioned yet (no purchase on file, or paused). */
const { identify } = require('../shared/auth');

module.exports = async function (context, req) {
  const who = await identify(req);
  context.res = {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: {
      authenticated: who.authenticated,
      role: who.role,
      via: who.via || '',
      email: who.email || '',
      name: who.name || '',
      sites: who.sites, /* null = admin, all sites */
      plan: who.plan || '',
    },
  };
};
