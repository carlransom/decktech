# Square payment links — DeckTech Studios draft

Status Dec 16, 2026: buttons wired in `index.html`, links NOT yet created.
Site still local/held — nothing deployed, no checkout live.

## What is wired
- Buy buttons on Starter ($49), Signature ($99), Premium ($149) cards
- "Start care plan via Square" link ($15/mo) in the care-plan note
- Config block near the bottom of `index.html`: `window.DECKTECH_SQUARE_LINKS`
  with `starter / signature / premium / carePlan` (all empty right now)
- Empty link = button disabled ("Checkout opening soon — DM LINK to start"),
  no guessed/fake URL. Filled link = opens Square checkout in a new tab.
- Clicks carry `data-track`, so Phase 1 analytics counts buy-button clicks
  per tier once deployed.

## Create the 4 links in Square (browser step — Carl/parent agent)
Square Dashboard → Payments → Payment Links → Create link. One per tier:
1. `DeckTech Starter — Custom Link-in-Bio` — $49.00 one-time
2. `DeckTech Signature — Custom Link-in-Bio` — $99.00 one-time
3. `DeckTech Premium — Custom Link-in-Bio` — $149.00 one-time
4. `DeckTech Care Plan` — $15.00/month subscription/recurring

Suggested settings per link:
- Collect buyer's email + a note/custom question: "Your links + socials"
  (so the order arrives with what we need to build).
- Confirmation message: "Got it — DM LINK / watch your email, we start
  with your links and look."
- No shipping, no tax unless Carl decides otherwise (digital service).

Then paste each `https://square.link/...` URL into the matching slot in
`DECKTECH_SQUARE_LINKS` and the buttons go live. Test each link to the
Square checkout page (do not complete a test purchase unless Carl says so).

## Flags before going live
- Square account business name reads "TechDeck Studios" — rename to
  DeckTech Studios so checkout matches the site/domain.
- Square may require identity verification before payouts; finish that in
  the dashboard before taking a real order.
- Launch-pricing strikethrough ($98/$198/$298) — same FTC former-price
  flag as before; Carl's call at deploy.
- Account/routing numbers Carl pasted in chat Dec 16 were NOT stored in
  this repo or anywhere; Square payout bank is set inside Square only.
