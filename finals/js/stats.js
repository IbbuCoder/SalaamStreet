// Study stats for SalaamStreet's Admin Panel (its Finals tab).
//
// Sends what happens on this site to SalaamStreet's database, a few events at a time:
// visits, pages, lessons, flashcards, quiz answers and scores, games and time on screen.
// This device gets a random id made here. No name, account or IP address is stored
// (public.finals_log in backend/supabase-schema.sql keeps only the fields it knows).
//
// Nothing is sent when the browser asks not to be tracked (Do Not Track or Global
// Privacy Control), or when an admin turned it off for this device on the Finals tab.
// Stats never get in the way: every failure is ignored.
(function () {
  'use strict';

  // SalaamStreet's Supabase project (the same public values as js/config.js at the site's root).
  var URL_ = 'https://aqyanyrmxjjofhyxodzm.supabase.co/rest/v1/rpc/finals_log';
  var KEY = 'sb_publishable_tgu8mvHZ9RwiXz7tcKjnyg_5fRzsvvh';
  var FLUSH_MS = 30000;          // send every 30 seconds while the page is on screen
  var NEW_SESSION_MS = 30 * 60000; // 30 minutes away starts a new visit

  var noop = function () {};
  var api = { page: noop, answer: noop, card: noop, quizStart: noop, quizDone: noop, gameStart: noop, gameDone: noop };
  window.FinalsStats = api;

  var off = false;
  try {
    off = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true ||
      localStorage.getItem('finals-stats-off') === '1' || !/^https?:$/.test(location.protocol);
  } catch (e) { off = true; }
  if (off || !window.fetch) return;

  function rid() {
    var a = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function get(store, k) { try { return store.getItem(k); } catch (e) { return null; } }
  function put(store, k, v) { try { store.setItem(k, v); } catch (e) { /* private mode */ } }

  var device = get(localStorage, 'finals-stats-device');
  if (!/^[a-z0-9]{8,40}$/.test(device || '')) { device = rid(); put(localStorage, 'finals-stats-device', device); }

  var queue = [];
  var session = get(sessionStorage, 'finals-stats-session');
  var lastSeen = Number(get(sessionStorage, 'finals-stats-seen')) || 0;
  var shownSince = document.visibilityState === 'visible' ? Date.now() : 0;

  function push(e) {
    queue.push(e);
    if (queue.length >= 50) flush(false);
  }

  // A new visit: where it came from and what it's on (each a short word).
  function startSession() {
    session = rid();
    put(sessionStorage, 'finals-stats-session', session);
    var ua = navigator.userAgent || '';
    var ref = 'direct';
    try {
      if (document.referrer) {
        var h = new URL(document.referrer).hostname.replace(/^www\./, '');
        ref = h === location.hostname.replace(/^www\./, '') ? 'salaamstreet' : h;
      }
    } catch (e) { /* keep direct */ }
    var touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    var wide = Math.min(screen.width, screen.height) >= 600;
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    push({ k: 'visit', i: {
      ref: ref,
      device: touch ? (wide ? 'tablet' : 'phone') : 'computer',
      os: /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch) ? 'iOS' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS'
        : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'other',
      browser: /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
        : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'other',
      app: standalone ? 'home screen' : 'browser',
      lang: String(navigator.language || '').slice(0, 2).toLowerCase() || 'unknown'
    } });
  }
  function touchSession() {
    var now = Date.now();
    if (!session || now - lastSeen > NEW_SESSION_MS) startSession();
    lastSeen = now;
    put(sessionStorage, 'finals-stats-seen', String(now));
  }

  // Seconds on screen since the last send.
  function takeTime() {
    if (!shownSince) return;
    var secs = Math.round((Date.now() - shownSince) / 1000);
    shownSince = document.visibilityState === 'visible' ? Date.now() : 0;
    if (secs > 0) queue.push({ k: 'time', n: Math.min(secs, 600) });
  }

  function flush(leaving) {
    takeTime();
    if (!queue.length || !session) return;
    var batch = queue.splice(0, 60);
    try {
      fetch(URL_, {
        method: 'POST',
        keepalive: !!leaving,
        headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY },
        body: JSON.stringify({ p_device: device, p_session: session, p_events: batch })
      }).catch(noop);
    } catch (e) { /* never break the page */ }
  }

  function add(e) { touchSession(); push(e); }

  // The quiz's scope, as a short word ("u2" is a unit quiz, "mock" the timed test, ...).
  function mode(scope) {
    scope = String(scope || '');
    if (scope === 'all') return 'full';
    if (/^u\d+$/.test(scope)) return 'unit';
    if (scope === 'mock') return 'timed';
    if (scope === 'missed' || /^mu\d+$/.test(scope)) return 'mistakes';
    if (/^q\d+$/.test(scope)) return 'single';
    return /^[a-z]{1,20}$/.test(scope) ? scope : 'other';
  }
  function unitOf(scope) { var m = /^m?u(\d+)$/.exec(String(scope || '')); return m ? Number(m[1]) : undefined; }
  function num(u) { u = Number(u); return isFinite(u) ? u : undefined; }

  api.page = function (page, unit) { add({ k: 'page', p: page, u: num(unit) }); };
  api.answer = function (unit, question, ok) { add({ k: 'answer', u: num(unit), r: String(question || '').slice(0, 300), ok: !!ok }); };
  api.card = function (unit, known) { add({ k: 'card', u: num(unit), ok: !!known }); };
  api.quizStart = function (scope, total) { add({ k: 'quiz_start', p: mode(scope), u: unitOf(scope), t: total }); };
  api.quizDone = function (scope, right, total) { add({ k: 'quiz_done', p: mode(scope), u: unitOf(scope), n: right, t: total }); };
  api.gameStart = function (game) { add({ k: 'game_start', p: game }); };
  api.gameDone = function (game, secs) { add({ k: 'game_done', p: game, n: Math.round(secs || 0) }); };

  touchSession();
  setInterval(function () { if (document.visibilityState === 'visible') { touchSession(); flush(false); } }, FLUSH_MS);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { shownSince = Date.now(); touchSession(); }
    else flush(true);
  });
  window.addEventListener('pagehide', function () { flush(true); });
})();
