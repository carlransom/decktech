# DeckTech Analytics — Phase 1 (built Dec 16, 2026)

Clicks, sources, devices. The Linktree-paid-dashboard answer, on our own stack.
Site is still **held / not deployed** per Carl — this is ready to ship with it.

## What exists

| Piece | File | What it does |
|---|---|---|
| Tracker | `analytics/tracker.js` | One script tag per page. Page views + link clicks, source (utm/referrer: instagram/tiktok/facebook/youtube/google/direct…), device/browser/OS, campaign. No cookies, no IP stored, honors Do Not Track. |
| Dashboard | `analytics/dashboard.html` | Views, unique visitors, clicks, click rate, sessions; views-per-day chart; top links, sources, devices, browsers, campaigns, destinations; recent events; 7/30/all-day ranges; CSV export; labeled demo-data button for client demos. |
| API | `api/track`, `api/stats`, `api/shared/store.js` | Azure Static Web Apps managed Functions. Events land in Azure Table Storage (pennies at link-in-bio volume). Stats endpoint requires an admin key. |
| Wired in | `index.html` | Tracker loaded with `siteId: 'decktechstudios'`, hero CTAs tagged `data-track`, analytics section + Premium bullet updated. |

Local preview works with **no backend**: the tracker keeps a copy of events in
the browser's localStorage and the dashboard reads that. Open the site, click
around, open `analytics/dashboard.html` — your clicks are there. Deployed, the
same tracker posts to `/api/track` and the dashboard reads live Azure data.

## Add it to any client page (the product)

```html
<script>window.DECKTECH_ANALYTICS={siteId:'client-name',endpoint:'https://decktechstudios.com/api/track'};</script>
<script defer src="https://decktechstudios.com/analytics/tracker.js"></script>
```

Tag buttons for clean labels (untagged links still count by their text):
`<a href="…" data-track="Shop — Hoodie">`

Campaign tagging for posts: `clientdomain.com/?utm_source=instagram&utm_campaign=launch`
— source + campaign show up in the dashboard automatically.

## Deploy checklist (when Carl releases the site)

1. Azure Static Web App for decktechstudios.com, app location = this folder, api location = `api`.
2. Storage account (can reuse an existing one) → Table Storage.
3. SWA application settings:
   - `ANALYTICS_STORAGE_CONNECTION` — storage connection string (secret, never in code/chat)
   - `ANALYTICS_ADMIN_KEY` — long random key; dashboard prompts for it, session-only
   - `ANALYTICS_ALLOWED_ORIGINS` — e.g. `https://decktechstudios.com` (+ each client domain as sold)
4. Point Porkbun DNS at the SWA, verify https://decktechstudios.com loads.
5. Click a tracked link, open `/analytics/dashboard.html`, set admin key, confirm the click appears.
6. Privacy line for client pages: "Anonymous click analytics. No cookies." (tracker stores a random visitor id in localStorage — disclose if a client asks; DNT is honored.)

## Costs / limits

- Table Storage: ~$0.05/GB-month + tiny transaction fees; a busy link page is
  thousands of events/month = effectively free. SWA free tier covers the site + API.
- Stats query caps at 10,000 events per pull — fine for Phase 1; Phase 3
  (paid multi-client dashboard) would pre-aggregate daily rollups.
- Bot traffic isn't filtered yet beyond DNT; add a UA bot check in `api/track`
  if numbers look inflated.

## Phase map

- **Phase 1 (this):** views, clicks, sources, devices, campaigns, CSV.
- **Phase 2 (built):** email capture only (form → Table Storage → dashboard + CSV export; no campaigns sent by us). See `README-phase2.md`.
- **Phase 3 (built):** Google client logins, per-client dashboard. See `README-phase3.md`. (Rollups deferred.)
