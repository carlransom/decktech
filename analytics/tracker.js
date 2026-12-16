/* DeckTech Analytics — Phase 1 tracker
   One script tag per link-in-bio page. No install for the visitor, no cookies.
   Usage:
     <script>window.DECKTECH_ANALYTICS={siteId:'client-name',endpoint:'/api/track'};</script>
     <script defer src="/analytics/tracker.js"></script>
   Mark links: <a href="..." data-track="Shop — Hoodie">…</a>
   Unmarked links are still counted by their visible text / href host.
   Privacy: random visitor/session ids in local/session storage, coarse
   device/browser/OS only. No IP address, no fingerprinting, no email.
   Honors Do Not Track. If the endpoint is unreachable (local preview),
   events are kept in localStorage so the dashboard still works. */
(function () {
  'use strict';
  var cfg = window.DECKTECH_ANALYTICS || {};
  var SITE = String(cfg.siteId || location.hostname || 'site').slice(0, 64);
  var ENDPOINT = cfg.endpoint || '/api/track';
  var LOCAL_KEY = 'decktech-analytics-events';
  var LOCAL_CAP = 5000;
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return;

  function rid() {
    try { return crypto.randomUUID(); } catch (e) {
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
      });
    }
  }
  function store(storage, key) {
    try {
      var v = storage.getItem(key);
      if (!v) { v = rid(); storage.setItem(key, v); }
      return v;
    } catch (e) { return 'no-storage'; }
  }
  var visitorId = store(localStorage, 'decktech-visitor-id');
  var sessionId = store(sessionStorage, 'decktech-session-id');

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
  function browser() {
    var ua = navigator.userAgent || '';
    if (/Edg\//.test(ua)) return 'Edge';
    if (/OPR\/|Opera/.test(ua)) return 'Opera';
    if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Chrome\/|CriOS/.test(ua)) return 'Chrome';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'Other';
  }
  function os() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
    if (/Android/.test(ua)) return 'Android';
    if (/Windows/.test(ua)) return 'Windows';
    if (/Mac OS|Macintosh/.test(ua)) return 'macOS';
    if (/Linux/.test(ua)) return 'Linux';
    return 'Other';
  }
  var SRC = source(), DEV = device(), BR = browser(), OS = os();

  function saveLocal(ev) {
    try {
      var all = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
      all.push(ev);
      if (all.length > LOCAL_CAP) all = all.slice(all.length - LOCAL_CAP);
      localStorage.setItem(LOCAL_KEY, JSON.stringify(all));
    } catch (e) { /* storage full/blocked: drop silently */ }
  }
  function send(ev) {
    saveLocal(ev); /* local copy powers the dashboard before/without a backend */
    if (!ENDPOINT || location.protocol === 'file:') return;
    var body = JSON.stringify(ev);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return;
    } catch (e) { /* fall through to fetch */ }
    try {
      fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true })
        .catch(function () { /* offline: local copy already saved */ });
    } catch (e) { /* ignore */ }
  }
  function base(type) {
    var q = new URLSearchParams(location.search);
    return {
      v: 1, type: type, siteId: SITE, ts: new Date().toISOString(),
      visitorId: visitorId, sessionId: sessionId,
      path: location.pathname, title: document.title.slice(0, 120),
      source: SRC, medium: (q.get('utm_medium') || '').slice(0, 40),
      campaign: (q.get('utm_campaign') || '').slice(0, 60),
      referrer: (document.referrer || '').slice(0, 300),
      device: DEV, browser: BR, os: OS,
      viewport: window.innerWidth + 'x' + window.innerHeight,
      lang: (navigator.language || '').slice(0, 12),
      tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || '').slice(0, 40)
    };
  }

  send(base('pageview'));

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href],button[data-track]') : null;
    if (!a) return;
    var ev = base('click');
    ev.label = (a.getAttribute('data-track') || a.getAttribute('aria-label') ||
      (a.textContent || '').trim().replace(/\s+/g, ' ')).slice(0, 80) || '(unlabeled)';
    ev.href = (a.getAttribute('href') || '').slice(0, 300);
    try { ev.destHost = new URL(a.href).hostname; } catch (err) { ev.destHost = ''; }
    send(ev);
  }, true);

  /* Public hook for custom events later (e.g. email capture in Phase 2). */
  window.decktechTrack = function (type, data) {
    var ev = base(String(type || 'event').slice(0, 40));
    if (data) for (var k in data) ev[k] = String(data[k]).slice(0, 200);
    send(ev);
  };
})();
