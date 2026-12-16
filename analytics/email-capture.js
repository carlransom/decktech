/* DeckTech Email Capture — Phase 2 (capture only, no campaigns sent)
   Drop-in form for any link-in-bio page. Nothing for the visitor to install.

   Easiest embed (form is built for you):
     <div data-decktech-email-form data-brand="Your Brand"
          data-heading="Join the list" data-button="Sign me up"></div>
     <script>window.DECKTECH_EMAIL={siteId:'client-name',endpoint:'/api/subscribe'};</script>
     <script defer src="/analytics/email-capture.js"></script>

   Or bring your own markup and we wire it up:
     <form data-decktech-email>
       <input name="name" placeholder="Name (optional)">
       <input name="email" type="email" required placeholder="you@example.com">
       <label><input type="checkbox" name="consent" required>
         Yes, email me updates. No spam, unsubscribe anytime.</label>
       <button>Join</button>
     </form>

   Options on the placeholder div: data-brand, data-heading, data-sub,
   data-button, data-name="optional" (adds a name field), data-consent
   (custom consent text), data-success (custom thank-you message).

   What is stored: email, optional name, consent text + timestamp, traffic
   source/campaign, coarse device/browser. No IP address. Same email twice
   updates one record. Local preview (file:// or no backend yet) keeps
   subscribers in this browser's localStorage so the dashboard can show
   them; deployed, they POST to /api/subscribe (Azure Table Storage).
   The site owner exports the list (dashboard CSV) to whatever email
   provider they choose — DeckTech sends no campaigns. */
