/* SalaamStreet — admin.js (classic script, loaded only on #/admin)
   The Admin Panel (3.0.1), on the website and in the iPhone app, over one Edge
   Function (backend/functions/admin):
   • Overview — accounts, sign-ups by day, how people sign in, what they use,
     SalaamStreet AI today, the newest accounts, and anything flagged.
   • Users — search and filter every account; open one to see what it uses
     (counts only, never what anyone wrote) and to ban, unban, sign out
     everywhere, flag, pause SalaamStreet AI for it, or delete it.
   • Flags — sign-ups whose email or name contains a listed word, accounts
     flagged by hand, and SalaamStreet AI warnings and pauses; plus the word
     list and the switch that refuses matching sign-ups outright.
   • AI — SalaamStreet AI's main switches and limits (the Lab, #/lab, has the rest).
   • MSA — the NVHS MSA's numbers and latest posts (take one down if needed).
   • Admins — who can open this panel (each signs in with Google).
   • Log — every admin action: who, when, to which account.
   3.0.2:
   • Bans and warnings give a Community Rules reason (shown to the person,
     with an optional message) and a private note; a ban can also block the
     email from making a new account. Banned people can still sign in, see why
     and appeal; their account's online features are off (3.0.3).
   • Appeals — answer them (lift the ban or deny, with a reply).
   • Blocked emails (in Flags), bulk actions and CSV downloads (Users, Log),
     the Home banner (Banner), and the panel refreshes itself every 30 s.
   3.1.3:
   • Shop — the products on shop.salaamstreet.com: add, edit, move, hide and
     delete them, with photos, and the shop's beta note. This tab talks to
     the database directly with the admin's own session; Postgres checks the
     same admin list on every change (public.shop_is_admin()).
   • Printify — links, providers, costs and profit for each shop
     product. Admins only: Postgres refuses everyone else, even for reading.

   • Hiding the page is NOT the protection: every request carries the
     person's own Supabase session token and the server decides
     (backend/functions/admin/core.js and the public.admin_* database
     functions, which check the admin list again). This page only shows what
     the server returns. English only, like the AI Testing Lab.
   • Routes: #/admin, #/admin/<tab>, #/admin/user/<id> (opens one account). */
