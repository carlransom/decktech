# DeckTech Email Capture — Phase 2 (built Dec 16, 2026)

Capture only. **No campaigns are sent from DeckTech** — the owner exports the
list and mails it from whatever provider they choose. Site is still
**held / not deployed** per Carl; this ships with it when he releases it.

## What exists

| Piece | File | What it does |
|---|---|---|
| Form widget | `analytics/email-capture.js` | Drop-in form (built for you, or wires your own markup). Email + optional name, explicit consent checkbox (never pre-checked), honeypot spam trap, traffic source/campaign + coarse device captured with each signup. |
| Subscribe API | `api/subscribe` | `POST /api/subscribe`. Validates email + consent server-side, dedupes by site + email (repeat signup updates one row, bumps count), honeypot submissions accepted silently and stored nowhere. |
| Subscribers API | `api/subscribers` | Admin-only (`x-admin-key`, same `ANALYTICS_ADMIN_KEY` as Phase 1): `GET` list, `DELETE` one record for removal requests. |
| Storage | `api/shared/subscribers.js` | Azure Table Storage, table `DeckTechSubscribers` (override: `ANALYTICS_SUBSCRIBERS_TABLE`), partition = siteId, rowKey = sha256(siteId + email). Same storage account as Phase 1 — no Firebase, no new bill. |
| Dashboard | `analytics/dashboard.html` | Subscriber count + signup rate KPIs, subscriber table (email, name, date, source, campaign), **Export emails CSV**, per-row Remove. Demo button seeds labeled demo subscribers. |
| Wired in | `index.html` | Live demo form ("Get launch updates"), Premium tier + analytics section copy updated. |

Local preview works with **no backend**: signups are kept in the browser's
localStorage (marked "local only" in the dashboard) so Carl can demo the
whole loop — form → dashboard → CSV — before anything is deployed. Deployed,
the same form posts to `/api/subscribe`; a failed post keeps a pending local
copy and tells the visitor to retry, so a signup is never silently lost.
Analytics counts each signup as an `email_signup` event — the email address
itself never goes into analytics.

## Add it to any client page (the product)

```html
<div data-decktech-email-form data-brand="Client Brand"
     data-heading="Join the list" data-sub="Drops, restocks, first dibs."
     data-button="Sign me up"></div>
<script>window.DECKTECH_EMAIL={siteId:'client-name',endpoint:'https://decktechstudios.com/api/subscribe'};</script>
<script defer src="https://decktechstudios.com/analytics/email-capture.js"></script>
```

Options: `data-name="optional"` adds a name field; `data-consent` overrides
the consent text; `data-success` overrides the thank-you message. Or bring
your own `<form data-decktech-email>` with `email` / `name` / `consent`
fields and the script wires it up. Accent color follows the page's
`--decktech-accent` CSS variable (gold by default).

## Consent + compliance posture

- Single opt-in with an explicit, unchecked consent box. The exact consent
  text and timestamp are stored with every record.
- No double opt-in: that needs sending a confirmation email, and Phase 2
  sends nothing. If a client later wants it, it belongs with their email
  provider (most do it on import/list setup).
- Unsubscribe is handled by the provider the owner exports to — the form
  copy promises "unsubscribe anytime," so the owner must actually honor it
  in that provider and use the dashboard Remove for direct requests.
- No IP addresses stored. Origin allowlist (`ANALYTICS_ALLOWED_ORIGINS`,
  shared with Phase 1) should list every client domain before selling this.

## Deploy checklist (adds to Phase 1's, when Carl releases the site)

1. Same SWA deploy — `api/` now also contains `subscribe` + `subscribers`.
2. No new app settings required. Optional: `ANALYTICS_SUBSCRIBERS_TABLE`.
3. Add each client domain to `ANALYTICS_ALLOWED_ORIGINS`.
4. Test end to end: sign up on the live page → dashboard (admin key) shows
   the subscriber → Export emails CSV → Remove deletes the row.
5. Privacy line for client pages: "We store your email to send updates.
   No spam, unsubscribe anytime."

## Costs / limits

- Same Table Storage account as Phase 1: effectively free at link-in-bio
  volume. Subscriber list caps at 10,000 rows per pull.
- No rate limiting yet beyond the honeypot + origin allowlist; add Azure
  Front Door / SWA rate rules if a form ever gets hammered.

## Phase map

- **Phase 1:** views, clicks, sources, devices, campaigns, CSV. (`README-phase1.md`)
- **Phase 2 (this):** email capture only — form → Table Storage → dashboard + CSV export.
- **Phase 3 (built):** Google client logins, per-client dashboard. See `README-phase3.md`. (Rollups deferred.)
