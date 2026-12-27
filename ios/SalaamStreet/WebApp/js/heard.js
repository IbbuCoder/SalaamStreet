/* SalaamStreet — heard.js (classic script, 3.0.6)
   "How did you hear about SalaamStreet?" — asked once:
   • on a new device: the first time SalaamStreet opens there (nothing saved
     yet, SS.freshDevice), after the person has had a moment with the app —
     20 seconds, or when they open a second page, whichever comes first;
   • when someone creates an account (a new account, under a day old), unless
     they already answered on this device or on another one (the server
     remembers THAT an account was asked, never what it said).
   One tap answers; Skip, ✕, Esc or tapping outside skips. Either way this
   device isn't asked again (except: a device that skipped is asked once more
   when an account is created on it).
   Only the day, the answer and the total are counted (app_heard): no id, IP
   address or device details. Never on crawlers, Kids devices, a banned
   account, the Admin Panel, or while another dialog is open. Answers that
   couldn't be sent (offline) are sent the next time the app opens. */
(function () {
  "use strict";
  window.SS = window.SS || {};
  var $ = function (id) { return document.getElementById(id); };
  function t(k) { return SS.i18n.t(k); }
  function esc(s) { return SS.esc(s); }
  var CFG = SS.CONFIG || {};

  /** The answers, in the order shown. Keep in step with public.heard_sources(). */
  var SOURCES = ["search", "friend", "mosque", "instagram", "tiktok", "youtube", "whatsapp", "appstore", "ai", "other"];
  /** An icon for each answer (from the app's own icon set). */
  var ICONS = { search: "search", friend: "users", mosque: "mosque", instagram: "camera", tiktok: "volume", youtube: "play",
    whatsapp: "chat", appstore: "apple", ai: "sparkle", other: "globe" };
  var KEY = "heard";           // SS.store: { at, source, via, sent, signup } — this device's answer
  var DELAY = 20000;           // a new device is asked after 20 s (or on its second page)
  var NEW_ACCOUNT_MS = 24 * 3600000; // an account this young was just created (email links can take a while)
  var RETRY_MS = 3000;         // while something is in the way, look again this often
  var NOT_ON = { admin: 1 };   // pages it never covers

  var pending = null;          // "device" | "signup" — what's waiting to be asked
  var timer = null, showing = false;
  var deviceReady = false;     // a new device has had its look around (20 s or a second page)

  function configured() { return !!(CFG.supabaseUrl && CFG.supabaseAnonKey); }
  function base() { return CFG.supabaseUrl.replace(/\/+$/, ""); }
  function signedIn() { return !!(SS.account && SS.account.signedIn()); }
  function saved() { var h = SS.store.get(KEY); return h && typeof h === "object" && h.at ? h : null; }
  function kidsDevice() { var d = SS.store.get("kids:device"); return !!(d && typeof d === "object"); }
  function restricted() { return !!(SS.standing && SS.standing.restricted && SS.standing.restricted()); }

  /** The signed-in account was created in the last day. */
  function newAccount() {
    var u = signedIn() && SS.account.user && SS.account.user();
    var at = u && Date.parse(u.created_at);
    return !!at && Date.now() - at >= -60000 && Date.now() - at < NEW_ACCOUNT_MS;
  }

  /* ── Sending ──────────────────────────────────────────────────── */
  function anon(fn, args) {
    return fetch(base() + "/rest/v1/rpc/" + fn, {
      method: "POST", headers: { apikey: CFG.supabaseAnonKey, "content-type": "application/json" }, body: JSON.stringify(args || {}),
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok) throw Object.assign(new Error((j && j.message) || "http " + r.status), { status: r.status });
        return j;
      });
    });
  }
  /** As the signed-in account when there is one (so it isn't asked again elsewhere), else anonymously. */
  function rpc(fn, args) {
    if (!signedIn() || !SS.account.client) return anon(fn, args);
    return SS.account.client().then(function (c) {
      return c.rpc(fn, args).then(function (r) { if (r.error) throw r.error; return r.data; });
    });
  }
  var sending = false;
  function markSent(at) { var cur = saved(); if (cur && cur.at === at && !cur.sent) { cur.sent = true; SS.store.set(KEY, cur); } }
  function send() {
    var h = saved();
    if (!h || h.sent || sending || !configured()) return;
    if (Date.now() - h.at > 30 * 86400000) return markSent(h.at); // a month offline: let it go
    // A sign-up answer needs the account; signed out by now, it counts as this device's answer.
    var via = h.via === "signup" && signedIn() ? "signup" : "device";
    sending = true;
    rpc("app_heard", { p_source: h.source, p_via: via }).then(function () {
      sending = false;
      markSent(h.at);
    }, function (e) {
      sending = false;
      // Refused (a bad answer, say) is dropped. Tried again next open: no connection, a server
      // error, or the function not deployed yet (404 / PGRST202).
      var code = e && String(e.code || ""), status = e && e.status;
      if (code === "PGRST202" || status === 404) return;
      if ((status >= 400 && status < 500) || /^[0-9A-Z]{5}$/.test(code)) markSent(h.at);
    });
  }

  function answer(source) {
    var prev = saved();
    var via = signedIn() && newAccount() ? "signup" : "device";
    SS.store.set(KEY, { at: Date.now(), source: source, via: via, sent: false, signup: via === "signup" || !!(prev && prev.signup) });
    send();
  }

  /* ── The sheet ────────────────────────────────────────────────── */
  function draw() {
    var ic = function (n) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; };
    $("heard-body").innerHTML =
      '<div class="sheet-handle" aria-hidden="true"></div>' +
      '<button class="icon-btn heard-x" type="button" data-heard="skip" aria-label="' + esc(t("heard.skip")) + '">' + ic("x") + "</button>" +
      '<div class="heard-top">' +
        '<span class="heard-badge" aria-hidden="true">' + ic("sparkle") + "</span>" +
        '<h2 id="heard-h" tabindex="-1" autofocus>' + esc(t("heard.title")) + "</h2>" +
        '<p class="muted" id="heard-sub">' + esc(t("heard.text")) + "</p></div>" +
      '<div class="heard-scroll"><div class="heard-list" role="group" aria-labelledby="heard-h">' + SOURCES.map(function (s) {
        return '<button class="heard-opt" type="button" data-heard="' + s + '">' +
          '<span class="heard-opt-ic" aria-hidden="true">' + ic(ICONS[s]) + "</span>" +
          '<span class="heard-opt-t">' + esc(t("heard." + s)) + "</span>" +
          '<span class="heard-opt-ok" aria-hidden="true">' + ic("check") + "</span></button>";
      }).join("") + "</div></div>" +
      '<p class="heard-private">' + ic("lock") + "<span>" + esc(t("heard.private")) + "</span></p>" +
      '<button class="btn btn-ghost heard-skip" type="button" data-heard="skip">' + esc(t("heard.skip")) + "</button>";
  }

  /** Nothing else is in the way right now. */
  function canShow() {
    if (document.hidden || showing) return false;
    if (document.querySelector("dialog[open]")) return false;
    if (NOT_ON[SS.currentView && SS.currentView()]) return false;
    if (kidsDevice() || restricted()) return false;
    var dlg = $("heard-dialog");
    return !!(dlg && typeof dlg.showModal === "function");
  }

  /** Still worth asking for what's pending? */
  function stillWanted() {
    if (pending === "device") return !saved();
    if (pending === "signup") { var h = saved(); return signedIn() && newAccount() && !(h && (h.signup || h.source !== "skip")); }
    return false;
  }

  function tryShow() {
    clearTimeout(timer); timer = null;
    if (!pending) return;
    deviceReady = true; // only timers call this: the 20 seconds (or the second page) are up
    if (!stillWanted()) { pending = null; return; }
    if (!canShow()) {
      // Something's in the way (on a new device, usually the location question on Home):
      // keep looking — and a closing dialog looks again straight away (below).
      timer = setTimeout(tryShow, RETRY_MS);
      return;
    }
    show();
  }

  function show() {
    var dlg = $("heard-dialog");
    draw();
    showing = true;
    var done = false;
    function pick(source, btn) {
      if (done) return;
      done = true;
      answer(source);
      if (source === "skip" || !btn || !dlg.open) { if (dlg.open) dlg.close(); return; }
      // A moment to see the tick on what they chose, then thank them.
      btn.classList.add("picked");
      btn.setAttribute("aria-pressed", "true");
      dlg.classList.add("heard-done");
      setTimeout(function () { if (dlg.open) dlg.close(); SS.toast(t("heard.thanks")); }, 450);
    }
    dlg.onclick = function (e) {
      var b = e.target.closest && e.target.closest("[data-heard]");
      if (b) pick(b.getAttribute("data-heard"), b);
    };
    // Only ✕ or Skip close it: not Esc (a tap outside is ignored in js/app.js, data-stay).
    dlg.oncancel = function (e) { e.preventDefault(); };
    dlg.addEventListener("close", function closed() {
      dlg.removeEventListener("close", closed);
      showing = false;
      pending = null;
      dlg.classList.remove("heard-done");
      pick("skip"); // closed some other way (the browser insisting on Esc): skipped — does nothing after an answer
    });
    if (SS.openDialog) SS.openDialog(dlg); else dlg.showModal();
  }

  function want(kind, delay) {
    if (pending === "signup" && kind === "device") return; // the sign-up question covers it
    pending = kind;
    clearTimeout(timer);
    timer = setTimeout(tryShow, delay);
  }

  /** Just signed in: a brand-new account that wasn't asked yet is asked once. */
  function onSignedIn() {
    if (!newAccount()) return;
    var h = saved();
    if (h && h.signup) return; // asked at sign-up here already
    if (h && h.source !== "skip") {
      // Answered here as a guest: not asked again, but the account remembers it was, for its other devices.
      rpc("app_heard_seen", {}).then(function () {
        var cur = saved(); if (cur) { cur.signup = true; SS.store.set(KEY, cur); }
      }, function () { /* tried again next open */ });
      return;
    }
    rpc("app_heard_asked", {}).then(function (asked) {
      if (asked === true) {
        // Asked on another device: remember here too, so this device doesn't ask.
        if (!saved()) SS.store.set(KEY, { at: Date.now(), source: "skip", via: "signup", sent: true, signup: true });
        else { var cur = saved(); cur.signup = true; SS.store.set(KEY, cur); }
        if (pending) { pending = null; clearTimeout(timer); }
        return;
      }
      want("signup", 2500); // after the welcome toast and any Rules/merge dialog
    }, function () {
      // Couldn't check (offline, or the server not updated yet): ask anyway — asking twice beats never asking.
      want("signup", 2500);
    });
  }

  SS.heard = {
    SOURCES: SOURCES,
    /** For tests: ask now (whatever is pending, else as a new device). */
    askNow: function (kind) { pending = kind || pending || "device"; deviceReady = true; tryShow(); },
  };

  SS.heardBoot = function () {
    if (!configured() || SS.isBot()) return;
    send(); // an answer from last time that didn't reach the server
    if (SS.freshDevice && !saved()) {
      want("device", DELAY);
      // A second page counts as "had a look around": ask a moment after it opens.
      var first = location.hash;
      window.addEventListener("hashchange", function onHash() {
        if (location.hash === first) return;
        window.removeEventListener("hashchange", onHash);
        deviceReady = true;
        if (pending === "device") { clearTimeout(timer); timer = setTimeout(tryShow, 1500); }
      });
    }
    window.addEventListener("hashchange", function () {
      // Gave up while something was in the way: try again on the next page.
      if (pending && !timer && !showing) timer = setTimeout(tryShow, 1500);
    });
    // Another dialog just closed (the location question, say): ask a moment later instead of waiting.
    document.addEventListener("close", function (e) {
      if (!pending || showing || !e.target || e.target.id === "heard-dialog") return;
      if (pending === "device" && !deviceReady) return; // a new device still gets its 20 seconds / second page
      clearTimeout(timer); timer = setTimeout(tryShow, 1200);
    }, true);
    document.addEventListener("ss:auth", function (e) {
      if (e.detail && e.detail.signedIn) onSignedIn();
    });
    if (signedIn()) onSignedIn(); // a sign-in restored before this ran
  };
})();
