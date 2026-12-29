/* SalaamStreet — app.js (classic script)
   Hash router · theme · locale toggle · navigation · dialogs · shared audio
   player · offline banner · boot. */
(function () {
  "use strict";
  window.SS = window.SS || {};
  var $ = function (id) { return document.getElementById(id); };
  function useIcon(el, name) {
    var u = el.querySelector("use");
    if (u) u.setAttribute("href", "#i-" + name);
  }

  /* ── Theme ──────────────────────────────────────────────────── */
  var THEME_BG = { light: "#f6faf7", dark: "#0a100d" };
  /** The theme to show right now: the saved choice, or the system's for "system". */
  SS.resolvedTheme = function (pref) {
    if (pref === "light" || pref === "dark") return pref;
    try { return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; } catch (e) { return "light"; }
  };
  /** Paint a theme everywhere the startup script in index.html does — page,
      browser chrome, iOS status bar, launch images and manifest — so a theme change
      (by the user, the system, or account sync) is the same as a fresh load. */
  SS.paintTheme = function (mode) {
    var d = document.documentElement;
    var changed = d.getAttribute("data-theme") !== mode;
    if (changed) {
      // Switch instantly: no half-light/half-dark frame from CSS transitions.
      d.classList.add("theme-switching");
      d.setAttribute("data-theme", mode);
      void d.offsetWidth;
      setTimeout(function () { d.classList.remove("theme-switching"); }, 60);
    }
    var tc = document.querySelectorAll('meta[name="theme-color"]'), i;
    for (i = 0; i < tc.length; i++) { tc[i].setAttribute("content", THEME_BG[mode]); tc[i].removeAttribute("media"); }
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute("content", mode);
    var st = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (st) st.setAttribute("content", mode === "dark" ? "black" : "default");
    var mf = document.querySelector('link[rel="manifest"][data-dark]');
    if (mf) {
      if (!mf.getAttribute("data-light")) mf.setAttribute("data-light", mf.getAttribute("href"));
      var want = mf.getAttribute(mode === "dark" ? "data-dark" : "data-light");
      if (mf.getAttribute("href") !== want) mf.setAttribute("href", want);
    }
    // Launch screens: per system appearance for "system", else the chosen theme (see index.html).
    var pref = SS.store && SS.store.settings ? SS.store.settings().theme : null;
    var sp = document.querySelectorAll('link[rel="apple-touch-startup-image"][data-scheme]');
    for (i = 0; i < sp.length; i++) {
      var own = pref === "light" || pref === "dark" ? mode : sp[i].getAttribute("data-scheme");
      sp[i].setAttribute("href", sp[i].getAttribute(own === "dark" ? "data-dark" : "data-light"));
    }
  };
  SS.applyTheme = function () {
    var s = SS.store.settings();
    var pref = s.theme === "light" || s.theme === "dark" ? s.theme : "system";
    SS.paintTheme(SS.resolvedTheme(pref));
    var label = SS.i18n.t("settings.theme") + ": " + SS.i18n.t("settings.theme" + pref.charAt(0).toUpperCase() + pref.slice(1));
    var tb = $("theme-toggle");
    if (tb) { tb.setAttribute("aria-label", label); tb.title = label; }
    if (currentView === "settings" && $("st-theme") && $("st-theme").value !== pref) $("st-theme").value = pref;
  };

  function cycleTheme() {
    var order = ["system", "light", "dark"];
    var s = SS.store.settings();
    var next = order[(order.indexOf(s.theme) + 1) % order.length];
    SS.store.saveSettings({ theme: next });
    SS.applyTheme();
    SS.toast(SS.i18n.t("settings.theme") + ": " + SS.i18n.t("settings.theme" + next.charAt(0).toUpperCase() + next.slice(1)));
    if (currentView === "settings") $("st-theme").value = next;
  }

  /* ── Locale ─────────────────────────────────────────────────── */
  SS.updateLocaleToggle = function () {
    var cur = SS.i18n.getLocale(), name = "";
    SS.i18n.LANGS.forEach(function (l) { if (l.code === cur) name = l.name; });
    $("locale-label").textContent = name;
    $("locale-label").setAttribute("lang", cur);
  };
  SS.changeLocale = function (next) {
    SS.i18n.load(next).then(function (code) {
      SS.store.saveSettings({ locale: code });
      // Readers who never picked a translation get one in their new language.
      var match = { ur: "ur.jalandhry", bn: "bn.bengali", id: "id.indonesian", tr: "tr.diyanet", fr: "fr.hamidullah", ru: "ru.kuliev", en: "en.sahih" }[code];
      var curTr = SS.store.settings().translation;
      if (match && (curTr === "en.sahih" || curTr === SS.store.get("translation:auto"))) {
        SS.store.saveSettings({ translation: match });
        SS.store.set("translation:auto", match);
      }
      SS.i18n.setLocale(code);
      SS.updateLocaleToggle();
      SS.applyTheme();
      SS.audio.refreshLabel();
      navigate(true); // re-render the active view in the new language
    });
  };
  function openLangSheet() {
    var dlg = $("lang-sheet"), cur = SS.i18n.getLocale(), html = "";
    SS.i18n.LANGS.forEach(function (l) {
      html += '<button class="lang-opt' + (l.code === cur ? " on" : "") + '" type="button" data-lang="' + l.code + '" lang="' + l.code + '" dir="' + l.dir + '" aria-pressed="' + (l.code === cur) + '">' +
        "<span>" + SS.esc(l.name) + "</span>" + (l.draft ? '<span class="badge badge-src">' + SS.esc(SS.i18n.t("lang.draft")) + "</span>" : "") +
        (l.code === cur ? '<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>' : "") + "</button>";
    });
    $("lang-list").innerHTML = html;
    $("lang-list").onclick = function (e) {
      var b = e.target.closest("[data-lang]");
      if (!b) return;
      dlg.close();
      if (b.getAttribute("data-lang") !== SS.i18n.getLocale()) SS.changeLocale(b.getAttribute("data-lang"));
    };
    if (dlg.showModal && !dlg.open) SS.openDialog(dlg);
  }

  /* ── Audio player (shared, survives view switches) ─────────── */
  var audio = null, curSurah = 0, curAyah = 0, curMeta = null;
  var singleAyah = false; // stop after this ayah (e.g. the home Ayah of the Day)
  // Repeat each ayah: 0 = off, then 3×, 5×, 10×, or endlessly (memorization).
  var REPEATS = [0, 3, 5, 10, Infinity], repeatIdx = 0, repeatLeft = 0;
  var brIdx = 0; // index into SS.AUDIO_BITRATES currently being tried

  function currentReciter() { return SS.store.settings().reciter; }
  function reciterName() {
    var id = currentReciter();
    for (var i = 0; i < SS.RECITERS.length; i++) {
      if (SS.RECITERS[i].id === id) return SS.i18n.isAr() ? SS.RECITERS[i].ar : SS.RECITERS[i].en;
    }
    return "";
  }

  function audioSrc(surah, ayah) {
    return SS.AUDIO_URL
      .replace("{bitrate}", String(SS.AUDIO_BITRATES[brIdx]))
      .replace("{edition}", currentReciter())
      .replace("{ayah}", String(SS.globalAyahNumber(surah, ayah)));
  }
  function clearHighlight() {
    var playing = document.querySelectorAll(".ayah-card.playing");
    for (var i = 0; i < playing.length; i++) playing[i].classList.remove("playing");
  }
  /** Highlight the playing ayah — only if that surah is what's on screen. */
  function highlight() {
    clearHighlight();
    if (currentView !== "surah" || SS.readerSurah !== curSurah) return;
    var el = $("ayah-" + curAyah);
    if (el) {
      el.classList.add("playing");
      var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
  }
  function setPlayingUI(playing) {
    var b = $("ab-play");
    useIcon(b, playing ? "pause" : "play");
    b.setAttribute("aria-label", SS.i18n.t(playing ? "common.pause" : "common.play"));
    if ("mediaSession" in navigator) {
      try { navigator.mediaSession.playbackState = playing ? "playing" : "paused"; } catch (e) { /* noop */ }
    }
    // Lets other play buttons (e.g. the Ayah of the Day card) mirror the player.
    document.dispatchEvent(new CustomEvent("ss:audio", { detail: { surah: curSurah, ayah: curAyah, playing: playing } }));
  }
  function ensureAudio() {
    if (audio) return;
    audio = new Audio();
    audio.preload = "auto";
    audio.addEventListener("play", function () { setPlayingUI(true); });
    audio.addEventListener("pause", function () { setPlayingUI(false); });
    var lastPos = 0;
    audio.addEventListener("timeupdate", function () {
      var pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
      $("ab-progress").style.inlineSize = pct + "%";
      // The Lock Screen's progress bar for this ayah (about once a second).
      var ms = navigator.mediaSession;
      if (ms && ms.setPositionState && isFinite(audio.duration) && audio.duration > 0 && Date.now() - lastPos > 900) {
        lastPos = Date.now();
        try { ms.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate || 1 }); } catch (e) { /* noop */ }
      }
    });
    audio.addEventListener("ended", function () {
      if (onEnd) {
        if (playUntil && curAyah < playUntil) return SS.audio.start(curSurah, curAyah + 1, curMeta, true);
        var done = onEnd; onEnd = null;
        setPlayingUI(false); clearHighlight();
        return done(true);
      }
      if (repeatLeft > 1) { repeatLeft--; return SS.audio.start(curSurah, curAyah, curMeta, true); }
      if (singleAyah) { setPlayingUI(false); clearHighlight(); return; }
      if (curMeta && curAyah < curMeta.ayahs) SS.audio.start(curSurah, curAyah + 1, curMeta);
      else if (SS.store.settings().continuousPlay && curSurah < 114) {
        // Optional: carry on into the next surah.
        SS.audio.start(curSurah + 1, 1, SS.SURAHS[curSurah]);
      }
      else { setPlayingUI(false); clearHighlight(); }
    });
    // A reciter not hosted at the current bitrate 404s → try the next bitrate.
    audio.addEventListener("error", function () {
      if (!audio.src) return;
      if (offlineSrc && audio.src === offlineSrc) { // stored file unreadable → stream it instead
        URL.revokeObjectURL(offlineSrc); offlineSrc = "";
        audio.src = audioSrc(curSurah, curAyah);
        var p = audio.play();
        if (p && p.catch) p.catch(function () { setPlayingUI(false); });
        return;
      }
      if (brIdx < SS.AUDIO_BITRATES.length - 1) { brIdx++; playCurrent(); }
      else {
        SS.toast(navigator.onLine === false ? SS.i18n.t("common.offline") : SS.i18n.t("quran.audioError"));
        setPlayingUI(false);
        if (onEnd) { var failed = onEnd; onEnd = null; failed(false); }
      }
    });
    // Once a bitrate works, remember it for this reciter (skip probing next time).
    audio.addEventListener("canplay", function () {
      if (offlineSrc && audio.src === offlineSrc) return;
      SS.store.set("audio:br:" + currentReciter(), brIdx);
    });
    if ("mediaSession" in navigator) {
      var ms = navigator.mediaSession;
      try {
        ms.setActionHandler("play", function () { audio.play(); });
        ms.setActionHandler("pause", function () { audio.pause(); });
        ms.setActionHandler("previoustrack", function () { step(-1); });
        ms.setActionHandler("nexttrack", function () { step(1); });
      } catch (e) { /* unsupported action */ }
      try {
        ms.setActionHandler("seekto", function (d) { if (d && isFinite(d.seekTime)) audio.currentTime = d.seekTime; });
      } catch (e) { /* unsupported action */ }
    }
  }

  var playToken = 0, offlineSrc = "", playUntil = 0, onEnd = null, quiet = false;
  function playCurrent() {
    var token = ++playToken, s = curSurah, a = curAyah;
    function go(src) {
      if (token !== playToken) return; // a newer ayah was asked for meanwhile
      if (offlineSrc && offlineSrc !== src) { URL.revokeObjectURL(offlineSrc); offlineSrc = ""; }
      if (src.indexOf("blob:") === 0) offlineSrc = src;
      audio.src = src;
      audio.playbackRate = +($("ab-speed").value || 1);
      var p = audio.play();
      if (p && p.catch) p.catch(function () { setPlayingUI(false); /* blocked/interrupted; error handler covers 404s */ });
    }
    // Downloaded recitation (Offline Qur'an) plays from the device; everything else streams as before.
    if (SS.offline && SS.offline.hasAudio(currentReciter(), s)) {
      SS.offline.audioUrl(currentReciter(), s, a).then(function (u) { go(u || audioSrc(s, a)); }, function () { go(audioSrc(s, a)); });
    } else go(audioSrc(s, a));
  }

  function step(delta) {
    if (!curMeta) return;
    var n = curAyah + delta;
    if (n < 1 || n > curMeta.ayahs) return;
    SS.audio.start(curSurah, n, curMeta);
  }

  function nowLabel() {
    if (!curMeta) return "";
    return (SS.i18n.isAr() ? curMeta.ar : curMeta.en) + " · " + curSurah + ":" + curAyah;
  }

  SS.audio = {
    /** Play an ayah. opts.single: stop after it instead of carrying on. */
    start: function (surah, ayah, meta, isRepeat, opts) {
      ensureAudio();
      if (!isRepeat) {
        repeatLeft = REPEATS[repeatIdx]; singleAyah = !!(opts && opts.single);
        // Stories (2.9.5): play ayah…until, then call onEnd; quiet keeps the audio bar hidden.
        playUntil = (opts && opts.until) || 0; onEnd = (opts && opts.onEnd) || null; quiet = !!(opts && opts.quiet);
      }
      curSurah = surah; curAyah = ayah; curMeta = meta;
      brIdx = SS.store.get("audio:br:" + currentReciter(), 0) || 0;
      playCurrent();
      if (!quiet) {
        $("audio-bar").hidden = false;
        document.body.classList.add("has-audio");
      }
      $("ab-now").textContent = nowLabel();
      $("ab-now").setAttribute("href", "#/surah/" + surah + "/" + ayah);
      $("ab-prev").disabled = ayah <= 1;
      $("ab-next").disabled = ayah >= meta.ayahs;
      setPlayingUI(true);
      highlight();
      // The Lock Screen / Control Centre card (artwork and all: js/shortcuts.js).
      if (SS.nowPlaying) SS.nowPlaying.show(surah, ayah, meta, reciterName());
      else if ("mediaSession" in navigator && typeof MediaMetadata === "function") {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: (SS.i18n.isAr() ? meta.ar : meta.en) + " " + surah + ":" + ayah,
            artist: reciterName(), album: "SalaamStreet",
          });
        } catch (e) { /* noop */ }
      }
    },
    /** Re-apply highlight after the reader re-renders. */
    sync: function () { if (audio && !audio.paused) highlight(); },
    refreshLabel: function () { if (curMeta) $("ab-now").textContent = nowLabel(); },
    isActive: function () { return !!audio && !$("audio-bar").hidden; },
    /** Is this ayah the one loaded in the player, and is it playing? */
    state: function (surah, ayah) {
      var loaded = !!audio && !$("audio-bar").hidden && curSurah === surah && curAyah === ayah;
      return { loaded: loaded, playing: loaded && !audio.paused };
    },
    pause: function () { if (audio && !audio.paused) audio.pause(); },
    /** Stop and forget any onEnd callback (e.g. leaving a story). */
    stop: function () { onEnd = null; if (audio && !audio.paused) audio.pause(); },
    toggle: function () {
      if (!audio) return;
      if (audio.paused) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); }
      else audio.pause();
    },
    /** The ayah playing now and up to `max` that the "ended" handler above
        would play after it (repeats, story ranges, continuous play), or null.
        Only read by the iOS app, which keeps reciting while the phone is
        locked and the page's JavaScript is paused. */
    plan: function (max) {
      if (!curMeta) return null;
      max = max || 300;
      var next = [], s = curSurah, a = curAyah, meta = curMeta, left = repeatLeft;
      while (next.length < max) {
        if (onEnd) { if (playUntil && a < playUntil) a++; else break; }
        else if (left > 1) left--;
        else if (singleAyah) break;
        else if (a < meta.ayahs) { a++; left = REPEATS[repeatIdx]; }
        else if (SS.store.settings().continuousPlay && s < 114) { s++; a = 1; meta = SS.SURAHS[s - 1]; left = REPEATS[repeatIdx]; }
        else break;
        next.push({ surah: s, ayah: a, src: audioSrc(s, a) });
      }
      return { reciter: currentReciter(), current: { surah: curSurah, ayah: curAyah, src: audioSrc(curSurah, curAyah) }, next: next };
    },
  };

  function wireAudioBar() {
    $("ab-play").onclick = SS.audio.toggle;
    $("ab-prev").onclick = function () { step(-1); };
    $("ab-next").onclick = function () { step(1); };
    $("ab-speed").onchange = function () { if (audio) audio.playbackRate = +this.value; };
    $("ab-repeat").onclick = function () {
      repeatIdx = (repeatIdx + 1) % REPEATS.length;
      var r = REPEATS[repeatIdx];
      repeatLeft = r;
      this.setAttribute("aria-pressed", String(r > 0));
      $("ab-repeat-n").hidden = r === 0;
      $("ab-repeat-n").textContent = r === Infinity ? "∞" : r + "×";
      this.setAttribute("aria-label", r === 0 ? SS.i18n.t("audio.repeatOff") : SS.i18n.f("audio.repeatN", { n: r === Infinity ? "∞" : r }));
      SS.toast(r === 0 ? SS.i18n.t("audio.repeatOff") : SS.i18n.f("audio.repeatN", { n: r === Infinity ? "∞" : r }));
    };
    $("ab-close").onclick = function () {
      if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
      $("audio-bar").hidden = true;
      setPlayingUI(false);
      document.body.classList.remove("has-audio");
      clearHighlight();
    };
  }

  /* ── Dialogs: backdrop tap + [data-close] buttons close them ── */
  function wireDialogs() {
    var dialogs = document.querySelectorAll("dialog.modal");
    Array.prototype.forEach.call(dialogs, function (dlg) {
      dlg.addEventListener("click", function (e) {
        if (e.target === dlg && !dlg.hasAttribute("data-stay")) { // click landed on the backdrop area (data-stay: ignored)
          var r = dlg.getBoundingClientRect();
          var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
          if (!inside) dlg.close();
        }
        if (e.target.closest("[data-close]")) dlg.close();
      });
    });
    // Remember what opened a dialog and give focus back when it closes.
    SS.openDialog = function (dlg) {
      var opener = document.activeElement;
      dlg.addEventListener("close", function restore() {
        dlg.removeEventListener("close", restore);
        if (opener && opener.focus && document.contains(opener)) { try { opener.focus({ preventScroll: true }); } catch (e) { /* noop */ } }
      });
      dlg.showModal();
    };
    var more = $("more-sheet");
    more.addEventListener("click", function (e) { if (e.target.closest("a")) more.close(); });
    // 3.1.0: the round centre button of the bottom bar opens a half-dome of shortcuts.
    // "All" in the dome opens the full grid (#more-sheet). Tapping the dimmed screen, the X or Esc closes it.
    var dome = $("dome"), domeBtn = $("dome-btn");
    domeBtn.onclick = function () {
      if (!dome.showModal) return;
      SS.openDialog(dome);
      domeBtn.setAttribute("aria-expanded", "true");
    };
    dome.addEventListener("close", function () { domeBtn.setAttribute("aria-expanded", "false"); });
    // The dome is for phones only: if the screen grows past phone size (a tablet turned sideways), close it.
    if (window.matchMedia) {
      var wide = window.matchMedia("(min-width: 768px)");
      var onWide = function () { if (wide.matches && dome.open) dome.close(); };
      if (wide.addEventListener) wide.addEventListener("change", onWide); else if (wide.addListener) wide.addListener(onWide);
    }
    dome.addEventListener("click", function (e) {
      if (e.target === dome || e.target.closest("[data-close]")) { dome.close(); return; }
      if (e.target.closest("#more-btn")) {
        dome.close();
        if (more.showModal) SS.openDialog(more);
        return;
      }
      if (e.target.closest("a")) dome.close();
    });
  }

  /* ── Router ─────────────────────────────────────────────────── */
  var VIEWS = ["home", "prayer", "qibla", "quran", "surah", "hadith", "duas", "dhikr", "calendar", "settings",
    "adhkar", "names", "mosques", "learn", "about", "account", "stories", "modes", "mode", "family", "kids", "msa", "lab", "ai", "offline", "admin"];
  // Which nav item to highlight for views that aren't themselves nav items.
  var NAV_ALIAS = { surah: "quran", mode: "modes" };
  // Destinations that live in the phone's half-dome (or its "All" grid) light up the centre button.
  // (3.1.0: Settings and Account have their own tab now, and Qibla lights up Prayer: see data-nav-also.)
  var IN_MORE = { hadith: 1, duas: 1, dhikr: 1, calendar: 1, adhkar: 1, names: 1, mosques: 1, learn: 1, about: 1, stories: 1, modes: 1, family: 1, msa: 1, ai: 1, offline: 1, admin: 1 };
  var TITLE_KEY = {
    home: "nav.dashboard", prayer: "prayer.title", qibla: "qibla.title", quran: "quran.title", surah: "quran.title",
    hadith: "hadith.title", duas: "duas.title", dhikr: "dhikr.title", calendar: "cal.title", settings: "settings.title",
    adhkar: "adhkar.title", names: "names.title", mosques: "mosques.title", learn: "learn.title", about: "about.title",
    account: "account.title", stories: "stories.title", modes: "modes.title", mode: "modes.title",
    family: "family.title", kids: "kids.title", msa: "msa.title", ai: "ai.title", offline: "offp.title",
  };
  var currentView = "", currentHash = "";
  var HOME_TITLE = document.title;
  SS.currentView = function () { return currentView; };

  function parseHash() {
    var h = (location.hash || "#/home").replace(/^#\/?/, "");
    var parts = h.split("/");
    var view = parts.shift() || "home";
    // Shortcut links (#/go/continue, #/go/kahf, …; js/shortcuts.js) stand in for the page they lead to.
    if (view === "go" && SS.shortcuts) {
      var dest = SS.shortcuts.resolve(parts);
      try { history.replaceState(null, "", dest.hash); } catch (e) { /* file:// */ }
      if (dest.after) setTimeout(dest.after, 400);
      parts = dest.hash.replace(/^#\/?/, "").split("/");
      view = parts.shift() || "home";
    }
    if (VIEWS.indexOf(view) === -1) view = "home";
    // 3.0.3: a banned account can't open pages that need it (SalaamStreet AI, the MSA, Family, Admin): the ban shows instead.
    if (SS.standing && SS.standing.guard && SS.standing.guard(view)) {
      try { history.replaceState(null, "", "#/home"); } catch (e) { /* file:// */ }
      view = "home"; parts = [];
    }
    // 3.1.2: Modes are hidden (js/modes.js), so their pages open Home, except on a child's paired device.
    if (SS.modes && SS.modes.hidden && SS.modes.hidden() && { modes: 1, mode: 1, family: 1, kids: 1 }[view] && !SS.modes.kidLocked()) {
      try { history.replaceState(null, "", "#/home"); } catch (e) { /* file:// */ }
      view = "home"; parts = [];
    }
    // Kids Mode (2.10) keeps a child's device inside the Kids area.
    if (SS.modes && SS.modes.kidLocked() && view !== "kids") {
      try { history.replaceState(null, "", "#/kids"); } catch (e) { /* file:// */ }
      view = "kids"; parts = [];
    }
    return { view: view, params: parts };
  }

  function navigate(sameView) {
    var r = parseHash();
    var prevView = currentView;
    var hashChanged = location.hash !== currentHash;
    currentHash = location.hash;

    if (prevView && prevView !== r.view && SS.leave && SS.leave[prevView]) {
      try { SS.leave[prevView](); } catch (e) { if (window.console) console.error(e); }
    }
    currentView = r.view;
    if (SS.modes) SS.modes.apply();

    for (var i = 0; i < VIEWS.length; i++) {
      var sec = $("view-" + VIEWS[i]);
      if (sec) sec.hidden = VIEWS[i] !== r.view;
    }

    var navKey = NAV_ALIAS[r.view] || r.view;
    var links = document.querySelectorAll("[data-nav]");
    for (var j = 0; j < links.length; j++) {
      var key = links[j].getAttribute("data-nav");
      var also = links[j].getAttribute("data-nav-also");
      var on = key === navKey || (key === "more" && IN_MORE[navKey]) || (also && also.split(" ").indexOf(navKey) !== -1);
      links[j].classList.toggle("active", !!on);
      if (links[j].tagName === "A") {
        if (key === navKey) links[j].setAttribute("aria-current", "page");
        else links[j].removeAttribute("aria-current");
      }
    }

    var title = SS.i18n.t(TITLE_KEY[r.view] || "nav.dashboard");
    $("tb-title").textContent = r.view === "home" ? "" : title;
    // Home keeps index.html's search-friendly title in English (it's what Google shows).
    document.title = r.view !== "home" ? title + " — SalaamStreet"
      : SS.i18n.getLocale() === "en" ? HOME_TITLE : "SalaamStreet — " + SS.i18n.t("app.tagline");
    try {
      if (SS.views[r.view]) SS.views[r.view](r.params);
    } catch (err) {
      // Never let one view break the shell.
      if (window.console) console.error(err);
    }

    // New page → top of page, and move focus for screen-reader users.
    // (Skipped for in-page re-renders such as a language switch.)
    if (sameView !== true && hashChanged) {
      var jump = r.view === "surah" && r.params[1];
      if (!jump) window.scrollTo(0, 0);
      if (prevView) {
        var h1s = document.querySelectorAll("#view-" + r.view + " h1"), target = $("main");
        for (var k = 0; k < h1s.length; k++) {
          if (h1s[k].getClientRects().length && !h1s[k].classList.contains("visually-hidden")) { target = h1s[k]; break; }
        }
        if (target.getAttribute("tabindex") === null) target.setAttribute("tabindex", "-1");
        try { target.focus({ preventScroll: true }); } catch (e) { /* noop */ }
      }
    }
  }
  SS.navigate = navigate;

  /* SalaamStreet AI (#/ai, 3.0) and the private AI Testing Lab (#/lab,
     in no menu) share one script, loaded only when one of them opens. Who may
     use them is decided by the server (backend/functions/ai-lab). */
  var aiLoading = null;
  var AI_REV = "2026-10-18"; // change whenever js/ai-lab.js changes
  function aiScript(view, params) {
    var run = function () { if (currentView === view && SS.aiPage) SS.aiPage(view, params); };
    if (SS.aiPage) return run();
    if (!aiLoading) {
      aiLoading = new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = "js/ai-lab.js?r=" + AI_REV; // a new revision is never served from an old cached copy
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    aiLoading.then(run, function () {
      aiLoading = null;
      $(view + "-root").innerHTML = '<p class="muted">Couldn\u2019t load ' + (view === "ai" ? "SalaamStreet AI" : "the AI Testing Lab") + ". Check your connection and reload.</p>";
    });
  }
  SS.views.lab = function (params) { aiScript("lab", params); };
  SS.views.ai = function (params) { aiScript("ai", params); };
  SS.leave = SS.leave || {};
  SS.leave.ai = SS.leave.lab = function () { if (SS.aiLeave) SS.aiLeave(); };

  /* The Admin Panel (#/admin, 3.0.1): in the More menu and the sidebar for
     admins only (js/standing.js), on the website and in the iPhone app (which
     has no address bar). js/admin.js
     loads only when it opens; the server (backend/functions/admin) decides
     who may use it. */
  var adminLoading = null;
  var ADMIN_REV = "2026-12-28"; // change whenever js/admin.js changes
  SS.views.admin = function (params) {
    var run = function () { if (currentView === "admin" && SS.adminPage) SS.adminPage(params); };
    if (SS.adminPage) return run();
    if (!adminLoading) {
      adminLoading = new Promise(function (resolve, reject) {
        var s = document.createElement("script");
        s.src = "js/admin.js?r=" + ADMIN_REV;
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    adminLoading.then(run, function () {
      adminLoading = null;
      $("admin-root").innerHTML = '<p class="muted">Couldn\u2019t load the Admin Panel. Check your connection and reload.</p>';
    });
  };
  SS.leave.admin = function () { if (SS.adminLeave) SS.adminLeave(); };

  /* ── Small global behaviours ────────────────────────────────── */
  function wireScrollState() {
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        document.body.classList.toggle("scrolled", window.scrollY > 4);
        ticking = false;
      });
    }, { passive: true });
  }
  function wireNetwork() {
    var banner = $("net-banner");
    function update() { banner.hidden = navigator.onLine !== false; }
    window.addEventListener("online", function () { update(); if (currentView) navigate(true); });
    window.addEventListener("offline", update);
    update();
  }
  function registerServiceWorker() {
    // Service workers need http(s); skip silently when opened from file://.
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () { /* optional enhancement */ });
    });
  }

  /* ── Boot ───────────────────────────────────────────────────── */
  function boot() {
    var s = SS.store.settings();
    // A downloaded interface language must be ready before the first render.
    if (s.locale && !SS.i18n.LANGS.some(function (l) { return l.code === s.locale && !l.draft; })) {
      SS.i18n.load(s.locale).then(function () { start(s); });
      return;
    }
    start(s);
  }
  function start(s) {
    SS.viewsReady();
    SS.i18n.initLocale(s.locale);
    SS.applyTheme();
    SS.updateLocaleToggle();
    // Clean up data left by the retired paid-membership feature.
    SS.store.remove("premium");
    if (window.matchMedia) {
      try {
        var mq = window.matchMedia("(prefers-color-scheme: dark)");
        if (mq.addEventListener) mq.addEventListener("change", SS.applyTheme);
        else if (mq.addListener) mq.addListener(SS.applyTheme);
      } catch (e) { /* older browsers */ }
    }

    $("locale-toggle").onclick = openLangSheet;
    $("theme-toggle").onclick = cycleTheme;

    wireAudioBar();
    wireDialogs();
    wireScrollState();
    wireNetwork();
    registerServiceWorker();
    if (SS.reminders) SS.reminders.init();
    if (SS.dailyBoot) SS.dailyBoot();
    if (SS.aboutBoot) SS.aboutBoot();
    if (SS.accountBoot) SS.accountBoot();
    if (SS.modesBoot) SS.modesBoot();
    if (SS.msaBoot) SS.msaBoot();
    if (SS.standingBoot) SS.standingBoot();
    if (SS.heardBoot) SS.heardBoot();
    window.addEventListener("hashchange", function () { navigate(); });
    if (!location.hash) {
      try { history.replaceState(null, "", "#/home"); } catch (e) { location.hash = "#/home"; }
    }
    navigate();
    hideBoot();
  }
  /** Fade out the boot screen once the first view has rendered. */
  function hideBoot() {
    var b = $("boot");
    if (!b) return;
    requestAnimationFrame(function () {
      b.className = "done";
      setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 400);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