(function () {
  "use strict";
  window.SS = window.SS || {};
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return SS.esc(s); }
  function icon(n) { return SS.ui.icon(n); }
  var CFG = SS.CONFIG || {};

  var TABS = [
    ["overview", "Overview", "grid"], ["analytics", "Analytics", "chart"], ["finals", "Finals", "target"], ["users", "Users", "users"], ["flags", "Flags", "info"], ["appeals", "Appeals", "chat"],
    ["ai", "AI", "sparkle"], ["msa", "MSA", "mosque"], ["banner", "Banner", "bell"], ["shop", "Shop", "bag"], ["printify", "Printify", "chart"], ["admins", "Admins", "lock"], ["log", "Log", "scroll"],
  ];
  /** The Community Rules' ban reasons (public.ban_reasons(); the person sees them in their own language). */
  var REASONS = [["offensive_name", "Offensive name or email"], ["ai_abuse", "Hateful, sexual or disrespectful use of SalaamStreet AI"],
    ["ai_rules", "Repeatedly breaking SalaamStreet AI's rules"], ["impersonation", "Impersonation"], ["msa_post", "Inappropriate MSA posts"],
    ["fake_accounts", "Extra or fake accounts"], ["hacking", "Hacking or abusing the app"], ["other", "Other (write the reason in the message)"]];
  function reasonLabel(code) { for (var i = 0; i < REASONS.length; i++) if (REASONS[i][0] === code) return REASONS[i][1].replace(/ \(write.*\)$/, ""); return code || "—"; }
  var REFRESH_MS = 30000;
  var FILTERS = [["all", "All"], ["flagged", "Flagged"], ["banned", "Banned"], ["new", "New (7 days)"], ["never", "Never signed in"],
    ["unconfirmed", "Unconfirmed"], ["admins", "Admins"]];
  var ACTION_LABEL = {
    ban: "Banned", unban: "Unbanned", sign_out: "Signed out everywhere", "delete": "Deleted account", flag_add: "Flagged",
    flag_dismiss: "Dismissed flag", flag_reopen: "Reopened flag", ai_pause: "Paused SalaamStreet AI", ai_restore: "Restored SalaamStreet AI",
    screening: "Changed sign-up screening", word_add: "Added a screened word", word_remove: "Removed a screened word",
    admin_add: "Added an admin", admin_remove: "Removed an admin", ai_settings: "Changed AI settings",
    msa_post_delete: "Took down an MSA post", denied: "Refused (not an admin)",
    warn: "Warned", appeal: "Appealed a ban", appeal_accept: "Accepted an appeal (ban lifted)", appeal_deny: "Turned down an appeal",
    email_block: "Blocked an email", email_unblock: "Unblocked an email", shop_add: "Added a shop product", shop_edit: "Edited a shop product", shop_delete: "Deleted a shop product", shop_beta: "Changed the shop's beta note",
    printify_add: "Added a Printify product", printify_edit: "Edited a Printify product", printify_delete: "Removed a Printify product",
    banner_on: "Showed the Home banner", banner_off: "Hid the Home banner",
  };

  var st = { ready: false, me: null, tab: "overview", finDays: 7, fin: null, users: null, q: { search: "", filter: "all" }, log: null, showWords: false, openId: "",
    sel: {}, appeals: "open", timer: 0 };

  /* ── Server ───────────────────────────────────────────────────── */
  function fnUrl() { return CFG.supabaseUrl.replace(/\/+$/, "") + "/functions/v1/admin"; }
  function accessToken() {
    if (!SS.account || !SS.account.configured()) return Promise.resolve("");
    SS.account.restore();
    if (!SS.account.signedIn() && !SS.account.hasStoredSession()) return Promise.resolve("");
    return SS.account.client().then(function (c) { return c.auth.getSession(); })
      .then(function (r) { return (r.data && r.data.session && r.data.session.access_token) || ""; }, function () { return ""; });
  }
  /** POST to the Edge Function. Always resolves to { ok, error?, message?, http }. */
  function api(action, extra) {
    return accessToken().then(function (tok) {
      if (!tok) return { ok: false, error: "signed_out", http: 401 };
      var headers = { apikey: CFG.supabaseAnonKey, "content-type": "application/json", authorization: "Bearer " + tok };
      return fetch(fnUrl(), {
        method: "POST",
        headers: headers,
        body: JSON.stringify(Object.assign({ action: action }, extra || {})),
      }).then(function (r) {
        return r.text().then(function (txt) {
          var j = null;
          try { j = JSON.parse(txt); } catch (e) { j = null; }
          if (!j || typeof j.ok !== "boolean") {
            return { ok: false, http: r.status, error: r.status === 404 ? "not_deployed" : "bad_response",
              message: r.status === 404 ? "The admin function isn't deployed yet. Run Actions → Deploy Supabase (backend/README-backend.md)."
                : "The server sent an unexpected reply (HTTP " + r.status + ")." };
          }
          j.http = r.status;
          return j;
        });
      }, function () {
        return { ok: false, error: "unreachable", http: 0,
          message: navigator.onLine === false ? "You're offline. The Admin Panel needs a connection." : "Couldn't reach the server. Check your connection and try again." };
      });
    });
  }

  /* ── Formatting ───────────────────────────────────────────────── */
  function int(n) { return n == null ? "—" : Number(n).toLocaleString("en-US"); }
  function money(n) {
    if (n == null || isNaN(n)) return "—";
    return Number(n) === 0 ? "$0.00" : n < 0.01 ? "$" + Number(n).toFixed(4) : "$" + Number(n).toFixed(2);
  }
  function when(iso) {
    if (!iso) return "—";
    try { return new Date(iso).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); } catch (e) { return String(iso); }
  }
  function ago(iso) {
    if (!iso) return "never";
    var s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (isNaN(s)) return "—";
    if (s < 0) return "in " + until(iso);
    if (s < 60) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    if (s < 86400 * 30) return Math.round(s / 86400) + " days ago";
    return when(iso);
  }
  function until(iso) {
    var d = (new Date(iso).getTime() - Date.now()) / 86400000;
    if (d > 3650) return "until unbanned";
    return d >= 1 ? Math.round(d) + " days" : Math.max(1, Math.round(d * 24)) + " h";
  }
  function who(u) { return u.email || (u.phone ? "+" + String(u.phone).replace(/^\+/, "") : "(no email)"); }
  /** "nigger" → "n••••r": screened words are shown masked unless "Show words" is on. */
  function mask(w) {
    w = String(w || "");
    if (st.showWords || w.length < 3) return w;
    return w.charAt(0) + new Array(w.length - 1).join("•") + w.charAt(w.length - 1);
  }
  function provider(p) { return { google: "Google", apple: "Apple", email: "Email", phone: "Phone" }[p] || (p ? p.charAt(0).toUpperCase() + p.slice(1) : "—"); }
  function badge(cls, text) { return '<span class="badge ' + cls + '">' + esc(text) + "</span>"; }
  function stat(label, value, cls) { return "<div" + (cls ? ' class="' + cls + '"' : "") + "><dt>" + esc(label) + "</dt><dd>" + esc(value) + "</dd></div>"; }
  function badges(u) {
    return (u.admin ? badge("badge-ok", "Admin") : "") + (u.flagged ? badge("badge-warn", "Flagged") : "") +
      (u.banned_until ? badge("badge-danger", "Banned · " + until(u.banned_until) + (u.ban_reason ? " · " + reasonLabel(u.ban_reason) : "")) : "") +
      (u.appeal_open ? badge("badge-warn", "Appealing") : "") +
      (u.warnings ? badge("badge-muted", u.warnings + " warning" + (u.warnings === 1 ? "" : "s")) : "") +
      (u.confirmed === false ? badge("badge-muted", "Unconfirmed") : "");
  }
  function userRow(u, extra) {
    var initial = (who(u).replace(/^\+/, "").charAt(0) || "?").toUpperCase();
    return '<button class="adm-user" type="button" data-user="' + esc(u.id) + '">' +
      '<span class="adm-av" aria-hidden="true">' + esc(initial) + "</span>" +
      '<span class="adm-user-main"><span class="adm-user-top"><b>' + esc(who(u)) + "</b>" + badges(u) + "</span>" +
      '<span class="muted adm-user-sub">' + esc(provider(u.provider) + " · joined " + ago(u.created_at) + " · last sign-in " + ago(u.last_sign_in_at)) +
        (extra ? " · " + extra : "") + "</span></span>" + icon("chev-r") + "</button>";
  }

  /* ── Shell ────────────────────────────────────────────────────── */
  function shell() {
    var root = $("admin-root");
    if (root.getAttribute("data-built")) return;
    root.setAttribute("data-built", "1");
    root.innerHTML =
      '<header class="page-head lab-head"><span class="lab-logo" aria-hidden="true">' + icon("lock") + "</span>" +
      '<div><h1 id="adm-h" tabindex="-1">Admin Panel</h1><p>Private · admins only. Every change is recorded in the Log.</p></div>' +
      "</header>" +
      '<div id="adm-gate" aria-live="polite"></div>' +
      '<div id="adm-app" class="stack" hidden>' +
        '<nav class="adm-tabs" aria-label="Admin sections">' + TABS.map(function (t) {
          return '<a class="chip" href="#/admin/' + t[0] + '" data-tab="' + t[0] + '">' + icon(t[2]) + "<span>" + t[1] + '</span><span class="adm-count" data-count="' + t[0] + '" hidden></span></a>';
        }).join("") + "</nav>" +
        '<p class="lab-err" id="adm-err" role="alert" hidden></p>' +
        '<div id="adm-panel" class="stack" aria-live="polite"></div>' +
      "</div>";
    $("adm-panel").addEventListener("click", onPanelClick);
    $("adm-panel").addEventListener("submit", onPanelSubmit);
    $("adm-panel").addEventListener("change", onPanelChange);
    $("admin-dialog").addEventListener("close", function () {
      if (this.open) return; // closed and opened again (another account) before this event arrived
      st.openId = "";
      if (/^#\/admin\/user\//.test(location.hash)) try { history.replaceState(null, "", "#/admin/users"); } catch (e) { /* file:// */ }
    });
  }
  function gate(kind, msg) {
    var g = $("adm-gate");
    $("adm-app").hidden = kind !== "ok";
    if (kind === "ok") { g.innerHTML = ""; return; }
    var html = '<div class="card lab-gate"><p>' + esc(msg) + "</p>";
    if (kind === "signin") html += '<button class="btn" id="adm-signin" type="button">' + icon("google") + "<span>Sign in with Google</span></button>";
    if (kind === "denied") html += '<button class="btn btn-outline" id="adm-switch" type="button">' + icon("logout") + "<span>Use another account</span></button>";
    if (kind === "retry") html += '<button class="btn btn-outline" id="adm-retry" type="button">' + icon("refresh") + "<span>Try again</span></button>";
    g.innerHTML = html + "</div>";
    if ($("adm-signin")) $("adm-signin").onclick = function () { SS.account.openSignIn(); waitForSignIn(); };
    if ($("adm-switch")) $("adm-switch").onclick = function () {
      Promise.resolve(SS.account.signOut()).then(function () { gate("signin", "Sign in with your admin Google account."); waitForSignIn(); });
    };
    if ($("adm-retry")) $("adm-retry").onclick = start;
  }
  var waitTimer = 0;
  function waitForSignIn() {
    clearInterval(waitTimer);
    waitTimer = setInterval(function () {
      if (SS.currentView() !== "admin") return clearInterval(waitTimer);
      if (SS.account.signedIn()) { clearInterval(waitTimer); start(); }
    }, 800);
  }
  function showErr(msg) { var e = $("adm-err"); if (!e) return; e.textContent = msg || ""; e.hidden = !msg; }
  /** A failed request: sign-in problems go back to the gate; anything else shows above the panel. */
  function failed(r) {
    if (r.error === "signed_out" || r.error === "invalid_session") { st.ready = false; gate("signin", "Your sign-in has ended. Sign in again with your admin Google account."); waitForSignIn(); return; }
    if (r.error === "forbidden") { st.ready = false; gate("denied", r.message || "This account can't use the Admin Panel."); remember(false); return; }
    showErr(r.message || "Something went wrong. Try again.");
  }
  /** Settings shows the Admin Panel link only to admins (js/app.js reads this). */
  function remember(isAdmin, count) {
    var u = SS.account && SS.account.user();
    try { localStorage.setItem("ss.adminCheck", JSON.stringify({ uid: u ? u.id : "", admin: !!isAdmin, at: Date.now(), count: count || 0 })); } catch (e) { /* private mode */ }
  }
  /** True when another page has loaded SalaamStreet inside a frame (or we can't tell). */
  function framed() {
    try { return window.top !== window.self; } catch (e) { return true; }
  }
  function start() {
    // Clickjacking guard: never run the Admin Panel inside someone else's page, where a
    // hidden frame could trick a signed-in admin into clicking Ban or Delete.
    if (framed()) { gate("none", "For safety, the Admin Panel only opens in its own tab. Open salaamstreet.com/#/admin directly."); return; }
    if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) { gate("none", "Accounts aren't set up on this copy of SalaamStreet, so the Admin Panel can't be used here."); return; }
    gate("retry", "Checking your account…");
    var b = $("adm-gate").querySelector("button");
    if (b) b.hidden = true;
    api("me").then(function (r) {
      if (!r.ok) {
        if (r.error === "signed_out" || r.error === "invalid_session") { gate("signin", "Sign in with your admin Google account to open the Admin Panel."); waitForSignIn(); }
        else if (r.error === "forbidden") { gate("denied", r.message || "This account can't use the Admin Panel."); remember(false); }
        else gate("retry", r.message || "Couldn't open the Admin Panel.");
        return;
      }
      st.me = r; st.ready = true;
      remember(true, (r.open_flags || 0) + (r.open_appeals || 0));
      if (SS.standing && SS.standing.refreshAdminLink) SS.standing.refreshAdminLink();
      gate("ok");
      counts({ flags: r.open_flags, appeals: r.open_appeals });
      draw();
    });
  }
  function counts(c) {
    Object.keys(c).forEach(function (k) {
      var el = document.querySelector('[data-count="' + k + '"]');
      if (el) { el.textContent = c[k] > 99 ? "99+" : String(c[k] || ""); el.hidden = !c[k]; }
    });
  }

  /* ── Tabs ─────────────────────────────────────────────────────── */
  function draw() {
    showErr("");
    [].forEach.call(document.querySelectorAll(".adm-tabs [data-tab]"), function (a) {
      var on = a.getAttribute("data-tab") === st.tab;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    var p = $("adm-panel");
    p.innerHTML = '<div class="card"><p class="muted">Loading…</p></div>';
    if (st.tab !== "users") st.sel = {};
    (VIEWS[st.tab] || drawOverview)();
    if (st.openId) openUser(st.openId);
    autoRefresh();
  }
  var VIEWS = {};
  /** Overview, Analytics, Flags and Appeals refresh themselves while the page is open — never while you're typing or an account is open. */
  function autoRefresh() {
    clearInterval(st.timer);
    if (["overview", "analytics", "finals", "flags", "appeals"].indexOf(st.tab) === -1) return;
    st.timer = setInterval(function () {
      if (SS.currentView() !== "admin") return clearInterval(st.timer);
      var a = document.activeElement, d = $("admin-dialog");
      if (document.hidden || (d && d.open) || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $("adm-panel").contains(a))) return;
      (VIEWS[st.tab] || drawOverview)(true);
    }, REFRESH_MS);
  }
  function card(title, body, extra) {
    return '<section class="card adm-card"><div class="card-title"><h2>' + esc(title) + "</h2>" + (extra || "") + "</div>" + body + "</section>";
  }
  function refreshBtn(what) { return '<button class="btn btn-ghost btn-sm" type="button" data-act="refresh" data-what="' + what + '" aria-label="Refresh" title="Refresh">' + icon("refresh") + "</button>"; }

  /** A bar chart of one number per day (14 or 30 days); with 30, only every fifth day is labelled. */
  function chart(rows, key, label) {
    rows = rows || [];
    var n = rows.length, max = Math.max.apply(null, rows.map(function (d) { return d[key] || 0; }).concat([1]));
    return '<div class="adm-chart" style="grid-template-columns:repeat(' + Math.max(n, 1) + ',1fr)" role="img" aria-label="' + esc(label) + '">' + rows.map(function (d, i) {
      var v = d[key] || 0, day = new Date(d.day + "T12:00:00Z");
      var shown = n <= 14 || (n - 1 - i) % 5 === 0;
      return '<div class="adm-bar" title="' + esc(day.toLocaleDateString([], { month: "short", day: "numeric" }) + ": " + v) + '"><span class="adm-bar-n">' + (n <= 14 && v ? v : "") +
        '</span><span class="adm-bar-fill" style="block-size:' + Math.max(v ? 6 : 2, Math.round(v / max * 100)) + '%"></span><span class="adm-bar-d">' + (shown ? day.getUTCDate() : "&nbsp;") + "</span></div>";
    }).join("") + "</div>";
  }
  function alerts(r) {
    return (r.open_flags ? '<a class="card adm-alert" href="#/admin/flags">' + icon("info") + "<span><b>" + int(r.open_flags) + " account" + (r.open_flags === 1 ? "" : "s") +
        " flagged</b><br><span class=\"muted\">Their email or name contains a screened word, or an admin flagged them. Review them.</span></span>" + icon("chev-r") + "</a>" : "") +
      (r.open_appeals ? '<a class="card adm-alert" href="#/admin/appeals">' + icon("chat") + "<span><b>" + int(r.open_appeals) + " appeal" + (r.open_appeals === 1 ? "" : "s") +
        " waiting</b><br><span class=\"muted\">Banned people asking for their ban to be lifted. Answer them.</span></span>" + icon("chev-r") + "</a>" : "") +
      (r.notice ? '<a class="card adm-alert adm-alert-info" href="#/admin/banner">' + icon("bell") + "<span><b>The Home banner is showing</b><br><span class=\"muted\">" + esc(r.notice.text) + "</span></span>" + icon("chev-r") + "</a>" : "");
  }

  /** 3.0.5: only what needs you or tells you how today is going; every other number is on Analytics. */
  function drawOverview() {
    api("overview").then(function (r) {
      if (st.tab !== "overview") return;
      if (!r.ok) return failed(r);
      counts({ flags: r.open_flags, appeals: r.open_appeals });
      remember(true, (r.open_flags || 0) + (r.open_appeals || 0));
      var ai = r.ai || {};
      $("adm-panel").innerHTML = alerts(r) +
        card("Today", '<dl class="lab-stats">' + stat("Accounts", int(r.accounts)) + stat("New today", int(r.new_today)) +
          stat("Signed in today", int(r.active_today)) + stat("Guests today", int(r.guests_today)) + "</dl>",
          '<span class="muted lab-small">Updated ' + esc(ago(r.at)) + "</span>" + refreshBtn("overview")) +
        card("Sign-ups · last 14 days", chart(r.signups_14d, "n", "Sign-ups per day for the last 14 days")) +
        card("SalaamStreet AI today", '<div class="lab-badges">' + (r.ai_enabled ? badge("badge-ok", "On and open") : badge("badge-warn", "Off or closed")) + "</div>" +
          '<dl class="lab-stats">' + stat("Questions today", int(ai.today_requests)) + stat("People today", int(ai.people_today)) + stat("Errors today", int(ai.today_errors)) + "</dl>",
          '<a class="btn btn-ghost btn-sm" href="#/admin/ai">Settings</a>') +
        card("Newest accounts", '<div class="adm-list">' + ((r.recent || []).map(function (u) { return userRow(u); }).join("") || '<p class="muted">No accounts yet.</p>') + "</div>",
          '<a class="btn btn-ghost btn-sm" href="#/admin/users">All users</a>') +
        '<a class="card adm-alert adm-alert-info" href="#/admin/analytics">' + icon("chart") + "<span><b>More numbers in Analytics</b><br><span class=\"muted\">Guests, growth, sign-in methods, languages, reminders and what people use.</span></span>" + icon("chev-r") + "</a>" +
        (r.block_signups ? "" : '<p class="muted lab-small">Sign-up screening flags matching accounts for you to review. To refuse them outright, turn it on in Flags.</p>');
    });
  }

  var LANGS = { en: "English", ar: "Arabic", ur: "Urdu", bn: "Bengali", id: "Indonesian", tr: "Turkish", fr: "French", ru: "Russian" };
  /** 3.0.6: "How did you hear about SalaamStreet?" — answers (js/heard.js), most first. */
  var HEARD = { search: "Google / search", friend: "Friend or family", mosque: "Mosque / MSA", instagram: "Instagram", tiktok: "TikTok",
    youtube: "YouTube", whatsapp: "WhatsApp", appstore: "App Store", ai: "ChatGPT / AI", other: "Somewhere else", skip: "Skipped" };
  function heardCard(rows, since) {
    rows = rows || [];
    var answered = rows.filter(function (x) { return x.source !== "skip"; });
    var total = answered.reduce(function (a, x) { return a + (+x.total || 0); }, 0);
    var skipped = rows.filter(function (x) { return x.source === "skip"; }).reduce(function (a, x) { return a + (+x.total || 0); }, 0);
    var when = since ? new Date(since + "T12:00:00Z").toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }) : "";
    var body = !answered.length ? '<p class="muted">No answers yet.</p>' :
      '<div class="adm-heard">' + answered.map(function (x) {
        var pct = total ? Math.round(x.total / total * 100) : 0;
        return '<div class="adm-heard-row"><div class="row-between"><b>' + esc(HEARD[x.source] || x.source) + "</b><span>" + int(x.total) + " · " + pct + "%</span></div>" +
          '<div class="adm-heard-bar" aria-hidden="true"><span style="inline-size:' + pct + '%"></span></div>' +
          '<p class="muted lab-small">7 days ' + int(x.d7) + " · 30 days " + int(x.d30) + " · new devices " + int(x.device) + " · sign-ups " + int(x.signup) + "</p></div>";
      }).join("") + "</div>";
    return card("How people heard about us", body +
      '<p class="muted lab-small">Asked once on a new device and when someone creates an account. ' + int(total) + " answered, " + int(skipped) + " skipped. " +
      "Only the answer and the day are kept — nothing that identifies anyone." + (when ? " Counting since " + esc(when) + "." : "") + "</p>");
  }
  function sortedStats(obj, label) {
    obj = obj || {};
    return Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; }).map(function (k) { return stat(label(k), int(obj[k])); }).join("");
  }
  /** 3.0.5: every number the app keeps, in one place. Counts only — never anyone's data. */
  function drawAnalytics() {
    api("analytics").then(function (r) {
      if (st.tab !== "analytics") return;
      if (!r.ok) return failed(r);
      var v = r.visits || {}, a = r.accounts || {}, rem = r.reminders || {}, f = r.features || {}, ai = r.ai || {}, m = r.moderation || {};
      var lang = function (k) { return LANGS[k] || k.toUpperCase(); };
      var since = v.since ? new Date(v.since + "T12:00:00Z").toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }) : "";
      $("adm-panel").innerHTML =
        card("Visits", '<dl class="lab-stats">' + stat("Guests today", int(v.guests_today)) + stat("Guests yesterday", int(v.guests_yesterday)) +
          stat("Guests · 7 days", int(v.guests_7d)) + stat("Guests · 30 days", int(v.guests_30d)) +
          stat("Accounts today", int(v.accounts_today)) + stat("Accounts · 7 days", int(v.accounts_7d)) + "</dl>" +
          '<p class="muted lab-small">An anonymous count: each device adds 1 the first time it opens SalaamStreet that day (UTC), as a guest or signed in. ' +
          "Nothing identifies the device or the person, so 7 and 30 days are visits, not different people." + (since ? " Counting since " + esc(since) + "." : " No visits counted yet.") + "</p>",
          '<span class="muted lab-small">Updated ' + esc(ago(r.at)) + "</span>" + refreshBtn("analytics")) +
        card("Guests per day · last 30 days", chart(r.visits_30d, "guest", "Guest visits per day for the last 30 days")) +
        heardCard(r.heard, r.heard_since) +
        card("Accounts", '<dl class="lab-stats">' + stat("Accounts", int(a.total)) + stat("New today", int(a.new_today)) + stat("New · 7 days", int(a.new_7d)) +
          stat("New · 30 days", int(a.new_30d)) + stat("Signed in today", int(a.active_today)) + stat("Signed in · 7 days", int(a.active_7d)) +
          stat("Signed in · 30 days", int(a.active_30d)) + stat("Never signed in", int(a.never_signed_in)) + stat("Unconfirmed", int(a.unconfirmed)) + "</dl>") +
        card("Sign-ups per day · last 30 days", chart(r.signups_30d, "n", "Sign-ups per day for the last 30 days")) +
        card("How people sign in", '<dl class="lab-stats">' + (sortedStats(r.by_provider, provider) || stat("No accounts yet", "")) + "</dl>") +
        card("App language (accounts)", '<dl class="lab-stats">' + (sortedStats(r.languages, lang) || stat("No accounts yet", "")) + "</dl>") +
        card("Reminder devices", '<dl class="lab-stats">' + stat("Devices", int(rem.devices)) + stat("Prayer reminders", int(rem.prayers)) +
          stat("Friday Al-Kahf", int(rem.kahf)) + stat("Adhkar", int(rem.adhkar)) + stat("Qur'an goal", int(rem.quran)) + "</dl>" +
          ((rem.regions || []).length ? '<h3 class="h-sm">Top regions</h3><dl class="lab-stats">' + rem.regions.map(function (x) { return stat(String(x.tz).replace(/_/g, " "), int(x.n)); }).join("") + "</dl>" : "") +
          (Object.keys(rem.languages || {}).length ? '<h3 class="h-sm">Languages</h3><dl class="lab-stats">' + sortedStats(rem.languages, lang) + "</dl>" : "") +
          '<p class="muted lab-small">Phones and computers that get reminders with SalaamStreet closed, guests and accounts together.</p>') +
        card("What people use", '<dl class="lab-stats">' + stat("Synced items", int(f.synced_items)) + stat("Accounts syncing", int(f.syncing_accounts)) +
          stat("Family: children", int(f.family_children)) + stat("Kids devices", int(f.kids_devices)) + stat("MSA members", int(f.msa_members)) +
          stat("MSA waiting", int(f.msa_pending)) + stat("MSA posts", int(f.msa_posts)) + "</dl>") +
        card("SalaamStreet AI", '<dl class="lab-stats">' + stat("Questions today", int(ai.today_requests)) + stat("People today", int(ai.people_today)) +
          stat("Questions · 7 days", int(ai.week_requests)) + stat("Errors today", int(ai.today_errors)) + stat("Off-topic today", int(ai.off_topic_today)) +
          stat("Paused now", int(ai.banned_now)) + stat("If paid: today", money(ai.today_cost_usd)) + stat("If paid: 7 days", money(ai.week_cost_usd)) +
          stat("Helpful · 7 days", "👍 " + int(ai.helpful_7d) + " · 👎 " + int(ai.unhelpful_7d)) + "</dl>") +
        card("Moderation", '<dl class="lab-stats">' + stat("Banned now", int(m.banned)) + stat("Blocked emails", int(m.blocked_emails)) +
          stat("Warnings · 7 days", int(m.warnings_7d)) + stat("Agreed to the Rules", int(m.rules_accepted)) + stat("Admins", int(m.admins)) + "</dl>");
    });
  }

  /* ── Finals: the PE / Health final study site at /finals ────────── */
  /** What /finals sends (finals/js/stats.js), from public.admin_finals. A random id per device — never a name or account. */
  var FIN_EXAM = "2026-12-17";
  var FIN_RANGES = [[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"]];
  var FIN_PAGES = { home: "Home", units: "Lessons list", unit: "A lesson", flashcards: "Flashcards", test: "Quiz", weak: "Fix my mistakes", games: "Games",
    match: "Matching game", drills: "Math practice", more: "More", saved: "Bookmarks", sheet: "Review sheet", settings: "Settings", feedback: "Feedback",
    install: "Add to Home Screen", "404": "Not found" };
  var FIN_MODES = { full: "Full quiz", unit: "Unit quiz", timed: "Timed test", mistakes: "Fix my mistakes", daily: "Daily 10", study: "Quick study",
    saved: "Bookmarked", game: "Game", single: "One question", other: "Other" };
  var FIN_GAMES = { match: "Matching game", drill: "Math practice" };
  var FIN_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function finOff() { try { return localStorage.getItem("finals-stats-off") === "1"; } catch (e) { return false; } }
  function pct(a, b) { return b ? Math.round(a / b * 100) + "%" : "—"; }
  /** Bars for any list: rows of { label, n }. */
  function bars(rows, label) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.n || 0; }).concat([1]));
    return '<div class="adm-chart" style="grid-template-columns:repeat(' + Math.max(rows.length, 1) + ',1fr)" role="img" aria-label="' + esc(label) + '">' + rows.map(function (r) {
      return '<div class="adm-bar" title="' + esc(r.title + ": " + r.n) + '"><span class="adm-bar-n">' + (r.n || "") + '</span><span class="adm-bar-fill" style="block-size:' +
        Math.max(r.n ? 6 : 2, Math.round((r.n || 0) / max * 100)) + '%"></span><span class="adm-bar-d">' + esc(r.label) + "</span></div>";
    }).join("") + "</div>";
  }
  /** Shares of a whole, biggest first: { key: count }. */
  function shares(obj, names, empty) {
    var keys = Object.keys(obj || {}).sort(function (a, b) { return obj[b] - obj[a]; });
    var total = keys.reduce(function (a, k) { return a + (+obj[k] || 0); }, 0);
    if (!keys.length) return '<p class="muted">' + esc(empty || "Nothing yet.") + "</p>";
    return '<div class="adm-heard">' + keys.map(function (k) {
      var p = total ? Math.round(obj[k] / total * 100) : 0;
      return '<div class="adm-heard-row"><div class="row-between"><b>' + esc((names && names[k]) || k) + "</b><span>" + int(obj[k]) + " · " + p + "%</span></div>" +
        '<div class="adm-heard-bar" aria-hidden="true"><span style="inline-size:' + p + '%"></span></div></div>';
    }).join("") + "</div>";
  }
  function table(head, rows, empty) {
    if (!rows.length) return '<p class="muted">' + esc(empty) + "</p>";
    return '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' + head.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + esc(c == null ? "—" : c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
  }
  function finWhen(iso) { return iso ? new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—"; }
  function drawFinals() {
    api("finals", { days: st.finDays }).then(function (r) {
      if (st.tab !== "finals") return;
      if (!r.ok) return failed(r);
      st.fin = r;
      var t = r.totals || {}, g = r.range || {}, q = r.quizzes || {}, s = r.sources || {}, b = q.buckets || {};
      var range = (FIN_RANGES.filter(function (x) { return x[0] === r.days; })[0] || [0, ""])[1];
      var today = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Chicago" }));
      var left = Math.ceil((new Date(FIN_EXAM + "T00:00:00") - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 864e5);
      var since = r.since ? new Date(r.since).toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }) : "";
      $("adm-panel").innerHTML =
        card("PE / Health final · salaamstreet.com/finals",
          '<div class="adm-filters" role="group" aria-label="Time range">' + FIN_RANGES.map(function (x) {
            return '<button class="chip" type="button" data-act="fin-days" data-days="' + x[0] + '" aria-pressed="' + (st.finDays === x[0]) + '">' + esc(x[1]) + "</button>";
          }).join("") + "</div>" +
          '<dl class="lab-stats">' + stat("Studying now", int(r.live)) + stat("Final in", left > 0 ? left + " day" + (left === 1 ? "" : "s") : left === 0 ? "Today" : "Done") +
          stat("Students today", int(t.devices_today)) + stat("Students · 7 days", int(t.devices_7d)) + stat("Students · 30 days", int(t.devices_30d)) +
          stat("Students · all time", int(t.devices_all)) + stat("New today", int(t.new_today)) + stat("New · 7 days", int(t.new_7d)) +
          stat("Visits today", int(t.sessions_today)) + stat("Visits · 7 days", int(t.sessions_7d)) + "</dl>" +
          '<p class="muted lab-small">A "student" is one phone or computer (a random id made on it, never a name), so one person on two devices counts twice. ' +
          "Days and hours are school time (Chicago)." + (since ? " Counting since " + esc(since) + "." : " Nothing counted yet.") + "</p>",
          '<span class="muted lab-small">Updated ' + esc(ago(r.at)) + "</span>" + refreshBtn("finals")) +
        card("Engagement · " + range, '<dl class="lab-stats">' + stat("Students", int(g.devices)) + stat("Visits", int(g.sessions)) +
          stat("New students", int(g.new_devices)) + stat("Came back on another day", int(g.returning)) + stat("Pages viewed", int(g.page_views)) +
          stat("Pages per visit", g.avg_pages == null ? "—" : g.avg_pages) + stat("Left after 1 page", pct(g.one_page, g.sessions)) +
          stat("Time studying", int(g.minutes) + " min") + stat("Minutes per visit", g.avg_minutes == null ? "—" : g.avg_minutes) + "</dl>") +
        card("Students per day · last 30 days", chart(r.per_day, "devices", "Students per day for the last 30 days") +
          '<p class="muted lab-small">Hover a bar for the day. Visits, minutes and answers per day are in the CSV.</p>',
          '<button class="btn btn-ghost btn-sm" type="button" data-act="fin-export" data-what="days" title="Download CSV" aria-label="Download CSV">' + icon("download") + "</button>") +
        card("When they study · " + range, '<h3 class="h-sm">Hour of the day</h3>' +
          bars((r.hours || []).map(function (h) { var x = h.h % 12 || 12; return { label: h.h % 3 === 0 ? x + (h.h < 12 ? "a" : "p") : "", title: x + (h.h < 12 ? " AM" : " PM"), n: h.n }; }), "Visits by hour of the day") +
          '<h3 class="h-sm">Day of the week</h3>' + bars((r.weekdays || []).map(function (d) { return { label: FIN_DAYS[d.d], title: FIN_DAYS[d.d], n: d.n }; }), "Visits by day of the week")) +
        card("Quizzes · " + range, '<dl class="lab-stats">' + stat("Questions answered", int(g.answers)) + stat("Right", pct(g.right, g.answers)) +
          stat("Quizzes started", int(g.quizzes_started)) + stat("Quizzes finished", int(g.quizzes_done)) + stat("Finished", pct(g.quizzes_done, g.quizzes_started)) +
          stat("Average score", g.avg_score == null ? "—" : g.avg_score + "%") + "</dl>" +
          '<h3 class="h-sm">Scores</h3>' + bars([["Under 60", b.under_60], ["60s", b["60s"]], ["70s", b["70s"]], ["80s", b["80s"]], ["90+", b["90_up"]]].map(function (x) {
            return { label: x[0], title: x[0], n: x[1] || 0 }; }), "Finished quizzes by score") +
          '<h3 class="h-sm">By kind</h3>' + table(["Kind", "Finished", "Average", "Best"], (q.by_mode || []).map(function (m) {
            return [FIN_MODES[m.mode] || m.mode, int(m.done), m.avg == null ? "—" : m.avg + "%", m.best == null ? "—" : m.best + "%"]; }), "No finished quizzes yet.")) +
        card("Hardest questions · " + range, table(["Question", "Unit", "Answered", "Missed", "Miss rate"], (r.questions || []).map(function (x) {
            return [x.q, x.unit == null ? "—" : x.unit, int(x.answers), int(x.misses), pct(x.misses, x.answers)]; }), "Nobody has missed a question yet.") +
          '<p class="muted lab-small">The 25 most-missed questions.</p>',
          '<button class="btn btn-ghost btn-sm" type="button" data-act="fin-export" data-what="questions" title="Download CSV" aria-label="Download CSV">' + icon("download") + "</button>") +
        card("Units · " + range, table(["Unit", "Lesson opens", "Answered", "Right", "Cards: know it", "Cards: still learning"], (r.units || []).map(function (u) {
            return [u.unit, int(u.opens), int(u.answers), pct(u.right, u.answers), int(u.cards_known), int(u.cards_learning)]; }), "Nothing yet.")) +
        card("Flashcards and games · " + range, '<dl class="lab-stats">' + stat("Cards marked", int(g.cards)) + stat("Know it", pct(g.cards_known, g.cards)) +
          (r.games || []).map(function (x) {
            return stat((FIN_GAMES[x.game] || x.game) + ": played", int(x.started)) + stat((FIN_GAMES[x.game] || x.game) + ": finished", int(x.done)) +
              (x.game === "match" && x.best_secs ? stat("Fastest match", x.best_secs + " s") : "");
          }).join("") + "</dl>") +
        card("Pages · " + range, shares(r.pages, FIN_PAGES, "No pages viewed yet.")) +
        card("Where they come from · " + range, shares(s.ref, { direct: "Typed it in / a link in an app", salaamstreet: "SalaamStreet" }, "No visits yet.")) +
        card("Devices · " + range, '<h3 class="h-sm">Kind</h3>' + shares(s.device, { phone: "Phone", tablet: "Tablet", computer: "Computer" }) +
          '<h3 class="h-sm">Opened from</h3>' + shares(s.app, { "home screen": "Home screen (installed)", browser: "Browser" }) +
          '<h3 class="h-sm">System</h3>' + shares(s.os) + '<h3 class="h-sm">Browser</h3>' + shares(s.browser) + '<h3 class="h-sm">Language</h3>' + shares(s.lang)) +
        card("Latest visits", table(["When", "Student", "Device", "From", "Pages", "Minutes", "Answered", "Right", "Quizzes", "Best"], (r.recent || []).map(function (v) {
            return [finWhen(v.at), v.device, [v.kind, v.os, v.app === "home screen" ? "installed" : ""].filter(Boolean).join(" · "), v.ref, int(v.pages), v.minutes,
              int(v.answers), pct(v.right, v.answers), int(v.quizzes), v.best == null ? "—" : v.best + "%"]; }), "No visits yet.") +
          '<p class="muted lab-small">The 40 latest visits in this range. "Student" is the start of the device\'s random id, so you can spot the same device coming back.</p>',
          '<button class="btn btn-ghost btn-sm" type="button" data-act="fin-export" data-what="recent" title="Download CSV" aria-label="Download CSV">' + icon("download") + "</button>") +
        card("This device", '<label class="row-between"><span>Don\'t count my own visits to /finals on this device</span>' +
          '<input type="checkbox" data-act="fin-off"' + (finOff() ? " checked" : "") + " /></label>" +
          '<p class="muted lab-small">Turn this on on each phone or computer you use to check the site. Devices that send Do Not Track never count. ' +
          "Events older than 90 days are deleted.</p>");
    });
  }
  function exportFinals(what) {
    var r = st.fin;
    if (!r) return;
    if (what === "days") downloadCsv("finals-per-day", ["Day", "Students", "Visits", "New students", "Minutes", "Answers"], (r.per_day || []).map(function (d) {
      return [d.day, d.devices, d.sessions, d.new, d.minutes, d.answers]; }));
    if (what === "questions") downloadCsv("finals-hardest-questions", ["Question", "Unit", "Answered", "Missed"], (r.questions || []).map(function (x) {
      return [x.q, x.unit, x.answers, x.misses]; }));
    if (what === "recent") downloadCsv("finals-latest-visits", ["When", "Student", "Device", "System", "Opened from", "From", "Pages", "Minutes", "Answered", "Right", "Quizzes", "Best %"],
      (r.recent || []).map(function (v) { return [v.at, v.device, v.kind, v.os, v.app, v.ref, v.pages, v.minutes, v.answers, v.right, v.quizzes, v.best]; }));
  }

  function drawUsers(more) {
    var p = $("adm-panel");
    if (!more) {
      p.innerHTML =
        '<section class="card adm-card"><form class="adm-search" id="adm-search" role="search">' +
          '<label class="visually-hidden" for="adm-q">Search users</label>' +
          '<input class="input" id="adm-q" type="search" placeholder="Email, phone, name or id" autocomplete="off" value="' + esc(st.q.search) + '" />' +
          '<button class="btn" type="submit">' + icon("search") + "<span>Search</span></button></form>" +
          '<div class="adm-filters" role="group" aria-label="Filter">' + FILTERS.map(function (f) {
            return '<button class="chip" type="button" data-act="filter" data-filter="' + f[0] + '" aria-pressed="' + (st.q.filter === f[0]) + '">' + esc(f[1]) + "</button>";
          }).join("") + "</div>" +
          '<div class="row-between adm-users-bar"><p class="muted lab-small" id="adm-total" role="status"></p>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-act="export-users">' + icon("download") + "<span>Download CSV</span></button></div>" +
          '<div class="adm-bulk" id="adm-bulk" hidden><b id="adm-bulk-n"></b>' +
            '<button class="btn btn-sm btn-outline" type="button" data-act="bulk-warn">' + icon("info") + "<span>Warn</span></button>" +
            '<button class="btn btn-sm btn-danger" type="button" data-act="bulk-ban">' + icon("lock") + "<span>Ban</span></button>" +
            '<button class="btn btn-sm btn-outline" type="button" data-act="bulk-dismiss">' + icon("check") + "<span>Dismiss flags</span></button>" +
            '<button class="btn btn-sm btn-ghost" type="button" data-act="bulk-clear">Clear</button></div>' +
          '<div class="adm-list" id="adm-users"></div>' +
          '<button class="btn btn-outline btn-sm" type="button" id="adm-more" data-act="more" hidden>Load more</button></section>';
      st.users = null; st.sel = {};
    }
    var offset = more && st.users ? st.users.users.length : 0;
    api("users", { search: st.q.search, filter: st.q.filter, offset: offset }).then(function (r) {
      if (st.tab !== "users" || !$("adm-users")) return;
      if (!r.ok) return failed(r);
      st.users = { total: r.total, users: (more && st.users ? st.users.users : []).concat(r.users || []) };
      $("adm-total").textContent = int(r.total) + (r.total === 1 ? " account" : " accounts") + (st.q.search ? " matching “" + st.q.search + "”" : "");
      $("adm-users").innerHTML = st.users.users.map(function (u) {
        var can = !u.admin && !(st.me && u.email && u.email.toLowerCase() === st.me.email);
        return '<div class="adm-sel-row">' + (can ? '<label class="adm-sel"><input type="checkbox" data-sel="' + esc(u.id) + '"' + (st.sel[u.id] ? " checked" : "") +
          ' aria-label="Select ' + esc(who(u)) + '" /></label>' : '<span class="adm-sel"></span>') + userRow(u) + "</div>";
      }).join("") || '<p class="muted">Nobody here.</p>';
      $("adm-more").hidden = st.users.users.length >= r.total;
      drawBulk();
    });
  }
  function selected() { return Object.keys(st.sel).filter(function (k) { return st.sel[k]; }); }
  function drawBulk() {
    var n = selected().length, bar = $("adm-bulk");
    if (!bar) return;
    bar.hidden = !n;
    $("adm-bulk-n").textContent = n + " selected";
  }

  function drawFlags() {
    Promise.all([api("flags"), api("screening"), api("blocked")]).then(function (rs) {
      if (st.tab !== "flags") return;
      var r = rs[0], s = rs[1], bl = rs[2];
      if (!r.ok) return failed(r);
      if (!s.ok) return failed(s);
      if (!bl.ok) return failed(bl);
      counts({ flags: (r.open || []).length });
      var blocked = (bl.blocked || []).map(function (x) {
        return '<div class="adm-post"><div class="adm-post-main"><b>' + esc(x.masked || "(hidden)") + "</b>" +
          '<span class="muted adm-user-sub">' + esc(reasonLabel(x.reason) + " · " + (x.from_ban ? "with a ban" : "by hand") + " · " + ago(x.added_at) + (x.by ? " · by " + x.by : "")) + "</span></div>" +
          '<button class="btn btn-outline btn-sm" type="button" data-act="unblock" data-id="' + esc(x.id) + '" data-email="' + esc(x.masked || "") + '">Unblock</button></div>';
      }).join("");
      var open = (r.open || []).map(function (u) {
        var why = u.word ? "contains “" + mask(u.word) + "”" : u.note ? "flagged by an admin: " + u.note : "flagged by an admin";
        return '<div class="adm-flag">' + userRow(u, esc(why)) + '<div class="adm-flag-acts">' +
          '<button class="btn btn-danger btn-sm" type="button" data-act="ban-one" data-id="' + esc(u.id) + '" data-email="' + esc(who(u)) + '" data-word="' + (u.word ? "1" : "") + '">' + icon("lock") + "<span>Ban</span></button>" +
          '<button class="btn btn-outline btn-sm" type="button" data-act="warn-one" data-id="' + esc(u.id) + '" data-email="' + esc(who(u)) + '">' + icon("info") + "<span>Warn</span></button>" +
          '<button class="btn btn-outline btn-sm" type="button" data-act="flag" data-op="dismiss" data-id="' + esc(u.id) + '">' + icon("check") + "<span>It's fine</span></button></div></div>";
      }).join("");
      var ai = (r.ai || []).map(function (m) {
        return '<button class="adm-user" type="button" data-user="' + esc(m.id) + '"><span class="adm-av" aria-hidden="true">' + icon("sparkle") + "</span>" +
          '<span class="adm-user-main"><span class="adm-user-top"><b>' + esc(who(m)) + "</b>" +
          (m.paused_until ? badge("badge-danger", "Paused · " + until(m.paused_until)) : badge("badge-warn", m.strikes + " of 3 warnings")) + "</span>" +
          '<span class="muted adm-user-sub">Off-topic questions to SalaamStreet AI' + (m.pauses ? " · paused " + m.pauses + "× before" : "") + "</span></span>" + icon("chev-r") + "</button>";
      }).join("");
      var done = (r.reviewed || []).map(function (u) {
        return '<div class="adm-flag"><button class="adm-user adm-user-sm" type="button" data-user="' + esc(u.id) + '"><span class="adm-user-main"><span class="adm-user-top">' + esc(who(u)) + "</span>" +
          '<span class="muted adm-user-sub">' + esc((u.word ? "“" + mask(u.word) + "”" : u.note || "flagged by an admin") + " · reviewed " + ago(u.reviewed_at)) + "</span></span>" + icon("chev-r") + "</button>" +
          '<div class="adm-flag-acts"><button class="btn btn-ghost btn-sm" type="button" data-act="flag" data-op="reopen" data-id="' + esc(u.id) + '">Reopen</button></div></div>';
      }).join("");
      var words = (s.words || []).map(function (w) {
        return '<span class="chip adm-word"><span>' + esc(mask(w)) + '</span><button class="icon-btn" type="button" data-act="word-remove" data-word="' + esc(w) +
          '" aria-label="Remove ' + esc(mask(w)) + '">' + icon("x") + "</button></span>";
      }).join("");
      $("adm-panel").innerHTML =
        card("Waiting for review", open ? '<div class="adm-list">' + open + "</div>" : '<p class="muted">Nothing to review. ✨</p>', refreshBtn("flags")) +
        card("SalaamStreet AI warnings and pauses", ai ? '<div class="adm-list">' + ai + "</div>" : '<p class="muted">Nobody has warnings right now.</p>') +
        card("Sign-up screening",
          '<div class="lab-kill row-between"><div><b>Refuse matching sign-ups</b><p class="muted">' +
            (s.block_signups ? "On: a sign-up whose email or name contains a word below is refused with “This email address or name can’t be used on SalaamStreet.”"
              : "Off: matching sign-ups are let in and flagged here for you to review.") + "</p></div>" +
            '<label class="switch"><input type="checkbox" id="adm-block"' + (s.block_signups ? " checked" : "") + ' aria-label="Refuse matching sign-ups" /><span class="trk"></span><span class="th"></span></label></div>' +
          '<p class="muted lab-small">Checked against the part of the email before the @ and the name from Google or Apple, with spaces, digits and symbols like 1→i, 0→o, @→a undone. ' +
            "Words are matched anywhere inside, so keep them specific (a short word can match ordinary names).</p>" +
          '<div class="adm-words">' + (words || '<p class="muted">No words.</p>') + "</div>" +
          '<form class="adm-inline" id="adm-word-form"><label class="visually-hidden" for="adm-word">Add a word</label>' +
            '<input class="input input-sm" id="adm-word" maxlength="40" placeholder="Add a word" autocomplete="off" />' +
            '<button class="btn btn-sm" type="submit">' + icon("plus") + "<span>Add</span></button>" +
            '<button class="btn btn-ghost btn-sm" type="button" data-act="show-words">' + (st.showWords ? "Hide words" : "Show words") + "</button></form>" +
          '<p class="muted lab-small">Adding a word also flags existing accounts that match it.</p>') +
        card("Blocked emails", (blocked ? '<div class="adm-list">' + blocked + "</div>" : '<p class="muted">No blocked emails.</p>') +
          '<form class="adm-inline" id="adm-block-form"><label class="visually-hidden" for="adm-block-email">Email to block</label>' +
            '<input class="input input-sm" id="adm-block-email" type="email" placeholder="name@example.com" autocomplete="off" required />' +
            '<label class="visually-hidden" for="adm-block-reason">Reason</label>' + reasonSelect("adm-block-reason", "fake_accounts") +
            '<button class="btn btn-sm" type="submit">' + icon("lock") + "<span>Block</span></button></form>" +
          '<p class="muted lab-small">A blocked email can\u2019t make a SalaamStreet account (also after an account is deleted). Only a hash and a masked copy are kept. Banning with \u201cblock this email\u201d adds it here; unbanning takes it off.</p>') +
        (done ? card("Recently reviewed", '<div class="adm-list">' + done + "</div>") : "");
    });
  }

  function drawAppeals() {
    api("appeals", { status: st.appeals }).then(function (r) {
      if (st.tab !== "appeals") return;
      if (!r.ok) return failed(r);
      var list = r.appeals || [];
      if (st.appeals === "open") counts({ appeals: list.length });
      var rows = list.map(function (ap) {
        var b = ap.ban || {};
        return '<article class="adm-appeal">' + userRow(ap.user) +
          '<dl class="adm-dl"><div><dt>Banned for</dt><dd>' + esc(b.reason ? reasonLabel(b.reason) : "—") + "</dd></div>" +
            (b.message ? dd("They were told", b.message) : "") + (b.note ? dd("Private note", b.note) : "") +
            dd("Ban", (b.banned_at ? ago(b.banned_at) : "—") + (b.by ? " by " + b.by : "") + " · " + (b.until ? (new Date(b.until).getTime() - Date.now() > 50 * 365 * 864e5 ? "until unbanned" : "ends " + when(b.until)) : "lifted")) + "</dl>" +
          '<blockquote class="adm-quote"><span class="muted adm-user-sub">Their appeal · ' + esc(ago(ap.created_at)) + "</span><br>" + esc(ap.text) + "</blockquote>" +
          (ap.status === "open"
            ? '<form class="adm-decide" data-appeal="' + esc(ap.id) + '"><label class="visually-hidden" for="adm-reply-' + esc(ap.id) + '">Reply</label>' +
                '<textarea class="input" id="adm-reply-' + esc(ap.id) + '" rows="2" maxlength="500" placeholder="Reply they\u2019ll see (optional)"></textarea>' +
                '<div class="adm-flag-acts"><button class="btn btn-sm" type="button" data-act="appeal-accept" data-id="' + esc(ap.id) + '">' + icon("check") + "<span>Lift the ban</span></button>" +
                '<button class="btn btn-sm btn-danger" type="button" data-act="appeal-deny" data-id="' + esc(ap.id) + '">' + icon("x") + "<span>Turn down</span></button></div></form>"
            : '<p class="muted lab-small">' + esc((ap.status === "accepted" ? "Accepted — ban lifted" : "Turned down") + " · " + ago(ap.decided_at) + (ap.decided_by ? " by " + ap.decided_by : "")) +
                (ap.reply ? " · reply: “" + esc(ap.reply) + "”" : "") + "</p>") +
          "</article>";
      }).join("");
      $("adm-panel").innerHTML = card(st.appeals === "open" ? "Appeals waiting" : "Answered appeals",
        '<div class="adm-filters" role="group" aria-label="Show"><button class="chip" type="button" data-act="appeals-show" data-show="open" aria-pressed="' + (st.appeals === "open") + '">Waiting</button>' +
          '<button class="chip" type="button" data-act="appeals-show" data-show="decided" aria-pressed="' + (st.appeals !== "open") + '">Answered</button></div>' +
        (rows ? '<div class="adm-list">' + rows + "</div>" : '<p class="muted">' + (st.appeals === "open" ? "No appeals waiting. \u2728" : "No answered appeals yet.") + "</p>") +
        '<p class="muted lab-small">Banned people appeal from the ban screen on a device that was signed in (up to 3 times per ban, one at a time). Lifting the ban also unblocks the email if the ban blocked it. Your reply is shown on their ban screen.</p>',
        refreshBtn("appeals"));
    });
  }

  function drawBanner() {
    api("notice").then(function (r) {
      if (st.tab !== "banner") return;
      if (!r.ok) return failed(r);
      var n = r.notice || {};
      var untilVal = "";
      if (n.until) { try { var d = new Date(n.until); untilVal = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); } catch (e) { untilVal = ""; } }
      $("adm-panel").innerHTML = card("Home banner",
        '<div class="lab-badges">' + (n.showing ? badge("badge-ok", "Showing on everyone\u2019s Home") : badge("badge-muted", "Not showing")) + "</div>" +
        '<form class="adm-banner" id="adm-banner-form">' +
          '<label class="field-l" for="adm-banner-text"><b>Text</b> <span class="tiny">(up to 280 characters)</span></label>' +
          '<textarea class="input" id="adm-banner-text" rows="3" maxlength="280" placeholder="For example: Eid Mubarak from everyone at SalaamStreet!">' + esc(n.text || "") + "</textarea>" +
          '<div class="lab-set-grid"><div class="field"><label for="adm-banner-tone">Style</label><select class="input input-sm" id="adm-banner-tone">' +
            [["info", "Information"], ["warn", "Important"], ["celebrate", "Celebration"]].map(function (o) { return '<option value="' + o[0] + '"' + (n.tone === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") +
          '</select></div><div class="field"><label for="adm-banner-until">Hide automatically after (optional)</label><input class="input input-sm" id="adm-banner-until" type="datetime-local" value="' + esc(untilVal) + '" /></div></div>' +
          '<div class="lab-kill row-between"><div><b>Show it</b><p class="muted">Everyone sees it at the top of Home (website and iPhone app), in every language as written. They can hide it.</p></div>' +
            '<label class="switch"><input type="checkbox" id="adm-banner-on"' + (n.active ? " checked" : "") + ' aria-label="Show the banner" /><span class="trk"></span><span class="th"></span></label></div>' +
          '<div class="lab-set-foot"><button class="btn btn-sm" type="submit">Save banner</button><span class="muted" id="adm-banner-out" role="status"></span></div></form>' +
        (n.updated_at ? '<p class="muted lab-small">Changed ' + esc(ago(n.updated_at)) + ". It can take up to 10 minutes to reach devices that already have SalaamStreet open.</p>" : ""), refreshBtn("banner"));
    });
  }

  /* ── Shop (3.1.3) ─────────────────────────────────────────────── */
  var SHOP_URL = "https://shop.salaamstreet.com", BUCKET = "shop-images";
  var STATUS = [["soon", "Coming soon"], ["sale", "On sale"], ["sold_out", "Sold out"]];
  var MAX_PHOTOS = 6;
  /** Run a query with the admin's session. Resolves to its data, or null after showing what went wrong. */
  function db(run, onFail) {
    return SS.account.client().then(run).then(function (r) {
      if (!r.error) return r.data === undefined || r.data === null ? true : r.data;
      var e = r.error, msg = e.message || "";
      msg = e.code === "23505" ? "A product already uses that web address. Pick another."
        : /shop_sale_needs_link/.test(msg) ? "“On sale” needs a checkout link."
        : e.code === "42501" || /row-level security/.test(msg) ? "Your account can\u2019t change the shop. Sign in with your admin Google account."
        : e.code === "PGRST205" || e.code === "42P01" ? "The shop isn\u2019t set up in the database yet (backend/supabase-schema.sql, section 3.1.3)."
        : e.code === "23514" ? "One of the boxes has something the shop can\u2019t use. Check the lengths and links."
        : msg || "Couldn\u2019t save.";
      (onFail || showErr)(msg);
      return null;
    }, function () { (onFail || showErr)("Couldn\u2019t reach the server. Check your connection and try again."); return null; });
  }
  function photoUrl(p) { return p.indexOf("/img/") === 0 ? SHOP_URL + p : CFG.supabaseUrl.replace(/\/+$/, "") + "/storage/v1/object/public/" + BUCKET + "/" + p; }
  function slug(s) { return String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'\u2019]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, ""); }
  function shopPrice(p) { return p.price_cents == null ? "No price yet" : money(p.price_cents / 100); }

  function drawShop() {
    st.edit = null;
    Promise.all([
      db(function (c) { return c.from("shop_products").select("*").order("sort").order("name"); }),
      db(function (c) { return c.from("shop_settings").select("*").maybeSingle(); }),
    ]).then(function (r) {
      if (st.tab !== "shop") return;
      if (!r[0]) { $("adm-panel").innerHTML = card("Shop", '<p class="muted">Couldn\u2019t load the products.</p>', refreshBtn("shop")); return; }
      st.shop = Array.isArray(r[0]) ? r[0] : [];
      var s = r[1] && r[1].beta_text !== undefined ? r[1] : { beta_on: true, beta_text: "" };
      $("adm-panel").innerHTML =
        card("Products", '<p class="muted">These show on <a href="' + SHOP_URL + '" target="_blank" rel="noopener">shop.salaamstreet.com</a> straight away.</p>' +
          '<div class="adm-actions mt-1"><button class="btn btn-sm" type="button" data-act="shop-new">' + icon("plus") + "<span>Add a product</span></button></div>" +
          shopRows("product", "No products yet.") +
          '<h3 class="adm-h3">Ideas (shown at the bottom, can\u2019t be bought)</h3>' + shopRows("idea", "No ideas yet."), refreshBtn("shop")) +
        card("Beta note", '<form class="adm-banner" id="adm-shop-beta"><label class="field-l" for="adm-beta-text"><b>Text</b></label>' +
          '<textarea class="input" id="adm-beta-text" rows="2" maxlength="200">' + esc(s.beta_text) + "</textarea>" +
          '<div class="lab-kill row-between"><div><b>Show it</b><p class="muted">Shown at the top of every shop page.</p></div>' +
          '<label class="switch"><input type="checkbox" id="adm-beta-on"' + (s.beta_on ? " checked" : "") + ' aria-label="Show the beta note" /><span class="trk"></span><span class="th"></span></label></div>' +
          '<div class="lab-set-foot"><button class="btn btn-sm" type="submit">Save note</button><span class="muted" id="adm-beta-out" role="status"></span></div></form>');
    });
  }
  function shopRows(kind, empty) {
    var list = st.shop.filter(function (p) { return p.kind === kind; });
    if (!list.length) return '<p class="muted">' + empty + "</p>";
    return '<div class="adm-list mt-1">' + list.map(function (p, i) {
      var id = esc(p.id), name = esc(p.name);
      return '<div class="adm-post adm-shop-row">' + (p.images[0] ? '<img class="adm-shop-img" src="' + esc(photoUrl(p.images[0])) + '" alt="" width="64" height="48" loading="lazy" />' : '<span class="adm-shop-img"></span>') +
        '<div class="adm-post-main"><b>' + name + '</b><span class="lab-badges">' +
          (p.visible ? "" : badge("badge-muted", "Hidden")) + (kind === "product" ? badge(p.status === "sale" ? "badge-ok" : "badge-muted", STATUS.filter(function (x) { return x[0] === p.status; })[0][1]) + '<span class="muted">' + esc(shopPrice(p)) + "</span>" : "") + "</span></div>" +
        '<div class="adm-shop-acts"><button class="icon-btn" type="button" data-act="shop-up" data-id="' + id + '" aria-label="Move ' + name + ' up"' + (i ? "" : " disabled") + '>↑</button>' +
        '<button class="icon-btn" type="button" data-act="shop-down" data-id="' + id + '" aria-label="Move ' + name + ' down"' + (i < list.length - 1 ? "" : " disabled") + '>↓</button>' +
        '<button class="btn btn-outline btn-sm" type="button" data-act="shop-edit" data-id="' + id + '" aria-label="Edit ' + name + '">Edit</button></div></div>';
    }).join("") + "</div>";
  }
  function shopField(id, label, control, hint) {
    return '<div class="field"><label for="' + id + '">' + label + "</label>" + control + (hint ? '<span class="tiny">' + hint + "</span>" : "") + "</div>";
  }
  function shopSwitch(id, title, text, on) {
    return '<div class="lab-kill row-between"><div><b>' + title + '</b><p class="muted">' + text + '</p></div><label class="switch"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") +
      ' aria-label="' + title + '" /><span class="trk"></span><span class="th"></span></label></div>';
  }
  /** The add/edit form. st.edit holds the product as saved and its photos: { path } already online, or { blob, url } waiting to be uploaded. */
  function shopForm(p) {
    var isNew = !p;
    p = p || { id: "", kind: "product", name: "", price_cents: null, status: "soon", visible: true, summary: "", about: "", includes: [], sizes: [], images: [], alt: "", sketch: false, buy_url: "" };
    st.edit = { p: p, isNew: isNew, photos: p.images.map(function (x) { return { path: x }; }) };
    var input = function (id, v, extra) { return '<input class="input" id="' + id + '" value="' + esc(v == null ? "" : v) + '" ' + (extra || "") + " />"; };
    $("adm-panel").innerHTML = card(isNew ? "Add a product" : "Edit " + p.name,
      '<form class="adm-shop-form" id="adm-shop-form" novalidate>' +
        shopField("sh-name", "Name", input("sh-name", p.name, 'maxlength="80" required autocomplete="off"')) +
        (isNew ? shopField("sh-id", "Web address", input("sh-id", "", 'maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false"'), "Filled in from the name. It can\u2019t be changed later.") : "") +
        '<div class="lab-set-grid">' +
          shopField("sh-kind", "Type", '<select class="input" id="sh-kind"><option value="product"' + (p.kind === "product" ? " selected" : "") + '>Product</option><option value="idea"' + (p.kind === "idea" ? " selected" : "") + ">Idea (can\u2019t be bought)</option></select>") +
          shopField("sh-price", "Price in dollars", input("sh-price", p.price_cents == null ? "" : (p.price_cents / 100).toFixed(2), 'inputmode="decimal" placeholder="20.00" autocomplete="off"'), "Leave empty if you haven\u2019t decided.") +
          shopField("sh-status", "Status", '<select class="input" id="sh-status">' + STATUS.map(function (o) { return '<option value="' + o[0] + '"' + (p.status === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>") +
        "</div>" +
        shopField("sh-url", "Checkout link", input("sh-url", p.buy_url, 'type="url" maxlength="500" placeholder="https://" autocomplete="off"'), "Needed for \u201cOn sale\u201d. The Buy button opens it.") +
        shopField("sh-summary", "Short line", input("sh-summary", p.summary, 'maxlength="160"'), "Shown under the name on the home page.") +
        shopField("sh-about", "Description", '<textarea class="input" id="sh-about" rows="4" maxlength="2000">' + esc(p.about) + "</textarea>") +
        shopField("sh-includes", "What\u2019s included", '<textarea class="input" id="sh-includes" rows="4">' + esc(p.includes.join("\n")) + "</textarea>", "One thing per line, up to 12.") +
        shopField("sh-sizes", "Sizes", input("sh-sizes", p.sizes.join(", "), 'placeholder="S, M, L, XL"'), "Separate with commas. Leave empty if there\u2019s only one.") +
        '<fieldset class="adm-shop-photos"><legend>Photos</legend><div id="sh-photos"></div>' +
          '<input class="visually-hidden" id="sh-file" type="file" accept="image/*" multiple /><label class="btn btn-outline btn-sm" for="sh-file">' + icon("plus") + "<span>Add photos</span></label>" +
          '<p class="tiny">Up to ' + MAX_PHOTOS + ". The first one is the main photo. They\u2019re made smaller, and hidden details like location are removed.</p></fieldset>" +
        shopField("sh-alt", "Describe the main photo", input("sh-alt", p.alt, 'maxlength="200"'), "For people who can\u2019t see it.") +
        shopSwitch("sh-sketch", "This is a sketch", "Adds a note that the real product may look different.", p.sketch) +
        shopSwitch("sh-visible", "Show in the shop", "Turn this off to keep it as a draft.", p.visible) +
        '<p class="field-error" id="sh-err" role="alert"></p>' +
        '<div class="adm-actions"><button class="btn" type="submit" id="sh-save">' + (isNew ? "Add product" : "Save changes") + '</button><button class="btn btn-ghost" type="button" data-act="shop-back">Cancel</button>' +
          (isNew ? "" : '<button class="btn btn-ghost adm-shop-del" type="button" data-act="shop-delete">Delete</button>') + "</div></form>");
    drawPhotos();
    if (isNew) $("sh-name").oninput = function () { if (!st.edit.ownId) $("sh-id").value = slug(this.value); };
    if (isNew) $("sh-id").oninput = function () { st.edit.ownId = !!this.value; };
    $("sh-file").onchange = function () { addPhotos(this); };
    $("sh-name").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function drawPhotos() {
    var ph = st.edit.photos;
    $("sh-photos").innerHTML = ph.map(function (x, i) {
      return '<div class="adm-photo"><img src="' + esc(x.url || photoUrl(x.path)) + '" alt="Photo ' + (i + 1) + '" />' +
        (i ? '<button class="btn btn-ghost btn-sm" type="button" data-act="photo-first" data-i="' + i + '">Make main</button>' : '<span class="badge badge-ok">Main</span>') +
        '<button class="btn btn-ghost btn-sm" type="button" data-act="photo-remove" data-i="' + i + '" aria-label="Remove photo ' + (i + 1) + '">Remove</button></div>';
    }).join("");
  }
  /** Draw a photo again at up to 1600px. This also drops its location and camera details. */
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("bad image")); };
      img.onload = function () {
        var k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"), x = c.getContext("2d");
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); // see-through pictures get a white background
        x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) {
          if (b && b.type === "image/webp") return resolve(b);
          c.toBlob(function (j) { if (j) resolve(j); else reject(new Error("no blob")); }, "image/jpeg", 0.86); // Safari can't write WebP
        }, "image/webp", 0.84);
      };
      img.src = url;
    });
  }
  function addPhotos(input) {
    var edit = st.edit, err = $("sh-err"), files = [].slice.call(input.files || []);
    input.value = "";
    err.textContent = "";
    if (edit.photos.length + files.length > MAX_PHOTOS) { err.textContent = "A product can have up to " + MAX_PHOTOS + " photos."; files = files.slice(0, Math.max(0, MAX_PHOTOS - edit.photos.length)); }
    files.reduce(function (before, f) {
      return before.then(function () { return shrink(f); }).then(function (b) {
        if (st.edit !== edit || edit.photos.length >= MAX_PHOTOS) return;
        edit.photos.push({ blob: b, url: URL.createObjectURL(b) });
        drawPhotos();
      }, function () { if (st.edit === edit && $("sh-err")) $("sh-err").textContent = "\u201c" + f.name + "\u201d couldn\u2019t be opened as a photo. Try a JPG or PNG."; });
    }, Promise.resolve());
  }
  function removePhotos(paths) {
    paths = paths.filter(function (x) { return x && x.indexOf("/img/") !== 0; }); // /img/ files belong to the shop's own site
    return paths.length ? db(function (c) { return c.storage.from(BUCKET).remove(paths); }, function () { /* a leftover file is harmless */ }) : Promise.resolve(true);
  }
  function lines(v, sep) { return v.split(sep).map(function (x) { return x.trim(); }).filter(Boolean); }
  function saveShop() {
    var edit = st.edit, err = $("sh-err"), save = $("sh-save"), v = function (id) { return $(id).value.trim(); };
    function stop(msg, id) { err.textContent = msg; save.disabled = false; save.textContent = edit.isNew ? "Add product" : "Save changes"; if (id) $(id).focus(); }
    err.textContent = "";
    var id = edit.isNew ? slug(v("sh-id") || v("sh-name")) : edit.p.id, price = v("sh-price").replace(/^\$/, "");
    if (!v("sh-name")) return stop("Give it a name.", "sh-name");
    if (!id) return stop("Write a web address with English letters, such as prayer-mat.", "sh-id");
    if (price && (!/^\d+(\.\d{1,2})?$/.test(price) || Number(price) > 10000)) return stop("Write the price like 20 or 20.50.", "sh-price");
    if (v("sh-url") && !/^https:\/\/[^\s"<>]+$/.test(v("sh-url"))) return stop("The checkout link has to start with https://", "sh-url");
    if (v("sh-status") === "sale" && v("sh-kind") === "product" && !v("sh-url")) return stop("\u201cOn sale\u201d needs a checkout link.", "sh-url");
    var row = {
      kind: v("sh-kind"), name: v("sh-name"), price_cents: price ? Math.round(Number(price) * 100) : null, status: v("sh-kind") === "idea" ? "soon" : v("sh-status"), buy_url: v("sh-url") || null,
      summary: v("sh-summary"), about: v("sh-about"), includes: lines($("sh-includes").value, "\n"), sizes: lines($("sh-sizes").value, ","), alt: v("sh-alt"), sketch: $("sh-sketch").checked, visible: $("sh-visible").checked,
    };
    if (row.includes.length > 12 || row.sizes.length > 12) return stop("Use up to 12 lines and 12 sizes.");
    save.disabled = true;
    save.textContent = "Saving…";
    var uploaded = [], message = "";
    function note(m) { message = m; }
    edit.photos.reduce(function (before, x) {
      return before.then(function (ok) {
        if (!ok || x.path) return ok;
        var path = id + "/" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10) + (x.blob.type === "image/webp" ? ".webp" : ".jpg");
        return db(function (c) { return c.storage.from(BUCKET).upload(path, x.blob, { contentType: x.blob.type, cacheControl: "31536000" }); }, note)
          .then(function (r) { if (r) { x.newPath = path; uploaded.push(path); } return !!r; });
      });
    }, Promise.resolve(true)).then(function (ok) {
      if (!ok) return null;
      row.images = edit.photos.map(function (x) { return x.path || x.newPath; });
      return db(function (c) {
        if (!edit.isNew) return c.from("shop_products").update(row).eq("id", id).select("id").single();
        row.id = id;
        row.sort = (st.shop || []).reduce(function (m, p) { return Math.max(m, p.sort); }, 0) + 10;
        return c.from("shop_products").insert(row).select("id").single();
      }, note);
    }).then(function (saved) {
      if (!saved) { removePhotos(uploaded); if (st.edit === edit && $("sh-err")) stop(message || "Couldn\u2019t save."); return; }
      removePhotos(edit.p.images.filter(function (x) { return row.images.indexOf(x) === -1; }));
      SS.toast(edit.isNew ? "Product added." : "Saved.");
      if (st.tab === "shop") draw();
    });
  }
  /** Shop buttons; returns true when it handled the click. */
  function shopClick(act, b) {
    var find = function (id) { return (st.shop || []).filter(function (p) { return p.id === id; })[0]; };
    if (act === "shop-new") { shopForm(null); return true; }
    if (act === "shop-edit") { shopForm(find(b.getAttribute("data-id"))); return true; }
    if (act === "shop-back") { draw(); return true; }
    if (act === "photo-remove" || act === "photo-first") {
      var x = st.edit.photos.splice(Number(b.getAttribute("data-i")), 1)[0];
      if (act === "photo-first") st.edit.photos.unshift(x);
      drawPhotos();
      return true;
    }
    if (act === "shop-delete") {
      var p = st.edit.p;
      if (!confirm("Delete \u201c" + p.name + "\u201d and its photos? This can\u2019t be undone. To take it off the shop but keep it, turn off \u201cShow in the shop\u201d instead.")) return true;
      b.disabled = true;
      db(function (c) { return c.from("shop_products").delete().eq("id", p.id).select("id").single(); }).then(function (r) {
        b.disabled = false;
        if (!r) return;
        removePhotos(p.images);
        SS.toast("Product deleted.");
        draw();
      });
      return true;
    }
    if (act === "shop-up" || act === "shop-down") {
      var me = find(b.getAttribute("data-id")), list = st.shop.filter(function (q) { return q.kind === me.kind; }), i = list.indexOf(me), j = i + (act === "shop-up" ? -1 : 1);
      if (!list[j]) return true;
      list.splice(j, 0, list.splice(i, 1)[0]);
      [].forEach.call(document.querySelectorAll('[data-act="shop-up"],[data-act="shop-down"]'), function (x) { x.disabled = true; });
      Promise.all(list.map(function (q, n) {
        return q.sort === (n + 1) * 10 ? true : db(function (c) { return c.from("shop_products").update({ sort: (n + 1) * 10 }).eq("id", q.id).select("id").single(); });
      })).then(function (r) { if (r.every(Boolean)) draw(); else drawShop(); });
      return true;
    }
    return false;
  }

  /* ── Printify: links, providers, costs and profit. Admins only (public.shop_printify). ── */
  var STAGES = [["idea", "Idea"], ["sample", "Sample ordered"], ["ready", "Ready"], ["in_shop", "In shop"]];
  var PF_SORTS = [["shop", "Shop order"], ["name", "Name"], ["keep", "Most profit"], ["pct", "Best margin"]];
  var PF_LINK = /^https:\/\/printify\.com\/[^\s"<>]+$/;
  /** Dollars typed by a person to cents: null when empty, undefined when it isn't a price. */
  function cents(v) {
    v = String(v).trim().replace(/^\$/, "");
    if (!v) return null;
    return /^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= 10000 ? Math.round(Number(v) * 100) : undefined;
  }
  function dollars(c) { return c == null ? "" : (c / 100).toFixed(2); }
  function pfKeep(r) { return r.price == null || r.cost_cents == null ? null : r.price - r.cost_cents; }
  function pfPct(r) { var k = pfKeep(r); return k == null || !r.price ? null : Math.round(k / r.price * 100); }
  function pfCash(c) { return c == null ? "—" : (c < 0 ? "-" : "") + "$" + dollars(Math.abs(c)); }
  function pfKeepText(r) { return pfCash(pfKeep(r)) + (pfPct(r) == null ? "" : " (" + pfPct(r) + "%)"); }
  /** The short list at the top: only what's showing in the shop, best margin first. */
  function pfGlance() {
    var list = st.pf.filter(function (r) { return r.visible; }).sort(function (a, b) { return (pfPct(b) || 0) - (pfPct(a) || 0) || a.name.localeCompare(b.name); });
    $("pf-glance").innerHTML = list.length ? '<table class="adm-table adm-pf-glance"><thead><tr>' + ["Product", "Price", "Cost", "You keep", "Margin"].map(function (h) { return '<th scope="col">' + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      list.map(function (r) {
        return '<tr><th scope="row">' + esc(r.name) + "</th><td>" + pfCash(r.price) + "</td><td>" + pfCash(r.cost_cents) + '</td><td class="adm-pf-keep' + (pfKeep(r) < 0 ? " is-low" : "") + '">' + pfCash(pfKeep(r)) + "</td><td>" + (pfPct(r) == null ? "—" : pfPct(r) + "%") + "</td></tr>";
      }).join("") + "</tbody></table>" : '<p class="muted">Nothing is showing in the shop.</p>';
  }
  function drawPrintify() {
    db(function (c) { return c.from("shop_printify").select("*, shop_products(name, price_cents, shipping_cents, visible, sort)"); }).then(function (r) {
      if (st.tab !== "printify") return;
      if (!r) { $("adm-panel").innerHTML = card("Printify", '<p class="muted">Couldn’t load the list.</p>', refreshBtn("printify")); return; }
      st.pf = (Array.isArray(r) ? r : []).map(function (x) {
        var p = x.shop_products;
        x.name = p.name; x.price = p.price_cents; x.ship = p.shipping_cents; x.visible = p.visible; x.sort = p.sort;
        return x;
      });
      st.pfq = st.pfq || { search: "", sort: "shop" };
      $("adm-panel").innerHTML =
        card("Profit at a glance", '<p class="muted">Only admins can see this. “You keep” is your price minus what Printify charges, before card fees and tax. The buyer pays shipping on top.</p><div id="pf-glance"></div>', refreshBtn("printify")) +
        card("Edit costs and details", '<p class="muted">Changes save when you leave a box. Price and shipping also change in the shop.</p>' +
          '<div class="adm-pf-tools"><input class="input input-sm" id="pf-search" type="search" placeholder="Search" aria-label="Search products" value="' + esc(st.pfq.search) + '" />' +
          '<select class="input input-sm" id="pf-sort" aria-label="Sort by">' + PF_SORTS.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === st.pfq.sort ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>" +
          '<button class="btn btn-outline btn-sm" type="button" data-act="pf-csv">' + icon("download") + "<span>Excel file (CSV)</span></button>" +
          '<a class="btn btn-ghost btn-sm" href="https://printify.com/app/products" target="_blank" rel="noopener">Open Printify</a></div>' +
          '<p class="tiny" id="pf-out" role="status"></p><div id="pf-rows"></div>') +
        card("Add a product", '<form class="adm-shop-form" id="pf-add" novalidate><div class="lab-set-grid">' +
          shopField("pf-name", "Name", '<input class="input" id="pf-name" maxlength="80" autocomplete="off" />') +
          shopField("pf-url", "Printify link", '<input class="input" id="pf-url" type="url" maxlength="500" placeholder="https://printify.com/…" autocomplete="off" />') +
          shopField("pf-cost", "Printify cost", '<input class="input" id="pf-cost" inputmode="decimal" autocomplete="off" />') +
          shopField("pf-price", "Your price", '<input class="input" id="pf-price" inputmode="decimal" autocomplete="off" />') + "</div>" +
          '<p class="tiny">It starts hidden from the shop, as “Coming soon”.</p><p class="field-error" id="pf-err" role="alert"></p>' +
          '<div class="adm-actions"><button class="btn btn-sm" type="submit" id="pf-save">Add product</button></div></form>');
      $("pf-search").oninput = function () { st.pfq.search = this.value; pfRows(); };
      $("pf-sort").onchange = function () { st.pfq.sort = this.value; pfRows(); };
      pfRows();
    });
  }
  function pfList() {
    var q = st.pfq.search.trim().toLowerCase(), by = st.pfq.sort;
    var num = function (v) { return v == null ? -Infinity : v; };
    return st.pf.filter(function (r) { return !q || (r.name + " " + r.provider + " " + r.notes).toLowerCase().indexOf(q) !== -1; }).sort(function (a, b) {
      var d = by === "keep" ? num(pfKeep(b)) - num(pfKeep(a)) : by === "pct" ? num(pfPct(b)) - num(pfPct(a)) : by === "shop" ? a.sort - b.sort : 0;
      return d || a.name.localeCompare(b.name);
    });
  }
  function pfRows() {
    pfGlance();
    var list = pfList();
    if (!list.length) { $("pf-rows").innerHTML = '<p class="muted">' + (st.pf.length ? "Nothing matches." : "No products yet.") + "</p>"; return; }
    $("pf-rows").innerHTML = '<div class="adm-table-wrap"><table class="adm-table adm-pf"><thead><tr>' +
      ["Product", "Printify cost", "Your price", "You keep", "Buyer pays shipping", "Provider", "Stage", "Notes", "Printify link"].map(function (h) { return '<th scope="col">' + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      list.map(function (r) {
        var id = esc(r.product_id), name = esc(r.name);
        var box = function (f, v, label, extra) { return '<input class="input input-sm" data-pf="' + f + '" data-id="' + id + '" value="' + esc(v) + '" aria-label="' + label + " for " + name + '" autocomplete="off" ' + (extra || "") + " />"; };
        var cash = 'inputmode="decimal" size="7"';
        return '<tr><th scope="row"><b>' + name + "</b>" + badge(r.visible ? "badge-ok" : "badge-muted", r.visible ? "Showing" : "Hidden") +
          '<button class="btn btn-ghost btn-sm" type="button" data-act="pf-show" data-id="' + id + '" aria-label="' + (r.visible ? "Hide " : "Show ") + name + (r.visible ? " from" : " in") + ' the shop">' + (r.visible ? "Hide" : "Show in shop") + "</button></th>" +
          "<td>" + box("cost_cents", dollars(r.cost_cents), "Printify cost", cash) + "</td><td>" + box("price", dollars(r.price), "Your price", cash) + "</td>" +
          '<td class="adm-pf-keep' + (pfKeep(r) < 0 ? " is-low" : "") + '" data-keep="' + id + '">' + pfKeepText(r) + "</td>" +
          "<td>" + box("ship", dollars(r.ship), "Buyer pays shipping", cash) + "</td><td>" + box("provider", r.provider, "Provider", 'maxlength="80" size="16"') + (r.provider_note ? '<span class="tiny">' + esc(r.provider_note) + "</span>" : "") + "</td>" +
          '<td><select class="input input-sm" data-pf="stage" data-id="' + id + '" aria-label="Stage for ' + name + '">' + STAGES.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === r.stage ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></td>" +
          "<td>" + box("notes", r.notes, "Notes", 'maxlength="1000" size="22"') + "</td>" +
          "<td>" + box("printify_url", r.printify_url, "Printify link", 'type="url" maxlength="500" size="22"') + '<a href="' + esc(r.printify_url) + '" target="_blank" rel="noopener" data-link="' + id + '" aria-label="Open ' + name + ' on Printify">Open</a></td></tr>';
      }).join("") + "</tbody></table></div>";
  }
  function pfFind(id) { return st.pf.filter(function (r) { return r.product_id === id; })[0]; }
  /** One box changed: check it, save it, and work out the profit again. */
  function pfChange(t) {
    var f = t.getAttribute("data-pf"), r = pfFind(t.getAttribute("data-id")), out = $("pf-out"), v = t.value.trim(), old = r[f];
    var inShop = { price: "price_cents", ship: "shipping_cents" }[f], isMoney = !!inShop || f === "cost_cents"; // price and shipping are public, so they live with the shop product
    function undo(msg) { out.textContent = msg; t.value = isMoney ? dollars(old) : old; }
    if (isMoney) { v = cents(v); if (v === undefined) return undo("Write the amount like 20 or 20.50."); }
    if (f === "printify_url" && !PF_LINK.test(v)) return undo("The link has to start with https://printify.com/");
    if (v === old) return;
    out.textContent = "Saving…";
    var row = {};
    row[inShop || f] = v;
    db(function (c) {
      return inShop ? c.from("shop_products").update(row).eq("id", r.product_id).select("id").single() : c.from("shop_printify").update(row).eq("product_id", r.product_id).select("product_id").single();
    }, undo).then(function (ok) {
      if (!ok) return;
      r[f] = v;
      out.textContent = "Saved " + r.name + ".";
      if (isMoney) { t.value = dollars(v); pfGlance(); }
      [].forEach.call(document.querySelectorAll("[data-keep]"), function (x) {
        if (x.getAttribute("data-keep") === r.product_id) { x.textContent = pfKeepText(r); x.classList.toggle("is-low", pfKeep(r) < 0); }
      });
      if (f === "printify_url") [].forEach.call(document.querySelectorAll("[data-link]"), function (x) { if (x.getAttribute("data-link") === r.product_id) x.href = v; });
    });
  }
  function pfAdd() {
    var err = $("pf-err"), b = $("pf-save"), name = $("pf-name").value.trim(), url = $("pf-url").value.trim(), cost = cents($("pf-cost").value), price = cents($("pf-price").value), id = slug(name);
    function stop(msg) { err.textContent = msg; b.disabled = false; }
    if (!id) return stop("Give it a name with English letters.");
    if (!PF_LINK.test(url)) return stop("Paste the product’s link. It has to start with https://printify.com/");
    if (cost === undefined || price === undefined) return stop("Write prices like 20 or 20.50.");
    err.textContent = "";
    b.disabled = true;
    var sort = st.pf.reduce(function (m, r) { return Math.max(m, r.sort); }, 0) + 10;
    db(function (c) { return c.from("shop_products").insert({ id: id, name: name, price_cents: price, visible: false, sort: sort }).select("id").single(); }, stop).then(function (ok) {
      if (!ok) return;
      db(function (c) { return c.from("shop_printify").insert({ product_id: id, printify_url: url, cost_cents: cost }).select("product_id").single(); }, stop).then(function (done) {
        if (done) { SS.toast("Product added."); if (st.tab === "printify") draw(); return; }
        db(function (c) { return c.from("shop_products").delete().eq("id", id).select("id").single(); }, stop); // don't leave half a product behind
      });
    });
  }
  /** Printify buttons; returns true when it handled the click. */
  function pfClick(act, b) {
    if (act === "pf-csv") {
      downloadCsv("salaamstreet-printify", ["Product", "Printify cost", "Your price", "You keep", "Margin %", "Buyer pays shipping", "Provider", "Provider note", "Stage", "Shown in shop", "Notes", "Printify link", "Costs checked"], pfList().map(function (r) {
        return [r.name, dollars(r.cost_cents), dollars(r.price), pfKeep(r) == null ? "" : (pfKeep(r) / 100).toFixed(2), pfPct(r), dollars(r.ship), r.provider, r.provider_note, STAGES.filter(function (o) { return o[0] === r.stage; })[0][1], r.visible ? "yes" : "no", r.notes, r.printify_url, r.checked_on];
      }));
      return true;
    }
    if (act === "pf-show") {
      var r = pfFind(b.getAttribute("data-id")), on = !r.visible;
      if (on && !confirm("Show “" + r.name + "” in the shop? Everyone will see it.")) return true;
      b.disabled = true;
      db(function (c) { return c.from("shop_products").update({ visible: on }).eq("id", r.product_id).select("id").single(); }, function (m) { $("pf-out").textContent = m; }).then(function (ok) {
        if (ok) { r.visible = on; $("pf-out").textContent = r.name + (on ? " is showing in the shop." : " is hidden from the shop."); }
        pfRows();
      });
      return true;
    }
    return false;
  }

  function reasonSelect(id, value) {
    return '<select class="input input-sm" id="' + id + '">' + REASONS.map(function (r) {
      return '<option value="' + r[0] + '"' + (r[0] === value ? " selected" : "") + ">" + esc(r[1]) + "</option>";
    }).join("") + "</select>";
  }

  function drawAi() {
    api("ai").then(function (r) {
      if (st.tab !== "ai") return;
      if (!r.ok) return failed(r);
      var u = r.usage || {};
      $("adm-panel").innerHTML =
        card("SalaamStreet AI",
          '<div class="lab-kill row-between"><div><b>AI requests</b><p class="muted">' + (r.enabled ? "On. Turn off to stop every AI request at once (the emergency switch)." : "Off. Nobody can use SalaamStreet AI until you turn this back on.") + "</p></div>" +
            '<label class="switch"><input type="checkbox" id="adm-ai-on"' + (r.enabled ? " checked" : "") + ' aria-label="AI requests on" /><span class="trk"></span><span class="th"></span></label></div>' +
          '<div class="lab-kill row-between"><div><b>Open to everyone with an account</b><p class="muted">' + (r.beta_open ? "Open: anyone signed in can ask " + int(r.user_daily_limit) + " questions a day." : "Closed: only the Lab's admin can use it.") + "</p></div>" +
            '<label class="switch"><input type="checkbox" id="adm-ai-open"' + (r.beta_open ? " checked" : "") + ' aria-label="Open to everyone with an account" /><span class="trk"></span><span class="th"></span></label></div>' +
          '<form class="lab-set-grid" id="adm-ai-form">' +
            '<div class="field"><label for="adm-ai-user">Questions per person per day</label><input class="input input-sm" id="adm-ai-user" name="user_daily_limit" type="number" min="0" max="1000" step="1" value="' + esc(r.user_daily_limit) + '" required /></div>' +
            '<div class="field"><label for="adm-ai-day">Questions per day, everyone together</label><input class="input input-sm" id="adm-ai-day" name="daily_limit" type="number" min="0" max="100000" step="1" value="' + esc(r.daily_limit) + '" required /></div>' +
            '<div class="lab-set-foot"><button class="btn btn-sm" type="submit">Save limits</button><span class="muted" id="adm-ai-out" role="status"></span></div></form>' +
          '<p class="muted lab-small">Model: ' + esc(r.model) + " · " + int(r.minute_limit) + " per minute · changed " + esc(ago(r.updated_at)) +
            '. The model, prices and a test chat are in the <a href="#/lab">AI Testing Lab</a> (the owner’s Google account).</p>', refreshBtn("ai")) +
        card("Usage", '<dl class="lab-stats">' + stat("Today", int(u.today_requests) + " / " + int(r.daily_limit)) + stat("People today", int(u.people_today)) +
          stat("Waiting now", int(u.waiting_now)) + stat("Errors today", int(u.today_errors)) + stat("Refused today", int(u.refused_today)) +
          stat("Off-topic today", int(u.off_topic_today)) + stat("Paused now", int(u.banned_now)) + stat("Tokens today", int(u.today_tokens)) +
          stat("If paid: today", money(u.today_cost_usd)) + stat("If paid: 7 days", money(u.week_cost_usd) + " · " + int(u.week_requests) + " questions") +
          stat("Helpful · 7 days", "👍 " + int(u.helpful_7d) + " · 👎 " + int(u.unhelpful_7d)) + "</dl>" +
          '<p class="muted lab-small">Only counts are stored — never anyone’s questions or the answers.</p>');
    });
  }

  function drawMsa() {
    api("msa").then(function (r) {
      if (st.tab !== "msa") return;
      if (!r.ok) return failed(r);
      var posts = (r.posts || []).map(function (p) {
        return '<div class="adm-post"><div class="adm-post-main"><b>' + esc(p.title) + "</b>" +
          '<span class="muted adm-user-sub">' + esc(ago(p.created_at) + (p.author ? " · by " + p.author : "")) + "</span>" +
          '<span class="lab-badges">' + (p.pinned ? badge("badge-ok", "Pinned") : "") + (p.on_home ? badge("badge-muted", "On Home") : "") +
            (p.has_image ? badge("badge-muted", "Picture") : "") + (p.expires_at ? badge("badge-muted", (new Date(p.expires_at) < new Date() ? "Expired " : "Until ") + when(p.expires_at)) : "") + "</span></div>" +
          '<button class="btn btn-danger btn-sm" type="button" data-act="post-delete" data-id="' + esc(p.id) + '" data-title="' + esc(p.title) + '">' + icon("trash") + "<span>Take down</span></button></div>";
      }).join("");
      $("adm-panel").innerHTML =
        card("NVHS MSA", '<dl class="lab-stats">' + stat("Members", int(r.members)) + stat("Waiting", int(r.pending)) + stat("MSA admins", int(r.admins)) +
          stat("On the roster", int(r.roster)) + stat("Posts", int((r.posts || []).length)) + "</dl>" +
          '<p class="muted lab-small">The MSA’s own admins post and approve members on the <a href="#/msa">MSA page</a>. Use this only when something has to come down now.</p>', refreshBtn("msa")) +
        card("Latest announcements", posts ? '<div class="adm-list">' + posts + "</div>" : '<p class="muted">No announcements.</p>');
    });
  }

  function drawAdmins(data) {
    var go = data ? Promise.resolve(data) : api("admins");
    go.then(function (r) {
      if (st.tab !== "admins") return;
      if (!r.ok) return failed(r);
      var rows = (r.admins || []).map(function (a) {
        return '<div class="adm-post"><div class="adm-post-main"><b>' + esc(a.email || "Hasn’t signed in yet") + "</b>" +
          '<span class="muted adm-user-sub">Added ' + esc(when(a.added_at)) + (a.email ? "" : " · id " + esc(a.id.slice(0, 10)) + "…") + "</span></div>" +
          (a.me ? badge("badge-ok", "You") : '<button class="btn btn-danger btn-sm" type="button" data-act="admin-remove" data-id="' + esc(a.id) + '" data-email="' + esc(a.email || "this admin") + '">' + icon("trash") + "<span>Remove</span></button>") + "</div>";
      }).join("");
      $("adm-panel").innerHTML =
        card("Admins", '<div class="adm-list">' + rows + "</div>" +
          '<form class="adm-inline" id="adm-admin-form"><label class="visually-hidden" for="adm-admin-email">Admin’s email</label>' +
            '<input class="input input-sm" id="adm-admin-email" type="email" placeholder="name@gmail.com" autocomplete="off" required />' +
            '<button class="btn btn-sm" type="submit">' + icon("plus") + "<span>Add admin</span></button></form>" +
          '<p class="muted lab-small">Admins can see every account’s email and use everything on this page. They open it by signing in with <b>Google</b> using this email (the More menu and the sidebar show them an Admin Panel link). ' +
            "Only a SHA-256 hash of the email is used to check. You can’t remove yourself, and there’s always at least one admin. The AI Testing Lab (#/lab) stays the owner’s.</p>", refreshBtn("admins"));
    });
  }

  function drawLog(more) {
    var offset = more && st.log ? st.log.entries.length : 0;
    api("audit", { offset: offset }).then(function (r) {
      if (st.tab !== "log") return;
      if (!r.ok) return failed(r);
      st.log = { total: r.total, entries: (more && st.log ? st.log.entries : []).concat(r.entries || []) };
      var rows = st.log.entries.map(function (e) {
        var target = e.target ? (e.target_id ? '<a href="#/admin/user/' + esc(e.target_id) + '">' + esc(e.target) + "</a>" : esc(e.target)) : "";
        return '<li class="adm-log-row"><span class="adm-log-when">' + esc(when(e.at)) + "</span>" +
          '<span><b>' + esc(ACTION_LABEL[e.action] || e.action) + "</b>" + (target ? " · " + target : "") + (e.detail ? ' <span class="muted">— ' + esc(e.detail) + "</span>" : "") +
          '<br><span class="muted adm-user-sub">' + esc(e.action === "denied" ? "by a signed-in account that isn’t an admin" : "by " + (e.by || "a deleted admin")) + "</span></span></li>";
      }).join("");
      $("adm-panel").innerHTML = card("Activity log", (rows ? '<ol class="adm-log">' + rows + "</ol>" : '<p class="muted">Nothing yet.</p>') +
        (st.log.entries.length < r.total ? '<button class="btn btn-outline btn-sm" type="button" data-act="log-more">Load more</button>' : ""),
        '<span class="muted lab-small">' + int(r.total) + " entries · kept 2 years</span>" +
        '<button class="btn btn-ghost btn-sm" type="button" data-act="export-log" title="Download CSV" aria-label="Download CSV">' + icon("download") + "</button>" + refreshBtn("log"));
    });
  }

  /* ── One account ──────────────────────────────────────────────── */
  function openUser(id) {
    st.openId = id;
    var dlg = $("admin-dialog"), body = $("admin-dialog-body");
    body.innerHTML = '<div class="modal-head"><h2 id="admin-dialog-h">Account</h2><button class="icon-btn" data-close type="button" aria-label="Close">' + icon("x") + "</button></div>" +
      '<p class="muted">Loading…</p>';
    if (!dlg.open) SS.openDialog(dlg);
    api("user", { id: id }).then(function (r) {
      if (st.openId !== id) return;
      if (!r.ok) {
        if (r.error === "forbidden" || r.error === "signed_out" || r.error === "invalid_session") { dlg.close(); return failed(r); }
        body.querySelector("p").textContent = r.message || "Couldn't load this account.";
        return;
      }
      drawUser(r.user);
    });
  }
  function drawUser(u) {
    var body = $("admin-dialog-body"), ai = u.ai || {}, sync = u.sync || {}, msa = u.msa, flag = u.flag;
    var me = st.me && u.email && u.email.toLowerCase() === st.me.email;
    var locked = u.admin || me;
    var html =
      '<div class="modal-head"><h2 id="admin-dialog-h" class="adm-dlg-title">' + esc(who(u)) + '</h2><button class="icon-btn" data-close type="button" aria-label="Close">' + icon("x") + "</button></div>" +
      '<div class="modal-scroll"><div class="lab-badges">' + badges(u) + (u.ai && u.ai.paused_until ? badge("badge-warn", "AI paused · " + until(u.ai.paused_until)) : "") + "</div>" +
      (flag && flag.status === "open" ? '<p class="adm-flagbox">' + icon("info") + "<span><b>Flagged " + esc(ago(flag.flagged_at)) + ":</b> " +
        esc(flag.word ? "the email or name contains “" + mask(flag.word) + "”" : flag.note || "by an admin") + "</span></p>" : "") +
      (u.ban ? '<div class="adm-banbox"><b>' + icon("lock") + "<span>Banned " + esc(ago(u.ban.banned_at) + (u.ban.by ? " by " + u.ban.by : "")) + "</span></b>" +
        '<dl class="adm-dl">' + dd("Reason", reasonLabel(u.ban.reason)) + (u.ban.message ? dd("They see", u.ban.message) : "") + (u.ban.note ? dd("Private note", u.ban.note) : "") +
        dd("Ends", new Date(u.ban.until).getTime() - Date.now() > 50 * 365 * 864e5 ? "When unbanned" : when(u.ban.until)) + dd("Email", u.email_blocked ? "Blocked" : "Not blocked") + "</dl></div>" : "") +
      '<h3 class="adm-h3">Account</h3><dl class="adm-dl">' +
        dd("Name", u.name || "—") + dd("Signs in with", (u.providers && u.providers.length ? u.providers : [u.provider]).map(provider).join(", ")) +
        dd("Joined", when(u.created_at)) + dd("Last sign-in", u.last_sign_in_at ? when(u.last_sign_in_at) + " (" + ago(u.last_sign_in_at) + ")" : "Never") +
        dd("Email confirmed", u.email_confirmed_at ? when(u.email_confirmed_at) : u.confirmed ? "Phone confirmed" : "No") +
        dd("Language", u.locale || "—") + dd("Banned", u.banned_until ? "Until " + (until(u.banned_until) === "until unbanned" ? "unbanned" : when(u.banned_until)) : "No") +
        dd("Community Rules", u.rules_version ? "Agreed (" + u.rules_version + ")" : "Not yet") + (u.email_blocked && !u.ban ? dd("Email", "Blocked") : "") +
        '<div><dt>Account id</dt><dd><code class="adm-id">' + esc(u.id) + '</code> <button class="btn btn-ghost btn-sm" type="button" data-uact="copy-id">' + icon("copy") + "<span>Copy</span></button></dd></div></dl>" +
      '<h3 class="adm-h3">Uses</h3><dl class="adm-dl">' +
        dd("Synced items", int(sync.items) + (sync.last ? " · last " + ago(sync.last) : "")) + dd("Family: children", int(u.family_children)) +
        dd("NVHS MSA", msa ? msa.name + " · " + msa.status + " (" + msa.via + ")" : "Not a member") +
        dd("MSA admin", u.msa_admin ? "Yes · " + int(u.msa_posts) + " posts" : "No") + "</dl>" +
      '<h3 class="adm-h3">SalaamStreet AI</h3><dl class="adm-dl">' +
        dd("Questions", int(ai.questions) + " in all · " + int(ai.questions_7d) + " this week") + dd("Last question", ai.last ? ago(ai.last) : "Never") +
        dd("Rated", "👍 " + int(ai.helpful) + " · 👎 " + int(ai.unhelpful)) + dd("Refused · 30 days", int(ai.refused_30d)) +
        dd("Warnings", int(ai.strikes) + " of 3" + (ai.pauses ? " · paused " + ai.pauses + "× in all" : "")) +
        dd("Terms", ai.terms_version ? "Accepted " + when(ai.terms_accepted_at) : "Not yet") + "</dl>" +
      '<p class="muted lab-small">Counts only. SalaamStreet never stores anyone’s AI conversations, and this page never shows synced notes or bookmarks.</p>' +
      ((u.warning_list && u.warning_list.length) ? '<h3 class="adm-h3">Warnings</h3><ol class="adm-log">' + u.warning_list.map(function (w) {
        return '<li class="adm-log-row"><span class="adm-log-when">' + esc(when(w.at)) + "</span><span><b>" + esc(reasonLabel(w.reason)) + "</b>" +
          (w.message ? ' <span class="muted">— ' + esc(w.message) + "</span>" : "") + '<br><span class="muted adm-user-sub">' + esc(w.seen_at ? "Seen " + ago(w.seen_at) : "Not seen yet") + "</span></span></li>";
      }).join("") + "</ol>" : "") +
      ((u.appeals && u.appeals.length) ? '<h3 class="adm-h3">Appeals</h3><ol class="adm-log">' + u.appeals.map(function (ap) {
        return '<li class="adm-log-row"><span class="adm-log-when">' + esc(when(ap.at)) + "</span><span><b>" + esc(ap.status === "open" ? "Waiting" : ap.status === "accepted" ? "Accepted" : "Turned down") + "</b> — " + esc(ap.text) +
          (ap.reply ? '<br><span class="muted adm-user-sub">Reply: ' + esc(ap.reply) + "</span>" : "") + "</span></li>";
      }).join("") + "</ol>" : "");
    if (locked) {
      html += '<p class="adm-flagbox">' + icon("lock") + "<span>" + (me ? "This is your own account." : "This account is an admin.") +
        " Admins can’t be banned, signed out or deleted here" + (me ? "." : " — remove them from the admin list first.") + "</span></p>";
    } else {
      html += '<h3 class="adm-h3">Actions</h3><div class="adm-actions">' +
        (u.banned_until
          ? '<button class="btn btn-outline" type="button" data-uact="unban">' + icon("check") + "<span>Unban</span></button>"
          : '<button class="btn btn-danger" type="button" data-uact="ban">' + icon("lock") + "<span>Ban…</span></button>") +
        '<button class="btn btn-outline" type="button" data-uact="warn">' + icon("info") + "<span>Warn…</span></button>" +
        '<button class="btn btn-outline" type="button" data-uact="sign-out">' + icon("logout") + "<span>Sign out everywhere</span></button>" +
        (flag && flag.status === "open"
          ? '<button class="btn btn-outline" type="button" data-uact="dismiss">' + icon("check") + "<span>Dismiss flag</span></button>"
          : '<button class="btn btn-outline" type="button" data-uact="flag">' + icon("info") + "<span>Flag for review</span></button>") +
        (ai.paused_until || ai.strikes
          ? '<button class="btn btn-outline" type="button" data-uact="ai-restore">' + icon("sparkle") + "<span>Restore SalaamStreet AI</span></button>"
          : "") +
        (ai.paused_until ? "" : '<button class="btn btn-outline" type="button" data-uact="ai-pause">' + icon("sparkle") + "<span>Pause SalaamStreet AI · 30 days</span></button>") +
        "</div>" +
        '<details class="adm-danger"><summary>' + icon("trash") + "<span>Delete this account</span></summary>" +
          "<p>This deletes the account and everything that belongs to it: synced data, Family children, MSA membership and AI record. It can’t be undone. " +
          "The person could sign up again with the same email — ban instead if you want to keep them out.</p>" +
          '<label class="field-l" for="adm-del-confirm">Type <b>' + esc(u.email || u.phone || "") + "</b> to confirm</label>" +
          '<input class="input" id="adm-del-confirm" autocomplete="off" autocapitalize="off" spellcheck="false" />' +
          '<input class="input input-sm" id="adm-del-why" maxlength="150" placeholder="Reason (for the log)" autocomplete="off" />' +
          '<button class="btn btn-danger" type="button" data-uact="delete" disabled>' + icon("trash") + "<span>Delete account</span></button></details>";
    }
    html += '<p class="lab-err" id="adm-u-err" role="alert" hidden></p>';
    if (u.history && u.history.length) {
      html += '<h3 class="adm-h3">History</h3><ol class="adm-log">' + u.history.map(function (e) {
        return '<li class="adm-log-row"><span class="adm-log-when">' + esc(when(e.at)) + "</span><span><b>" + esc(ACTION_LABEL[e.action] || e.action) + "</b>" +
          (e.detail ? ' <span class="muted">— ' + esc(e.detail) + "</span>" : "") + '<br><span class="muted adm-user-sub">by ' + esc(e.by || "a deleted admin") + "</span></span></li>";
      }).join("") + "</ol>";
    }
    body.innerHTML = html + "</div>";
    body.onclick = function (e) { var b = e.target.closest("[data-uact]"); if (b) userAction(u, b); };
    var conf = $("adm-del-confirm");
    if (conf) conf.oninput = function () {
      body.querySelector('[data-uact="delete"]').disabled = this.value.trim().toLowerCase() !== String(u.email || u.phone || "").trim().toLowerCase();
    };
  }
  function dd(label, value) { return "<div><dt>" + esc(label) + "</dt><dd>" + esc(value) + "</dd></div>"; }
  function userAction(u, b) {
    var a = b.getAttribute("data-uact"), err = $("adm-u-err");
    if (a === "copy-id") {
      SS.ui.copyText(u.id);
      return;
    }
    var req = null, done = "";
    if (a === "ban" || a === "warn") { reasonForm(a, [{ id: u.id, label: who(u) }], { reason: u.flagged ? "offensive_name" : "" }); return; }
    if (a === "unban") { req = ["unban", { id: u.id }]; done = "Unbanned."; }
    else if (a === "sign-out") {
      if (!confirm("Sign " + who(u) + " out on every device?")) return;
      req = ["sign_out", { id: u.id }]; done = "Signed out everywhere.";
    } else if (a === "dismiss") { req = ["flag", { id: u.id, op: "dismiss" }]; done = "Flag dismissed."; }
    else if (a === "flag") {
      var note = window.prompt("Why are you flagging this account? (for the log)", "");
      if (note === null) return;
      req = ["flag", { id: u.id, op: "add", note: note }]; done = "Flagged.";
    } else if (a === "ai-pause") {
      if (!confirm("Pause SalaamStreet AI for " + who(u) + " for 30 days?")) return;
      req = ["ai_member", { id: u.id, op: "pause", days: 30 }]; done = "SalaamStreet AI paused.";
    } else if (a === "ai-restore") { req = ["ai_member", { id: u.id, op: "restore" }]; done = "SalaamStreet AI restored."; }
    else if (a === "delete") {
      if (!confirm("Delete " + who(u) + " and all their data for good?")) return;
      req = ["delete", { id: u.id, confirm: $("adm-del-confirm").value, reason: $("adm-del-why").value }]; done = "Deleted.";
    }
    if (!req) return;
    b.disabled = true;
    api(req[0], req[1]).then(function (r) {
      b.disabled = false;
      if (!r.ok) {
        if (r.error === "forbidden" || r.error === "signed_out" || r.error === "invalid_session") { $("admin-dialog").close(); return failed(r); }
        err.textContent = r.message || "That didn't work."; err.hidden = false; return;
      }
      SS.toast(done);
      if (a === "delete") { $("admin-dialog").close(); draw(); return; }
      openUser(u.id);
      reloadQuietly();
    });
  }
  /** Ban or warn one or more accounts: a Community Rules reason, a message the person sees and (ban) a private note,
      how long, and whether to block the email. Opens in the account sheet. */
  function reasonForm(kind, people, preset) {
    var ban = kind === "ban", dlg = $("admin-dialog"), body = $("admin-dialog-body"), names = people.map(function (p) { return p.label; });
    body.innerHTML = '<div class="modal-head"><h2 id="admin-dialog-h">' + esc((ban ? "Ban " : "Warn ") + (people.length === 1 ? names[0] : people.length + " accounts")) + "</h2>" +
      '<button class="icon-btn" data-close type="button" aria-label="Close">' + icon("x") + "</button></div>" +
      '<form class="modal-scroll adm-reason" id="adm-reason-form">' +
      (people.length > 1 ? '<p class="muted lab-small">' + esc(names.slice(0, 6).join(", ") + (names.length > 6 ? " and " + (names.length - 6) + " more" : "")) + "</p>" : "") +
      '<label class="field-l" for="adm-r-reason"><b>Reason</b> <span class="tiny">(from the Community Rules; they see it in their language)</span></label>' + reasonSelect("adm-r-reason", (preset && preset.reason) || "offensive_name") +
      (ban ? '<label class="field-l" for="adm-r-days"><b>How long</b></label><select class="input input-sm" id="adm-r-days">' +
        '<option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option><option value="" selected>Until unbanned</option></select>' : "") +
      '<label class="field-l" for="adm-r-msg"><b>Message they\u2019ll see</b> <span class="tiny">(optional; needed for \u201cOther\u201d)</span></label>' +
      '<textarea class="input" id="adm-r-msg" rows="3" maxlength="500" placeholder="' + (ban ? "For example: Your email contains a slur. Make a new account with a respectful email." : "For example: Please only ask SalaamStreet AI Islamic questions.") + '"></textarea>' +
      (ban ? '<label class="field-l" for="adm-r-note"><b>Private note</b> <span class="tiny">(admins only)</span></label><input class="input input-sm" id="adm-r-note" maxlength="500" autocomplete="off" />' +
        '<label class="adm-check"><input type="checkbox" id="adm-r-block"' + (preset && preset.block ? " checked" : "") + " /> <span>Also block the email from making a new account</span></label>" +
        '<p class="muted lab-small">They can still sign in, and see the reason, your message, when it ends and an Appeal button. Their account\u2019s online features stop at once on every device \u2014 SalaamStreet AI, the NVHS MSA and sync \u2014 while everything that works without an account keeps working. With \u201cOffensive name or email\u201d the ban is strict: the app shows only the ban until it\u2019s lifted.</p>'
        : '<p class="muted lab-small">They see it the next time they open SalaamStreet, once, with the reason and your message.</p>') +
      '<p class="lab-err" id="adm-r-err" role="alert" hidden></p>' +
      '<div class="modal-actions"><button class="btn ' + (ban ? "btn-danger" : "") + '" type="submit">' + icon(ban ? "lock" : "info") + "<span>" + (ban ? "Ban" : "Send warning") + "</span></button></div></form>";
    if (!dlg.open) SS.openDialog(dlg);
    var reasonEl = $("adm-r-reason");
    if (ban && preset && preset.reason === "offensive_name") $("adm-r-block").checked = true;
    $("adm-reason-form").onsubmit = function (e) {
      e.preventDefault();
      var err = $("adm-r-err"), btn = this.querySelector('[type="submit"]'), msg = $("adm-r-msg").value.trim();
      if (reasonEl.value === "other" && !msg) { err.textContent = "With \u201cOther\u201d, write a message saying why."; err.hidden = false; return; }
      var payload = { reason: reasonEl.value, message: msg };
      if (ban) { payload.days = $("adm-r-days").value ? Number($("adm-r-days").value) : null; payload.note = $("adm-r-note").value.trim(); payload.block = $("adm-r-block").checked; }
      if (people.length > 1 && !confirm((ban ? "Ban " : "Warn ") + people.length + " accounts?")) return;
      btn.disabled = true;
      var fails = [], i = 0;
      (function next() {
        if (i >= people.length) {
          btn.disabled = false;
          if (fails.length) { err.textContent = fails.length + " didn\u2019t work: " + fails.join("; "); err.hidden = false; return; }
          SS.toast(ban ? (people.length === 1 ? "Banned." : people.length + " accounts banned.") : (people.length === 1 ? "Warning sent." : people.length + " warnings sent."));
          st.sel = {};
          if (people.length === 1 && st.openId === people[0].id) openUser(people[0].id); else dlg.close();
          reloadQuietly();
          return;
        }
        var p = people[i++];
        api(kind, Object.assign({ id: p.id }, payload)).then(function (r) {
          if (!r.ok) {
            if (r.error === "forbidden" || r.error === "signed_out" || r.error === "invalid_session") { dlg.close(); return failed(r); }
            fails.push(p.label + " (" + (r.message || r.error) + ")");
          }
          next();
        });
      })();
    };
  }
  /** A CSV file made on this device (cells that look like formulas are made safe for spreadsheets). */
  function downloadCsv(name, header, rows) {
    var cell = function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) || /^[=+\-@]/.test(v) ? '"' + v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"' : v; };
    var lines = [header.map(cell).join(",")].concat(rows.map(function (r) { return r.map(cell).join(","); }));
    var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name + "-" + SS.localDate(new Date()) + ".csv";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function exportUsers(b) {
    b.disabled = true;
    api("export_users", { search: st.q.search, filter: st.q.filter }).then(function (r) {
      b.disabled = false;
      if (!r.ok) return failed(r);
      downloadCsv("salaamstreet-users", ["Email", "Phone", "Name", "Sign-in", "Joined", "Last sign-in", "Confirmed", "Banned until", "Ban reason", "Flagged", "Warnings", "Admin", "Account id"],
        (r.users || []).map(function (u) {
          return [u.email, u.phone, u.name, u.provider, u.created_at, u.last_sign_in_at, u.confirmed ? "yes" : "no", u.banned_until || "", u.ban_reason ? reasonLabel(u.ban_reason) : "",
            u.flagged ? "yes" : "", u.warnings || 0, u.admin ? "yes" : "", u.id];
        }));
    });
  }
  function exportLog(b) {
    b.disabled = true;
    var all = [];
    (function page(offset) {
      api("audit", { offset: offset }).then(function (r) {
        if (!r.ok) { b.disabled = false; return failed(r); }
        all = all.concat(r.entries || []);
        if (all.length < r.total && all.length < 5000 && (r.entries || []).length) return page(all.length);
        b.disabled = false;
        downloadCsv("salaamstreet-admin-log", ["When", "Action", "Account", "Details", "By"], all.map(function (e) {
          return [e.at, ACTION_LABEL[e.action] || e.action, e.target || "", e.detail || "", e.action === "denied" ? "(not an admin)" : e.by || ""];
        }));
      });
    })(0);
  }
  /** After a change in the dialog: refresh the list behind it without losing the place. */
  function reloadQuietly() {
    if (st.tab === "users" && st.users) drawUsers();
    else if (st.tab !== "users") draw();
  }

  /* ── Panel events ─────────────────────────────────────────────── */
  function onPanelClick(e) {
    var b = e.target.closest("[data-act]");
    if (!b) {
      var u = e.target.closest("[data-user]");
      if (u) openUser(u.getAttribute("data-user"));
      return;
    }
    var act = b.getAttribute("data-act");
    if (act === "refresh") return draw();
    if (shopClick(act, b) || pfClick(act, b)) return;
    if (act === "filter") { st.q.filter = b.getAttribute("data-filter"); return drawUsers(); }
    if (act === "more") return drawUsers(true);
    if (act === "log-more") return drawLog(true);
    if (act === "show-words") { st.showWords = !st.showWords; return drawFlags(); }
    if (act === "flag") return simple("flag", { id: b.getAttribute("data-id"), op: b.getAttribute("data-op") }, b, b.getAttribute("data-op") === "dismiss" ? "Marked as fine." : "Reopened.");
    if (act === "ban-one") return reasonForm("ban", [{ id: b.getAttribute("data-id"), label: b.getAttribute("data-email") }], { reason: b.getAttribute("data-word") ? "offensive_name" : "", block: !!b.getAttribute("data-word") });
    if (act === "warn-one") return reasonForm("warn", [{ id: b.getAttribute("data-id"), label: b.getAttribute("data-email") }], {});
    if (act === "bulk-ban" || act === "bulk-warn") {
      var people = selected().map(function (id) {
        var u = (st.users && st.users.users || []).filter(function (x) { return x.id === id; })[0];
        return { id: id, label: u ? who(u) : id };
      });
      if (people.length) reasonForm(act === "bulk-ban" ? "ban" : "warn", people, {});
      return;
    }
    if (act === "bulk-dismiss") {
      var ids = selected();
      if (!ids.length) return;
      b.disabled = true;
      Promise.all(ids.map(function (id) { return api("flag", { id: id, op: "dismiss" }); })).then(function () { b.disabled = false; st.sel = {}; SS.toast("Flags dismissed."); drawUsers(); });
      return;
    }
    if (act === "bulk-clear") { st.sel = {}; [].forEach.call(document.querySelectorAll("[data-sel]"), function (c) { c.checked = false; }); drawBulk(); return; }
    if (act === "export-users") return exportUsers(b);
    if (act === "export-log") return exportLog(b);
    if (act === "fin-days") { st.finDays = Number(b.getAttribute("data-days")) || 7; return drawFinals(); }
    if (act === "fin-export") return exportFinals(b.getAttribute("data-what"));
    if (act === "appeals-show") { st.appeals = b.getAttribute("data-show"); return drawAppeals(); }
    if (act === "appeal-accept" || act === "appeal-deny") {
      var accept = act === "appeal-accept", id = b.getAttribute("data-id"), reply = ($("adm-reply-" + id) || {}).value || "";
      if (!confirm(accept ? "Lift this ban? They can sign in again straight away." : "Turn down this appeal? They\u2019ll see your reply.")) return;
      return simple("appeal_decide", { id: Number(id), accept: accept, reply: reply }, b, accept ? "Ban lifted." : "Appeal turned down.");
    }
    if (act === "unblock") {
      if (!confirm("Unblock " + b.getAttribute("data-email") + "? It can be used to make an account again.")) return;
      return simple("blocked_set", { remove: b.getAttribute("data-id") }, b, "Unblocked.");
    }
    if (act === "word-remove") return simple("screening_set", { remove: b.getAttribute("data-word") }, b, "Word removed.");
    if (act === "post-delete") {
      if (!confirm("Take down “" + b.getAttribute("data-title") + "” for everyone? This can’t be undone.")) return;
      return simple("msa_delete_post", { id: b.getAttribute("data-id") }, b, "Post taken down.");
    }
    if (act === "admin-remove") {
      if (!confirm("Remove " + b.getAttribute("data-email") + " as an admin? They lose access to this panel straight away.")) return;
      b.disabled = true;
      api("admins_set", { remove: b.getAttribute("data-id") }).then(function (r) {
        if (!r.ok) { b.disabled = false; return failed(r); }
        SS.toast("Admin removed.");
        drawAdmins(r);
      });
    }
  }
  function simple(action, body, b, done) {
    if (b) b.disabled = true;
    api(action, body).then(function (r) {
      if (b) b.disabled = false;
      if (!r.ok) return failed(r);
      SS.toast(done);
      draw();
    });
  }
  function onPanelSubmit(e) {
    var f = e.target;
    e.preventDefault();
    if (f.id === "adm-search") { st.q.search = $("adm-q").value.trim(); drawUsers(); return; }
    if (f.id === "adm-word-form") {
      var w = $("adm-word").value.trim();
      if (w) simple("screening_set", { add: w }, f.querySelector("button"), "Word added. Matching accounts are flagged.");
      return;
    }
    if (f.id === "adm-block-form") {
      var em = $("adm-block-email").value.trim();
      if (em && confirm("Block " + em + " from making a SalaamStreet account?")) simple("blocked_set", { add: em, reason: $("adm-block-reason").value }, f.querySelector("button"), "Email blocked.");
      return;
    }
    if (f.id === "adm-shop-form") return saveShop();
    if (f.id === "pf-add") return pfAdd();
    if (f.id === "adm-shop-beta") {
      var sout = $("adm-beta-out");
      sout.textContent = "Saving…";
      db(function (c) { return c.from("shop_settings").update({ beta_text: $("adm-beta-text").value.trim(), beta_on: $("adm-beta-on").checked }).eq("id", true).select("id").single(); }, function (m) { sout.textContent = m; })
        .then(function (ok) { if (ok) sout.textContent = "Saved."; });
      return;
    }
    if (f.id === "adm-banner-form") {
      var bout = $("adm-banner-out"), u = $("adm-banner-until").value;
      bout.textContent = "Saving…";
      api("notice_set", { text: $("adm-banner-text").value, tone: $("adm-banner-tone").value, active: $("adm-banner-on").checked, until: u ? new Date(u).toISOString() : null }).then(function (r) {
        if (!r.ok) { bout.textContent = r.message || "Couldn\u2019t save."; return; }
        try { localStorage.removeItem("ss-notice"); } catch (e) { /* noop */ }
        bout.textContent = r.notice.active ? "Saved — showing on Home." : "Saved — not showing.";
      });
      return;
    }
    if (f.id === "adm-admin-form") {
      var mail = $("adm-admin-email").value.trim();
      if (!mail || !confirm("Make " + mail + " an admin? They’ll see every account and can ban and delete them.")) return;
      api("admins_set", { add: mail }).then(function (r) {
        if (!r.ok) return failed(r);
        SS.toast("Admin added.");
        drawAdmins(r);
      });
      return;
    }
    if (f.id === "adm-ai-form") {
      var out = $("adm-ai-out");
      out.textContent = "Saving…";
      api("ai_set", { patch: { user_daily_limit: Number(f.elements.user_daily_limit.value), daily_limit: Number(f.elements.daily_limit.value) } }).then(function (r) {
        if (!r.ok) { out.textContent = r.message || "Couldn't save."; return; }
        out.textContent = "Saved.";
      });
    }
  }
  function onPanelChange(e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute("data-pf")) return pfChange(t);
    if (t.hasAttribute && t.hasAttribute("data-sel")) { st.sel[t.getAttribute("data-sel")] = t.checked; drawBulk(); return; }
    if (t.getAttribute && t.getAttribute("data-act") === "fin-off") {
      try { if (t.checked) localStorage.setItem("finals-stats-off", "1"); else localStorage.removeItem("finals-stats-off"); } catch (err) { /* private mode */ }
      SS.toast(t.checked ? "Your visits to /finals on this device won\u2019t count." : "Your visits to /finals on this device count again.");
      return;
    }
    if (t.id === "adm-block") {
      if (t.checked && !confirm("Refuse every new sign-up whose email or name contains a screened word?")) { t.checked = false; return; }
      simple("screening_set", { block: t.checked }, null, t.checked ? "Matching sign-ups will be refused." : "Matching sign-ups will be flagged.");
    } else if (t.id === "adm-ai-on") {
      if (!t.checked && !confirm("Turn off SalaamStreet AI for everyone?")) { t.checked = true; return; }
      simple("ai_set", { patch: { enabled: t.checked } }, null, t.checked ? "SalaamStreet AI is on." : "SalaamStreet AI is off.");
    } else if (t.id === "adm-ai-open") {
      if (!t.checked && !confirm("Close SalaamStreet AI? Everyone but the Lab's admin will be told it's closed for now.")) { t.checked = true; return; }
      simple("ai_set", { patch: { beta_open: t.checked } }, null, t.checked ? "Open to everyone." : "Closed.");
    }
  }

  /* ── View ─────────────────────────────────────────────────────── */
  /** #/admin, #/admin/<tab>, #/admin/user/<id>. */
  SS.adminPage = function (params) {
    shell();
    var first = (params && params[0]) || "overview";
    if (first === "user" && params[1]) { st.openId = params[1]; st.tab = st.tab === "overview" ? "users" : st.tab; }
    else st.tab = TABS.some(function (t) { return t[0] === first; }) ? first : "overview";
    document.title = "Admin Panel — SalaamStreet";
    $("tb-title").textContent = "Admin Panel";
    if (st.ready) { draw(); return; }
    start();
  };
  SS.adminLeave = function () { clearInterval(waitTimer); clearInterval(st.timer); var d = $("admin-dialog"); if (d && d.open) d.close(); };
  VIEWS = { overview: drawOverview, analytics: drawAnalytics, finals: drawFinals, users: drawUsers, flags: drawFlags, appeals: drawAppeals, ai: drawAi, msa: drawMsa, banner: drawBanner, shop: drawShop, printify: drawPrintify, admins: drawAdmins, log: drawLog };
})();
