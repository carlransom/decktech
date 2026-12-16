# DeckTech Client Login — Phase 3 (built Dec 16, 2026)

Buyers sign in with Google and see **only their own** dashboard. Site is
still **held / not deployed** per Carl; this ships with it when he releases
it. Nothing here needs the Azure Standard plan or a client secret.

## How it works

- Dashboard (`analytics/dashboard.html`) shows a **Sign in with Google**
  button (Google Identity Services). Google returns an ID token; the
  dashboard keeps it in `sessionStorage` (gone when the tab closes) and
  sends it as `Authorization: Bearer …` to the API. Tokens last ~1 hour;
  after that the client just signs in again.
- API verifies every token server-side (`api/shared/google.js`): RS256
  signature against Google's JWKS, issuer, audience (= our client ID),
  expiry, `email_verified`. A forged or expired token is simply "not
  signed in."
- **A Google account alone grants nothing.** Access comes from the client
  registry (`api/shared/clients.js`, Azure Table `DeckTechClients`): email
  → siteIds + plan + status. Provisioned + `active` = sees their sites.
  Signed in but not provisioned (or `paused`) = friendly "no dashboard on
  file" message, zero data.
- `/api/stats` and `/api/subscribers` now authorize per site: clients can
  never read all-sites or another client's siteId (403), even by editing
  the URL. The site-id box locks to their site; multi-site clients get a
  picker.
- Carl stays admin two ways: `x-admin-key` (unchanged break-glass) or
  Google sign-in with an email listed in `DECKTECH_ADMIN_EMAILS`.

| Piece | File |
|---|---|
| Token verification | `api/shared/google.js` |
| Client registry | `api/shared/clients.js` |
| Who/what-may-they-see | `api/shared/auth.js` |
| `GET /api/me` | `api/me` — sign-in state + their sites for the dashboard |
| `GET/POST/DELETE /api/clients` | `api/clients` — admin provisioning |
| Dashboard login UI | `analytics/dashboard.html` (auth bar, site picker, sign out) |
| Entry point | `index.html` nav — "Client login" |

## One-time Google setup (Carl, ~10 min, at deploy)

1. Google Cloud Console → APIs & Services → Credentials → **Create OAuth
   client ID** → Web application, name "DeckTech Studios".
2. Authorized JavaScript origins: `https://decktechstudios.com`
   (+ `https://www.decktechstudios.com` if used). No redirect URI needed
   for this flow.
3. Copy the **client ID** (public value, not a secret) into both places:
   - `analytics/dashboard.html` → `window.DECKTECH_GOOGLE_CLIENT_ID`
   - SWA app setting `GOOGLE_CLIENT_ID`
4. SWA app settings also: `DECKTECH_ADMIN_EMAILS` = Carl's Google email(s),
   comma-separated. (Phase 1/2 settings unchanged. Optional:
   `DECKTECH_CLIENTS_TABLE`.)
5. OAuth consent screen: External, app name "DeckTech Studios", support
   email — publish it, or only test users can sign in.

Until the client ID is pasted in, the dashboard says sign-in isn't
configured and the admin-key fallback still works. Local `file:` preview
keeps demo/local data and skips Google entirely.

## Provisioning a buyer (after a Square order)

```bash
curl -X POST https://decktechstudios.com/api/clients \
  -H "x-admin-key: $ANALYTICS_ADMIN_KEY" -H "Content-Type: application/json" \
  -d '{"email":"buyer@gmail.com","siteIds":["buyer-site"],"plan":"premium","name":"Buyer Name","note":"Square order …"}'
```

- Ask at checkout / in the DM: "Which Google email do you want your
  dashboard under?" — provision exactly that email.
- Pause (refund, dispute): POST same email with `"status":"paused"`.
  Remove: `DELETE /api/clients?email=…`. List: `GET /api/clients`.
- Square webhook auto-provisioning is **not** built — manual POST per order
  is the Phase 3 flow. Add the webhook only when order volume justifies
  signature verification + Square secrets in Key Vault.

## Security notes / limits

- The dashboard **page** is public; the **data** is API-gated per client.
  Demo data only ever exists in the visitor's own browser.
- No passwords stored anywhere; no IP addresses stored; email capture
  still sends no campaigns (Phase 2 posture unchanged).
- ID token in `sessionStorage`, not a cookie — no CSRF surface, dies with
  the tab. Trade-off: ~1-hour sessions, one-tap re-sign-in.
- Daily rollups from the original Phase 3 sketch are **not** built; stats
  still cap at 10,000 events per pull. Revisit when a client page gets
  busy enough to hit it.
- Self-serve signup is deliberately absent: dashboard access is a paid
  Premium feature, provisioned per purchase.