(function () {
  'use strict';
  var cfg = window.DECKTECH_EMAIL || {};
  var SITE = String(cfg.siteId || location.hostname || 'site').slice(0, 64);
  var ENDPOINT = cfg.endpoint || '/api/subscribe';
  var LOCAL_KEY = 'decktech-email-subscribers';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function normalizeEmail(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
  function validEmail(v) {
    var e = normalizeEmail(v);
    return e.length >= 5 && e.length <= 254 && EMAIL_RE.test(e) && e.indexOf('..') === -1;
  }
  /* Exposed for tests / custom forms. */
  window.DeckTechEmail = { validEmail: validEmail, normalizeEmail: normalizeEmail, siteId: SITE };

  function source() {
    var q = new URLSearchParams(location.search);
    var utm = (q.get('utm_source') || q.get('ref') || q.get('source') || '').toLowerCase().trim();
    if (utm) return utm.slice(0, 40);
    if (!document.referrer) return 'direct';
    try {
      var host = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (host === location.hostname) return 'direct';
      var map = [
        [/instagram/, 'instagram'], [/tiktok/, 'tiktok'], [/facebook|fb\.com/, 'facebook'],
        [/youtube|youtu\.be/, 'youtube'], [/google/, 'google'], [/bing/, 'bing'],
        [/twitter|x\.com/, 'x'], [/pinterest/, 'pinterest'], [/snapchat/, 'snapchat'],
        [/threads/, 'threads'], [/linkedin/, 'linkedin']
      ];
      for (var i = 0; i < map.length; i++) if (map[i][0].test(host)) return map[i][1];
      return host.slice(0, 60);
    } catch (e) { return 'direct'; }
  }
  function device() {
    var ua = navigator.userAgent || '';
    if (/iPad|Tablet/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua))) return 'tablet';
    if (/Mobi|Android|iPhone|iPod/i.test(ua)) return 'mobile';
    return 'desktop';
  }
  function browserName() {
    var ua = navigator.userAgent || '';
    if (/Edg\//.test(ua)) return 'Edge';
    if (/OPR\/|Opera/.test(ua)) return 'Opera';
    if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Chrome\/|CriOS/.test(ua)) return 'Chrome';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'Other';
  }
  function osName() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
    if (/Android/.test(ua)) return 'Android';
    if (/Windows/.test(ua)) return 'Windows';
    if (/Mac OS|Macintosh/.test(ua)) return 'macOS';
    if (/Linux/.test(ua)) return 'Linux';
    return 'Other';
  }
  function visitorId() {
    try { return localStorage.getItem('decktech-visitor-id') || ''; } catch (e) { return ''; }
  }

  function loadLocal() {
    try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); } catch (e) { return []; }
  }
  /* Local copy powers the dashboard before/without a backend, and mirrors
     the server's dedupe: same siteId+email updates one record. */
  function saveLocal(sub, pendingSync) {
    var all = loadLocal(), found = null;
    for (var i = 0; i < all.length; i++) {
      if (all[i].siteId === sub.siteId && all[i].email === sub.email) { found = all[i]; break; }
    }
    if (found) {
      found.lastSeen = sub.ts;
      found.signupCount = (found.signupCount || 1) + 1;
      found.source = sub.source; found.campaign = sub.campaign;
      if (sub.name) found.name = sub.name;
      found.pendingSync = !!pendingSync;
    } else {
      sub.firstSeen = sub.ts; sub.lastSeen = sub.ts; sub.signupCount = 1;
      sub.pendingSync = !!pendingSync;
      all.push(sub);
    }
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); } catch (e) { /* blocked */ }
    return !found;
  }

  function injectCss() {
    if (document.getElementById('decktech-email-css')) return;
    var style = document.createElement('style');
    style.id = 'decktech-email-css';
    style.textContent =
      '.decktech-email-form{display:flex;flex-direction:column;gap:12px;max-width:460px;margin:0 auto;text-align:left}' +
      '.decktech-email-form .dt-heading{font-size:1.35rem;font-weight:900;text-align:center;margin:0}' +
      '.decktech-email-form .dt-sub{text-align:center;margin:0;opacity:.85}' +
      '.decktech-email-form input[type=email],.decktech-email-form input[type=text]{font:inherit;width:100%;box-sizing:border-box;padding:14px 18px;border-radius:999px;border:1px solid rgba(128,128,160,.45);background:rgba(128,128,160,.12);color:inherit}' +
      '.decktech-email-form input:focus-visible{outline:3px solid var(--decktech-accent,#f5c542);outline-offset:2px}' +
      '.decktech-email-form .dt-consent{display:flex;gap:10px;align-items:flex-start;font-size:.92rem;opacity:.92;cursor:pointer}' +
      '.decktech-email-form .dt-consent input{margin-top:3px;width:18px;height:18px;flex:none;accent-color:var(--decktech-accent,#f5c542)}' +
      '.decktech-email-form button{font:inherit;font-weight:800;padding:14px 26px;border:0;border-radius:999px;background:var(--decktech-accent,#f5c542);color:#1a0b33;cursor:pointer}' +
      '.decktech-email-form button[disabled]{opacity:.6;cursor:wait}' +
      '.decktech-email-form .dt-status{min-height:1.4em;text-align:center;font-weight:700;margin:0}' +
      '.decktech-email-form .dt-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;opacity:0}';
    document.head.appendChild(style);
  }

  function buildForm(host) {
    var brand = host.getAttribute('data-brand') || 'us';
    var consent = host.getAttribute('data-consent') ||
      ('Yes, email me updates from ' + brand + '. No spam — unsubscribe anytime.');
    var form = document.createElement('form');
    form.className = 'decktech-email-form';
    form.setAttribute('data-decktech-email', '');
    form.setAttribute('novalidate', '');
    var html = '';
    if (host.getAttribute('data-heading')) html += '<p class="dt-heading"></p>';
    if (host.getAttribute('data-sub')) html += '<p class="dt-sub"></p>';
    if (host.getAttribute('data-name') === 'optional') {
      html += '<input type="text" name="name" autocomplete="name" placeholder="Name (optional)" aria-label="Name (optional)">';
    }
    html += '<input type="email" name="email" autocomplete="email" required placeholder="you@example.com" aria-label="Email address">' +
      '<label class="dt-consent"><input type="checkbox" name="consent" required><span class="dt-consent-text"></span></label>' +
      '<button type="submit"></button>' +
      '<p class="dt-status" role="status" aria-live="polite"></p>';
    form.innerHTML = html;
    /* textContent, never innerHTML, for anything owner-supplied */
    var h = form.querySelector('.dt-heading'); if (h) h.textContent = host.getAttribute('data-heading');
    var s = form.querySelector('.dt-sub'); if (s) s.textContent = host.getAttribute('data-sub');
    form.querySelector('.dt-consent-text').textContent = consent;
    form.querySelector('button').textContent = host.getAttribute('data-button') || 'Join the list';
    form.dataset.consentText = consent;
    if (host.getAttribute('data-success')) form.dataset.success = host.getAttribute('data-success');
    host.appendChild(form);
    return form;
  }

  function wire(form) {
    if (form.dataset.decktechWired) return;
    form.dataset.decktechWired = '1';
    form.classList.add('decktech-email-form');
    /* Honeypot: humans never see it; bots that fill every field do. */
    var hp = document.createElement('input');
    hp.type = 'text'; hp.name = 'company'; hp.className = 'dt-hp';
    hp.tabIndex = -1; hp.autocomplete = 'off'; hp.setAttribute('aria-hidden', 'true');
    form.appendChild(hp);
    var status = form.querySelector('.dt-status');
    if (!status) {
      status = document.createElement('p');
      status.className = 'dt-status'; status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      form.appendChild(status);
    }
    var btn = form.querySelector('button[type=submit],button');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var emailInput = form.querySelector('input[name=email]');
      var nameInput = form.querySelector('input[name=name]');
      var consentInput = form.querySelector('input[name=consent]');
      var email = normalizeEmail(emailInput && emailInput.value);
      if (!validEmail(email)) {
        status.textContent = 'That email looks off — check it and try again.';
        if (emailInput) emailInput.focus();
        return;
      }
      if (consentInput && !consentInput.checked) {
        status.textContent = 'Tick the box so we know it is OK to email you.';
        consentInput.focus();
        return;
      }
      var q = new URLSearchParams(location.search);
      var sub = {
        v: 1, siteId: SITE, email: email, status: 'subscribed', consent: true,
        consentText: form.dataset.consentText ||
          (consentInput && consentInput.closest('label')
            ? consentInput.closest('label').textContent.trim().replace(/\s+/g, ' ').slice(0, 300) : ''),
        name: nameInput ? nameInput.value.trim().slice(0, 120) : '',
        company: hp.value || '',
        ts: new Date().toISOString(), path: location.pathname,
        source: source(), medium: (q.get('utm_medium') || '').slice(0, 40),
        campaign: (q.get('utm_campaign') || '').slice(0, 60),
        referrer: (document.referrer || '').slice(0, 300),
        device: device(), browser: browserName(), os: osName(),
        lang: (navigator.language || '').slice(0, 12),
        tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || '').slice(0, 40),
        visitorId: visitorId()
      };
      if (btn) btn.disabled = true;
      status.textContent = 'Signing you up…';

      function done(created, localOnly) {
        if (btn) btn.disabled = false;
        status.textContent = form.dataset.success ||
          (created ? 'You are on the list. Welcome in.' : 'You are already on the list — all set.');
        if (localOnly) status.textContent += ' (Saved locally in this preview.)';
        form.reset();
        /* Count the signup in analytics — never the email itself. */
        if (window.decktechTrack) window.decktechTrack('email_signup', { label: 'Email signup' });
      }
      function failed() {
        if (btn) btn.disabled = false;
        status.textContent = 'That did not go through — try again in a moment.';
      }

      if (!ENDPOINT || location.protocol === 'file:') {
        done(saveLocal(sub, true), true);
        return;
      }
      fetch(ENDPOINT, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub)
      }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json().catch(function () { return {}; });
      }).then(function (data) {
        saveLocal(sub, false);
        done(data.status !== 'already-subscribed', false);
      }).catch(function () {
        /* Keep a pending local copy so the signup is not lost, but be
           honest that it has not reached the server yet. */
        saveLocal(sub, true);
        failed();
      });
    });
  }

  function init() {
    injectCss();
    document.querySelectorAll('[data-decktech-email-form]').forEach(function (host) { wire(buildForm(host)); });
    document.querySelectorAll('form[data-decktech-email]').forEach(wire);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
