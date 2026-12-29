/* End-to-end tests in headless Chromium (Playwright). The site is served
   from this folder; every external API is mocked, and accounts run the REAL
   supabase-js client against an in-memory Supabase (tests/helpers).
   Run: node --test tests/e2e.test.js   (screenshots: SS_SHOTS=dir) */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { createMock, familyDb, URL_BASE } = require("./helpers/mock-supabase");
const { routeQuranApis, testPdf } = require("./helpers/offline-fixtures");

const ROOT = path.resolve(__dirname, "..");
const VERSION = require("../package.json").version;
const SHOTS = process.env.SS_SHOTS || "";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".pdf": "application/pdf", ".wasm": "application/wasm", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml" };
let server, base, browser;
const site = { pdf: null, down: false };

/* ── Static server ── */
function serve() {
  return new Promise((resolve) => {
    server = http.createServer((req, res) => {
      if (site.down) return req.socket.destroy(); // "offline": the site can't be reached at all
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      // A small test PDF stands in for the real Qur'an PDF during one test only.
      if (p === "/files/quran-english-sher-ali.pdf" && site.pdf) {
        res.writeHead(200, { "content-type": "application/pdf", "content-length": site.pdf.length, "cache-control": "no-store" });
        return res.end(req.method === "HEAD" ? undefined : site.pdf);
      }
      if (p.endsWith("/")) p += "index.html";
      const file = path.join(ROOT, p);
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end("nf"); }
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(file).pipe(res);
    }).listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + server.address().port + "/"; resolve(); });
  });
}

/* ── External API mocks (Qur'an text, tafsir, prayer times) ── */
function surahJson(n, count) {
  const ed = (fmt) => ({ ayahs: Array.from({ length: count }, (_, i) => ({ number: i + 1, numberInSurah: i + 1, text: fmt(i + 1) })) });
  return { code: 200, data: [ed((i) => "آية " + i), ed((i) => `Translation of ${n}:${i}`), ed((i) => `Transliteration ${n}:${i}`)] };
}
const AYAHS = { 1: 7, 2: 286, 18: 110, 21: 112, 37: 182, 112: 4 };
async function mockApis(context, opts = {}) {
  const tafsir = opts.tafsir || {};
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|test\.supabase\.co)/, async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "api.alquran.cloud") {
      const m = u.pathname.match(/\/v1\/surah\/(\d+)\//);
      if (m) return route.fulfill({ json: surahJson(+m[1], AYAHS[+m[1]] || 5) });
      if (/\/v1\/ayah\//.test(u.pathname)) return route.fulfill({ json: { data: [{ text: "آية", surah: { number: 1, englishName: "Al-Fatiha" }, numberInSurah: 1 }, { text: "In the name of Allah" }] } });
      return route.fulfill({ status: 404, json: {} });
    }
    const tm = u.pathname.match(/en-tafisr-ibn-kathir\/(\d+)\/(\d+)\.json$/);
    if (tm) {
      const key = tm[1] + ":" + tm[2], mirror = u.hostname.indexOf("jsdelivr") > -1 ? "cdn" : "raw";
      (opts.tafsirLog || []).push(mirror + " " + u.pathname);
      const spec = tafsir[key] || {};
      if (spec.delay) await new Promise((r) => setTimeout(r, spec.delay));
      if (spec.fail === "all" || spec.fail === mirror) return route.fulfill({ status: 404, body: "nf" });
      return route.fulfill({ json: { text: spec.text || `Commentary for ${key}`, surah: +tm[1], ayah: +tm[2] } });
    }
    const hm = u.pathname.match(/hadith-api@1\/editions\/(eng|ara)-(\w+)(?:\/(\d+))?\.min\.json$/);
    if (hm) return route.fulfill({ json: hadithJson(hm[1], hm[2], hm[3] && +hm[3]) });
    if (u.hostname === "api.aladhan.com" && /\/timings\//.test(u.pathname)) {
      return route.fulfill({ json: { data: { timings: { Fajr: "05:00", Sunrise: "06:30", Dhuhr: "12:30", Asr: "15:45", Maghrib: "18:30", Isha: "19:45", Imsak: "04:50" },
        date: { hijri: { day: "12", month: { number: 4, en: "Rabi al-Thani", ar: "ربيع الآخر" }, year: "1448" } } } } });
    }
    return route.abort();
  });
}

/* hadith-api: a small forty for the bounded collections, and one graded hadith per number for the large ones. */
function hadithJson(lang, coll, num) {
  const one = (n) => ({ hadithnumber: n, text: (lang === "ara" ? "حديث " : "Hadith text ") + coll + " " + n,
    grades: coll === "abudawud" ? [{ name: "Al-Albani", grade: "Sahih" }, { name: "Zubair Ali Zai", grade: "Daif" }] : [],
    reference: { book: 1, hadith: n } });
  if (num) return { hadiths: [one(num)] };
  return { metadata: { name: coll }, hadiths: [1, 2, 3].map(one) };
}

const CHICAGO = { lat: 41.88, lng: -87.63, label: "Chicago", consent: "manual" };
async function device(opts = {}) {
  const context = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: "block" }, opts.context || {}));
  await mockApis(context, opts);
  let mockId = null;
  if (opts.mock) {
    mockId = await opts.mock.attach(context);
    await context.route("**/js/config.js", (route) => route.fulfill({ contentType: "text/javascript",
      body: `window.SS=window.SS||{};SS.CONFIG={supabaseUrl:"${URL_BASE}",supabaseAnonKey:"anon-test-key",signInMethods:["apple","google","phone","email"]};` }));
  }
  const settings = Object.assign({ location: CHICAGO }, opts.settings || {});
  if (opts.noSettings !== true) {
    await context.addInitScript(({ s, v }) => {
      if (!sessionStorage.getItem("seeded")) {
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem("salaamstreet:settings", JSON.stringify(s));
        localStorage.setItem("salaamstreet:onboarded", "true");
        localStorage.setItem("salaamstreet:seenVersion", JSON.stringify(v)); // no "new version" toast
      }
    }, { s: settings, v: VERSION });
  }
  // 3.0.6: "How did you hear about SalaamStreet?" counts as answered unless a test is about it (heard: false).
  if (opts.heard !== false) {
    await context.addInitScript(() => {
      if (!sessionStorage.getItem("seeded-heard")) {
        sessionStorage.setItem("seeded-heard", "1");
        localStorage.setItem("salaamstreet:heard", JSON.stringify({ at: 1, source: "skip", via: "device", sent: true, signup: true }));
      }
    });
  }
  // 3.0.2: the Community Rules are ticked before any sign-in. Tests that aren't about that start agreed
  // (the box is ticked already); the "community rules" test drives the box itself.
  if (opts.rulesAgreed !== false) {
    await context.addInitScript(() => { try { sessionStorage.setItem("ss-rules-agreed", "2026-10-28"); } catch (e) { /* noop */ } });
  }
  // 3.1.2: Modes are hidden from everyone; tests that drive Modes turn them back on for their page.
  if (opts.showModes) await context.addInitScript(() => { window.SS_SHOW_MODES = true; });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  return { context, page, mockId };
}
async function open(page, hash) {
  await page.goto(base + "index.html" + hash);
  await page.waitForFunction(() => !document.getElementById("boot"), null, { timeout: 8000 });
}
async function shot(page, name) { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png") }); }

test.before(async () => { await serve(); browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] }); });
test.after(async () => { await browser.close(); server.close(); });

/* ═══════════ Loading screen theme ═══════════ */
test("startup uses the saved theme from the very first frame", async () => {
  const cases = [
    { saved: "dark", scheme: "light", want: "dark", bg: "rgb(10, 16, 13)" },
    { saved: "light", scheme: "dark", want: "light", bg: "rgb(246, 250, 247)" },
    { saved: "system", scheme: "dark", want: "dark", bg: "rgb(10, 16, 13)" },
    { saved: null, scheme: "dark", want: "dark", bg: "rgb(10, 16, 13)" }, // first-time visitor, dark OS
    { saved: null, scheme: "light", want: "light", bg: "rgb(246, 250, 247)" }, // first-time visitor, light OS
  ];
  for (const c of cases) {
    const context = await browser.newContext({ colorScheme: c.scheme });
    await mockApis(context);
    // Hold the stylesheet back: whatever shows now is what people would see while it loads.
    let release;
    const held = new Promise((r) => (release = r));
    await context.route("**/css/styles.css", async (route) => { await held; await route.continue(); });
    if (c.saved) await context.addInitScript((t) => localStorage.setItem("salaamstreet:settings", JSON.stringify({ theme: t })), c.saved);
    const page = await context.newPage();
    await page.goto(base + "index.html#/home", { waitUntil: "commit" });
    await page.waitForSelector("#boot", { state: "attached" });
    const early = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute("data-theme"),
      htmlBg: getComputedStyle(document.documentElement).backgroundColor,
      bootBg: getComputedStyle(document.getElementById("boot")).backgroundColor,
      themeColor: [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.content + "|" + (m.getAttribute("media") || "")),
      // The launch image iOS would use now: the one whose media matches this screen's appearance.
      splash: [...document.querySelectorAll('link[rel="apple-touch-startup-image"]')]
        .find((l) => matchMedia("(prefers-color-scheme: " + l.dataset.scheme + ")").matches).getAttribute("href"),
      splashes: [...document.querySelectorAll('link[rel="apple-touch-startup-image"]')].map((l) => l.dataset.scheme + ":" + l.getAttribute("href")),
      manifest: document.querySelector('link[rel="manifest"]').getAttribute("href"),
    }));
    const label = JSON.stringify(c);
    assert.equal(early.theme, c.want, label);
    assert.equal(early.htmlBg, c.bg, label);
    assert.equal(early.bootBg, c.bg, label);
    assert.ok(early.themeColor.every((m) => m === (c.want === "dark" ? "#0a100d|" : "#f6faf7|")), label + " " + early.themeColor);
    assert.equal(/-dark\.png$/.test(early.splash), c.want === "dark", label + " " + early.splash);
    // With the system theme, iOS gets a light and a dark image to choose from; a chosen theme uses it for both.
    for (const l of early.splashes) {
      const scheme = l.split(":")[0], dark = /-dark\.png$/.test(l);
      assert.equal(dark, (c.saved === "light" || c.saved === "dark") ? c.want === "dark" : scheme === "dark", label + " " + l);
    }
    // Installed apps take their launch-screen colour from the manifest.
    assert.equal(early.manifest, c.want === "dark" ? "manifest-dark.webmanifest" : "manifest.webmanifest", label);
    release();
    await page.waitForFunction(() => !document.getElementById("boot"));
    const after = await page.evaluate(() => [document.documentElement.getAttribute("data-theme"), getComputedStyle(document.body).backgroundColor]);
    assert.equal(after[0], c.want, label + " after boot");
    assert.equal(after[1], c.bg, label + " body after boot");
    await context.close();
  }
});

test("changing theme in the app updates page, browser chrome colour and launch images together", async () => {
  const { page, context } = await device({ settings: { theme: "light" } });
  await open(page, "#/home");
  await page.click("#theme-toggle"); // light → dark
  const s = await page.evaluate(() => [document.documentElement.getAttribute("data-theme"),
    document.querySelector('meta[name="theme-color"]').content, document.querySelector('link[rel="apple-touch-startup-image"][data-scheme="light"]').getAttribute("href"),
    document.querySelector('link[rel="manifest"]').getAttribute("href")]);
  assert.deepEqual(s.slice(0, 2), ["dark", "#0a100d"]);
  assert.match(s[2], /-dark\.png$/);
  assert.equal(s[3], "manifest-dark.webmanifest");
  await page.click("#theme-toggle"); // dark → system (light here)
  assert.equal(await page.getAttribute('link[rel="manifest"]', "href"), "manifest.webmanifest");
  assert.deepEqual(page.errors, []);
  await context.close();
});

/* ═══════════ Tafsir ═══════════ */
test("tafsir loads for the selected ayah, never shows a stale one, and handles errors", async () => {
  const log = [];
  const tafsir = {
    "112:1": { delay: 1500, text: "SLOW commentary for 112:1" },
    "112:2": { text: "Commentary for 112:2" },
    "112:3": { fail: "cdn", text: "From the fallback mirror 112:3" },
    "112:4": { fail: "all" },
  };
  const { page, context } = await device({ tafsir, tafsirLog: log });
  await open(page, "#/surah/112");
  await page.waitForSelector("#ayah-1 [data-tafsir]");
  await page.click("#ayah-1 [data-tafsir]");
  await page.waitForSelector("#tafsir-dialog[open]");
  assert.equal(await page.textContent("#tafsir-ref"), "112:1");
  // Move on before the slow response arrives.
  await page.click("#tafsir-next");
  await page.waitForFunction(() => /Commentary for 112:2/.test(document.getElementById("tafsir-body").textContent));
  await page.waitForTimeout(1800); // the slow 112:1 response lands now…
  assert.match(await page.textContent("#tafsir-body"), /Commentary for 112:2/); // …and is ignored
  assert.equal(await page.textContent("#tafsir-ref"), "112:2");
  assert.ok(log.some((l) => /\/112\/1\.json$/.test(l)), "uses /surah/ayah.json: " + log);
  assert.ok(!log.some((l) => /_/.test(l.split("/").pop())), "no surah_ayah URLs");
  // Primary CDN down → fallback mirror.
  await page.click("#tafsir-next");
  await page.waitForFunction(() => /fallback mirror 112:3/.test(document.getElementById("tafsir-body").textContent));
  // Both down → clear error with retry; no previous text left behind.
  await page.click("#tafsir-next");
  await page.waitForSelector("#tafsir-body .state.error");
  assert.doesNotMatch(await page.textContent("#tafsir-body"), /112:3/);
  assert.equal(await page.isDisabled("#tafsir-next"), true); // last ayah
  tafsir["112:4"] = { text: "Recovered 112:4" };
  await page.click("#tafsir-body [data-retry]");
  await page.waitForFunction(() => /Recovered 112:4/.test(document.getElementById("tafsir-body").textContent));
  await shot(page, "tafsir-mobile");
  // Closing clears it; opening another ayah shows that ayah, not the last one.
  await page.click("#tafsir-dialog [data-close]");
  await page.click("#ayah-2 [data-tafsir]");
  assert.equal(await page.textContent("#tafsir-ref"), "112:2");
  await page.waitForFunction(() => /Commentary for 112:2/.test(document.getElementById("tafsir-body").textContent));
  // Another surah.
  await page.click("#tafsir-dialog [data-close]");
  await open(page, "#/surah/18");
  await page.waitForSelector("#ayah-10 [data-tafsir]");
  await page.click("#ayah-10 [data-tafsir]");
  await page.waitForFunction(() => /Commentary for 18:10/.test(document.getElementById("tafsir-body").textContent));
  assert.deepEqual(page.errors, []);
  await context.close();
});

/* ═══════════ Qibla ═══════════ */
async function orient(page, o) {
  await page.evaluate((o) => {
    for (let i = 0; i < 25; i++) {
      const e = new Event(o.type || "deviceorientationabsolute");
      Object.assign(e, { alpha: o.alpha, beta: o.beta || 0, gamma: o.gamma || 0, absolute: true });
      window.dispatchEvent(e);
    }
  }, o);
  await page.waitForTimeout(120);
}
test("qibla compass: true bearing, declination-corrected heading, turn guidance", async () => {
  const { page, context } = await device();
  await open(page, "#/qibla");
  await page.waitForFunction(() => document.getElementById("qb-deg").textContent !== "—");
  const deg = parseFloat(await page.textContent("#qb-deg"));
  assert.ok(Math.abs(deg - 48.6) < 0.4, "Chicago bearing " + deg);
  assert.match(await page.textContent("#qb-decl"), /west/);
  const decl = await page.evaluate(() => SS.compass.declination());
  // Phone flat, magnetic heading chosen so the TRUE heading equals the bearing.
  const magHeading = deg - decl, alpha = (360 - magHeading + 360) % 360;
  await orient(page, { alpha });
  assert.equal(await page.isVisible("#qb-aligned"), true);
  assert.match(await page.textContent("#qb-hub-l"), /Locked on/);
  // Small wobble while locked on stays locked (no flicker)…
  await orient(page, { alpha: (alpha + 6) % 360 });
  assert.equal(await page.isVisible("#qb-aligned"), true);
  // …but turning further away unlocks it.
  await orient(page, { alpha: (alpha + 12) % 360 });
  assert.equal(await page.isVisible("#qb-aligned"), false);
  assert.match(await page.textContent("#qb-turn"), /Turn right 12°/);
  assert.notEqual(await page.getAttribute("#qb-arc", "d"), ""); // gold arc shows the way to turn
  await orient(page, { alpha });
  // Old behaviour ignored declination: pointing at magnetic 48.6 would be ~4° off.
  await orient(page, { alpha: (360 - deg + 360) % 360 });
  // Turn 90° away → told which way to turn.
  await orient(page, { alpha: (360 - (magHeading - 90) + 360) % 360 });
  assert.match(await page.textContent("#qb-turn"), /Turn right 90°/);
  assert.equal(await page.isVisible("#qb-aligned"), false);
  await shot(page, "qibla-compass-mobile");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("qibla never shows a made-up direction without a location", async () => {
  const { page, context } = await device({ settings: { location: null } });
  await open(page, "#/qibla");
  await page.waitForSelector("#qb-locwarn:not([hidden])");
  assert.equal(await page.textContent("#qb-deg"), "—");
  assert.equal(await page.isHidden("#qb-needle"), true);
  assert.equal(await page.isDisabled("#qb-mode-camera"), true);
  await context.close();
});

test("qibla camera mode: live camera, real direction overlay, clear exit", async () => {
  const { page, context } = await device();
  await context.grantPermissions(["camera"], { origin: base.slice(0, -1) });
  await open(page, "#/qibla");
  await page.waitForFunction(() => document.getElementById("qb-deg").textContent !== "—");
  await page.click("#qb-mode-camera");
  await page.waitForSelector("#qb-cam:not([hidden])");
  assert.equal(new URL(page.url()).hash, "#/qibla/camera");
  await page.waitForFunction(() => { const v = document.getElementById("qb-video"); return v.srcObject && v.srcObject.getVideoTracks()[0].readyState === "live"; });
  const deg = parseFloat(await page.textContent("#qb-deg")), decl = await page.evaluate(() => SS.compass.declination());
  // Phone upright (beta 90): camera faces 40° right of the Qibla.
  const camMag = deg + 40 - decl;
  await orient(page, { alpha: (360 - camMag + 360) % 360, beta: 90 });
  assert.match(await page.textContent("#qb-cam-msg"), /Turn left 40°/);
  assert.equal(await page.isVisible("#qb-cam-arrow.left"), true); // big edge arrow on the left
  assert.equal(await page.isVisible("#qb-tape-l"), true); // heading strip: the Qibla is off to the left
  assert.equal(await page.isVisible("#qb-cam-done"), false);
  assert.equal(await page.isVisible("#qb-cam-marker"), false); // outside the camera's view
  await orient(page, { alpha: (360 - (deg + 6 - decl) + 360) % 360, beta: 90 });
  assert.equal(await page.isVisible("#qb-cam-marker"), true); // Kaaba marker on screen, slightly left
  await orient(page, { alpha: (360 - (deg - decl) + 360) % 360, beta: 90 });
  assert.match(await page.textContent("#qb-cam-msg"), /facing the Qibla/);
  assert.equal(await page.isVisible("#qb-cam-arrow"), false);
  assert.equal(await page.isVisible("#qb-cam-done"), true);
  assert.match(await page.textContent("#qb-cam-sub"), /to Makkah/);
  await shot(page, "qibla-camera-mobile");
  // Exit button → back to compass, camera released.
  await page.click("#qb-cam-exit");
  await page.waitForSelector("#qb-cam", { state: "hidden" });
  assert.equal(new URL(page.url()).hash, "#/qibla");
  assert.equal(await page.evaluate(() => document.getElementById("qb-video").srcObject), null);
  // Escape and the browser Back button also leave camera mode.
  await page.click("#qb-mode-camera");
  await page.waitForSelector("#qb-cam:not([hidden])");
  await page.keyboard.press("Escape");
  await page.waitForSelector("#qb-cam", { state: "hidden" });
  await page.click("#qb-mode-camera");
  await page.waitForSelector("#qb-cam:not([hidden])");
  await page.goBack();
  await page.waitForSelector("#qb-cam", { state: "hidden" });
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("qibla camera mode (2.11.8): an iPhone held upright stays steady — no 180° spin when its angles flip", async () => {
  const { page, context } = await device();
  await context.grantPermissions(["camera"], { origin: base.slice(0, -1) });
  await open(page, "#/qibla");
  await page.waitForFunction(() => document.getElementById("qb-deg").textContent !== "—");
  await page.click("#qb-mode-camera");
  await page.waitForSelector("#qb-cam:not([hidden])");
  const deg = parseFloat(await page.textContent("#qb-deg")), decl = await page.evaluate(() => SS.compass.declination());
  // iOS: alpha is relative to wherever the page started; webkitCompassHeading is the real (magnetic) heading.
  const ios = (o, n) => page.evaluate(({ o, n }) => {
    for (let i = 0; i < n; i++) {
      const e = new Event("deviceorientationabsolute");
      Object.assign(e, { alpha: o.alpha, beta: o.beta, gamma: o.gamma, absolute: false, webkitCompassHeading: o.wch, webkitCompassAccuracy: 5 });
      window.dispatchEvent(e);
    }
  }, { o, n });
  const wch = (deg - decl + 360) % 360; // the camera faces the Qibla
  await ios({ alpha: 100, beta: 85, gamma: 0, wch }, 25);
  await page.waitForTimeout(150);
  assert.match(await page.textContent("#qb-cam-msg"), /facing the Qibla/);
  // Tilting just past upright: the same pose, but alpha and gamma jump by 180°.
  for (let i = 0; i < 6; i++) {
    await ios({ alpha: 280, beta: 95, gamma: 180, wch }, 10);
    await ios({ alpha: 100, beta: 85, gamma: 0, wch }, 10);
  }
  await ios({ alpha: 280, beta: 95, gamma: 180, wch }, 10);
  await page.waitForTimeout(150);
  assert.match(await page.textContent("#qb-cam-msg"), /facing the Qibla/, "still facing it — the view didn't swing round");
  // A noisy compass reading now and then doesn't move it either.
  await ios({ alpha: 100, beta: 85, gamma: 0, wch: (wch + 90) % 360 }, 5);
  await ios({ alpha: 100, beta: 85, gamma: 0, wch }, 5);
  await page.waitForTimeout(150);
  assert.match(await page.textContent("#qb-cam-msg"), /facing the Qibla/);
  // But really turning away is followed.
  await ios({ alpha: 140, beta: 85, gamma: 0, wch: (wch - 40 + 360) % 360 }, 25);
  await page.waitForTimeout(150);
  assert.match(await page.textContent("#qb-cam-msg"), /Turn right 40°/);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("qibla camera mode (2.11.8): opened from a link or a reload, the overlay gets the Qibla once the location arrives", async () => {
  const { page, context } = await device();
  await context.grantPermissions(["camera"], { origin: base.slice(0, -1) });
  await open(page, "#/qibla/camera");
  await page.waitForSelector("#qb-cam:not([hidden])");
  await page.waitForFunction(() => /^\d+° /.test(document.getElementById("qb-cam-deg").textContent));
  await page.waitForSelector("#qb-tape-strip .qb-tape-k");
  const deg = parseFloat(await page.textContent("#qb-deg")), decl = await page.evaluate(() => SS.compass.declination());
  await orient(page, { alpha: (360 - (deg + 40 - decl) + 360) % 360, beta: 90 });
  assert.match(await page.textContent("#qb-cam-msg"), /Turn left 40°/);
  // Small sensor wobble doesn't rewrite the instruction every reading.
  await orient(page, { alpha: (360 - (deg + 41 - decl) + 360) % 360, beta: 90 });
  assert.match(await page.textContent("#qb-cam-msg"), /Turn left 40°/);
  // Lying flat: asked to raise the phone; a little lift doesn't flicker back and forth.
  await orient(page, { alpha: 0, beta: 5 });
  assert.match(await page.textContent("#qb-cam-msg"), /[Rr]aise/);
  await orient(page, { alpha: 0, beta: 33 });
  assert.match(await page.textContent("#qb-cam-msg"), /[Rr]aise/, "still asking: inside the margin");
  await orient(page, { alpha: (360 - (deg - decl) + 360) % 360, beta: 90 });
  assert.match(await page.textContent("#qb-cam-msg"), /facing the Qibla/);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("qibla camera mode: the camera comes back after switching apps, and never stays on in the background", async () => {
  const { page, context } = await device();
  await context.grantPermissions(["camera"], { origin: base.slice(0, -1) });
  await open(page, "#/qibla");
  await page.waitForFunction(() => document.getElementById("qb-deg").textContent !== "—");
  const live = () => page.waitForFunction(() => { const v = document.getElementById("qb-video"); return v.srcObject && v.srcObject.getVideoTracks()[0].readyState === "live"; });
  const setHidden = (h) => page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, h);
  await page.click("#qb-mode-camera");
  await live();
  await setHidden(true); // switched to another app: camera off
  assert.equal(await page.evaluate(() => document.getElementById("qb-video").srcObject), null);
  await setHidden(false); // back: camera on again without a tap — not a black screen
  await live();
  assert.equal(await page.isVisible("#qb-cam-start"), false);
  // Leave and come back into camera mode: live again.
  await page.click("#qb-cam-exit");
  await page.waitForSelector("#qb-cam", { state: "hidden" });
  await page.click("#qb-mode-camera");
  await live();
  await page.click("#qb-cam-exit");
  await page.waitForSelector("#qb-cam", { state: "hidden" });
  // Slow camera + leaving the page before it starts: no surprise camera, no jump back.
  await page.evaluate(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__streams = [];
    navigator.mediaDevices.getUserMedia = (c) => new Promise((r) => setTimeout(r, 600)).then(() => real(c)).then((s) => { window.__streams.push(s); return s; });
  });
  await page.click("#qb-mode-camera");
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.waitForTimeout(1200);
  assert.equal(new URL(page.url()).hash, "#/home");
  assert.ok(await page.evaluate(() => window.__streams.length && window.__streams.every((s) => s.getTracks().every((t) => t.readyState === "ended"))), "camera stopped");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("qibla camera mode: denied or unsupported camera is explained, compass keeps working", async () => {
  const { page, context } = await device();
  await context.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
  });
  await open(page, "#/qibla");
  await page.waitForFunction(() => document.getElementById("qb-deg").textContent !== "—");
  await page.click("#qb-mode-camera");
  await page.waitForFunction(() => /Camera access was denied/.test((document.getElementById("toast") || {}).textContent || ""));
  assert.equal(await page.isHidden("#qb-cam"), true);
  await page.evaluate(() => { delete navigator.mediaDevices; Object.defineProperty(navigator, "mediaDevices", { value: undefined }); });
  await page.click("#qb-mode-camera");
  await page.waitForFunction(() => /isn't supported/.test(document.getElementById("toast").textContent));
  await context.close();
});

/* ═══════════ Guest mode ═══════════ */
test("guest mode: everything works, no account prompts, no account network traffic", async () => {
  const mock = createMock();
  const { page, context } = await device({ mock });
  const supabaseHits = [];
  // The MSA's public announcements (2.11) are read without an account; nothing else may reach Supabase.
  // Public reads that need no account are fine: the MSA feed and (3.0.2) the Home banner.
  page.on("request", (r) => { if (/supabase/.test(r.url()) && !/\/rest\/v1\/rpc\/(msa_(feed|image)|app_notice_get)$/.test(r.url())) supabaseHits.push(r.url()); });
  for (const v of ["#/home", "#/prayer", "#/qibla", "#/quran", "#/surah/1", "#/duas", "#/dhikr", "#/adhkar", "#/names", "#/learn", "#/calendar", "#/settings", "#/about"]) {
    await open(page, v);
    assert.equal(await page.evaluate(() => !!document.querySelector("dialog[open]")), false, "no dialog on " + v);
  }
  assert.deepEqual(supabaseHits, [], "guests never download the auth client");
  // The one, quiet entry point in the top bar.
  assert.equal(await page.getAttribute("#account-btn", "aria-label"), "Account — sign in (optional)");
  await page.click("#account-btn");
  await page.waitForSelector("#ac-signin");
  assert.match(await page.textContent("#ac-root"), /using SalaamStreet as a guest/);
  await shot(page, "account-guest-mobile");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("site without account configuration: guest only, explained honestly", async () => {
  const { page, context } = await device();
  await context.route("**/js/config.js", (route) => route.fulfill({ contentType: "text/javascript",
    body: 'window.SS=window.SS||{};SS.CONFIG={supabaseUrl:"",supabaseAnonKey:"",signInMethods:["email"]};' }));
  await open(page, "#/account");
  assert.match(await page.textContent("#ac-root"), /Sign-in isn't available on this copy/);
  assert.equal(await page.$("#ac-signin"), null);
  await context.close();
});

/* ═══════════ Accounts ═══════════ */
async function emailSignIn(page, email, code) {
  await open(page, "#/account");
  await page.click("#ac-signin");
  await page.waitForSelector("#acct-dialog[open] .acct-methods");
  // 3.0.2: the Community Rules box (ticked already on a fresh device; a later sign-in on the same tab ticks it again).
  if (!(await page.isChecked("#acct-rules"))) await page.check("#acct-rules");
  await page.click('[data-method="email"]');
  await page.click("#acct-use-link"); // the emailed-link/code route
  await page.fill("#acct-input", email);
  await page.click("#acct-submit");
  await page.waitForSelector("#acct-input.acct-code");
  await page.fill("#acct-input", code || "123456");
  await page.click("#acct-submit");
}
async function syncNow(page) {
  await page.evaluate(() => SS.account.syncNow());
}

test("accounts: email sign-in migrates guest data, syncs across devices, persists, signs out", async () => {
  const mock = createMock();
  // ── Phone (device A): a guest with a bookmark, a streak and a dark theme.
  const A = await device({ mock, settings: { location: CHICAGO, theme: "dark" } });
  await open(A.page, "#/surah/112");
  await A.page.click('#ayah-2 [data-bm]');
  await A.page.evaluate(() => SS.store.set("dhikr:streak", { current: 3, longest: 7, lastDate: SS.localDate() }));
  // Wrong code first: clear error, still on the code step.
  await emailSignIn(A.page, "amina@example.com", "000000");
  await A.page.waitForFunction(() => /wrong or has expired/.test(document.getElementById("acct-msg").textContent));
  await A.page.fill("#acct-input", "123456");
  await A.page.click("#acct-submit");
  await A.page.waitForSelector("#acct-dialog", { state: "hidden" });
  await A.page.waitForFunction(() => /now in your account/.test((document.getElementById("toast") || {}).textContent || ""));
  assert.equal((await A.page.textContent("#account-avatar")).trim(), "AM");
  const rows = mock.rowsFor("amina@example.com");
  assert.ok(rows.some((r) => r.col === "bm" && r.key === "112:2"), "guest bookmark migrated");
  assert.ok(rows.some((r) => r.col === "pref" && r.key === "theme" && r.value === "dark"), "settings migrated");
  assert.ok(!rows.some((r) => r.key === "location"), "location stays on the device");
  await A.page.waitForSelector(".sync-pill.ok");
  await shot(A.page, "account-member-mobile");

  // ── Laptop (device B): light theme, signs in → gets everything.
  const B = await device({ mock, settings: { theme: "light" }, context: { viewport: { width: 1440, height: 900 } } });
  await emailSignIn(B.page, "amina@example.com");
  await B.page.waitForSelector("#acct-dialog", { state: "hidden" });
  await B.page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "dark");
  await B.page.waitForSelector("#ac-bm-card .acct-bm");
  assert.match(await B.page.textContent("#ac-bm-card"), /112:2/);
  assert.match(await B.page.textContent("#ac-root"), /Best: 7/);
  // Continue reading on the laptop where the phone left off.
  await A.page.evaluate(() => SS.store.set("quran:lastRead", { surah: 18, ayah: 10, at: Date.now() }));
  await syncNow(A.page);
  await syncNow(B.page);
  await open(B.page, "#/account");
  assert.match(await B.page.textContent(".acct-continue"), /18:10/);
  await shot(B.page, "account-member-desktop");
  // Organise + remove a bookmark on the laptop → gone on the phone.
  await B.page.click('[data-bm-edit="112:2"]');
  await B.page.fill("#ac-bm-note", "Surah Al-Ikhlas — memorise");
  await B.page.click('[data-edit-form] [type="submit"]');
  await syncNow(B.page); await syncNow(A.page);
  assert.equal(await A.page.evaluate(() => SS.store.get("quran:bookmarks")["112:2"].note), "Surah Al-Ikhlas — memorise");
  await B.page.fill("#ac-bm-q", "ikhlas");
  assert.equal(await B.page.locator("#ac-bm-list .acct-bm").count(), 1);
  await B.page.fill("#ac-bm-q", "nothing-matches");
  assert.equal(await B.page.locator("#ac-bm-list .acct-bm").count(), 0);
  await B.page.fill("#ac-bm-q", "");
  await B.page.click('[data-bm-del="112:2"]');
  await syncNow(B.page); await syncNow(A.page);
  assert.equal(await A.page.evaluate(() => (SS.store.get("quran:bookmarks") || {})["112:2"]), undefined);
  // Theme change on the phone reaches the laptop instantly, without a flash.
  await A.page.click("#theme-toggle"); // dark → system(light in tests)
  await A.page.click("#theme-toggle"); // → light
  await syncNow(A.page); await syncNow(B.page);
  await B.page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "light");

  // ── Persistent session: reload the laptop, still signed in.
  await B.page.reload();
  await B.page.waitForFunction(() => document.getElementById("account-btn").classList.contains("signed-in"));
  // …and the next startup already uses the synced theme from the first frame.
  assert.equal(await B.page.evaluate(() => JSON.parse(localStorage.getItem("salaamstreet:settings")).theme), "light");

  // ── Offline on the phone: change queues, then syncs when back online.
  A.context.setOffline(true);
  mock.state.offlineContexts.add(A.mockId);
  await A.page.evaluate(() => SS.store.set("quran:bookmarks", Object.assign({}, SS.store.get("quran:bookmarks") || {}, { "1:1": { at: Date.now() } })));
  await A.page.evaluate(() => SS.account.syncNow().catch(() => {}));
  await open(A.page, "#/account").catch(() => {});
  await A.page.waitForFunction(() => /Offline/.test(document.querySelector("[data-sync-status]").textContent));
  mock.state.offlineContexts.delete(A.mockId);
  A.context.setOffline(false);
  await A.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await A.page.waitForFunction(() => SS.account.engine.pendingCount() === 0, null, { timeout: 8000 });
  assert.ok(mock.rowsFor("amina@example.com").some((r) => r.key === "1:1" && !r.deleted));

  // ── Sign out, removing data from the laptop.
  await open(B.page, "#/account");
  await B.page.click("#ac-signout");
  await B.page.click("#acct-so-wipe");
  await B.page.waitForFunction(() => !document.getElementById("account-btn").classList.contains("signed-in"));
  assert.equal(await B.page.evaluate(() => SS.store.get("quran:bookmarks")), null);
  assert.equal(await B.page.evaluate(() => localStorage.getItem("ss-auth")), null);
  await B.page.reload();
  await B.page.waitForFunction(() => !document.getElementById("boot"));
  assert.equal(await B.page.evaluate(() => SS.account.signedIn()), false);

  // ── Sign out on the phone but keep data; then a DIFFERENT account signs in → asked first.
  await open(A.page, "#/account");
  await A.page.click("#ac-signout");
  await A.page.click("#acct-so-keep");
  await A.page.waitForFunction(() => !SS.account.signedIn());
  assert.ok(await A.page.evaluate(() => !!SS.store.get("quran:bookmarks")["1:1"]));
  await emailSignIn(A.page, "yusuf@example.com");
  await A.page.waitForSelector("#acct-merge-no");
  await A.page.keyboard.press("Escape"); // can't be dismissed without answering
  assert.equal(await A.page.isVisible("#acct-merge-no"), true);
  await A.page.click("#acct-merge-no");
  await A.page.waitForFunction(() => !SS.store.get("quran:bookmarks"));
  assert.equal(mock.rowsFor("yusuf@example.com").filter((r) => r.col === "bm").length, 0, "nothing leaked into the other account");
  for (const d of [A, B]) assert.deepEqual(d.page.errors, []);
  await A.context.close(); await B.context.close();
});

test("accounts: email + password — create account, wrong password, sign in elsewhere, change password, reset", async () => {
  const mock = createMock();
  const A = await device({ mock });
  await open(A.page, "#/account");
  await A.page.click("#ac-signin");
  await A.page.click('[data-method="email"]');
  await A.page.waitForSelector("#acct-pass");
  // Create account (too-short password is caught first).
  await A.page.click('[data-mode="signup"]');
  await A.page.fill("#acct-email", "zaid@example.com");
  await A.page.fill("#acct-pass", "short");
  await A.page.click("#acct-submit");
  assert.match(await A.page.textContent("#acct-msg"), /at least 8 characters/);
  await A.page.fill("#acct-pass", "bismillah123");
  await A.page.click("#acct-submit");
  await A.page.waitForSelector("#acct-dialog", { state: "hidden" });
  await A.page.waitForFunction(() => SS.account.signedIn());
  await A.page.evaluate(() => SS.store.set("quran:bookmarks", { "36:58": { at: Date.now() } }));
  await A.page.evaluate(() => SS.account.syncNow());
  // Signing up again with the same email explains what to do.
  const B = await device({ mock, context: { viewport: { width: 1280, height: 800 } } });
  await open(B.page, "#/account");
  await B.page.click("#ac-signin");
  await B.page.click('[data-method="email"]');
  await B.page.click('[data-mode="signup"]');
  await B.page.fill("#acct-email", "zaid@example.com");
  await B.page.fill("#acct-pass", "anotherpass1");
  await B.page.click("#acct-submit");
  await B.page.waitForFunction(() => /already an account/.test(document.getElementById("acct-msg").textContent));
  // Wrong password, then right one → same account, bookmark synced.
  await B.page.click('[data-mode="signin"]');
  assert.equal(await B.page.inputValue("#acct-email"), "zaid@example.com"); // kept when switching tabs
  await B.page.fill("#acct-pass", "wrongpass");
  await B.page.click("#acct-submit");
  await B.page.waitForFunction(() => /email or password is wrong/.test(document.getElementById("acct-msg").textContent));
  await B.page.fill("#acct-pass", "bismillah123");
  await B.page.click("#acct-submit");
  await B.page.waitForSelector("#acct-dialog", { state: "hidden" });
  await B.page.waitForSelector("#ac-bm-card .acct-bm");
  assert.match(await B.page.textContent("#ac-bm-card"), /36:58/);
  assert.equal(mock.state.users.size, 1);
  await shot(B.page, "account-password-desktop");
  // Change password while signed in.
  await B.page.click("#ac-password");
  await B.page.fill("#acct-pass", "newpassword9");
  await B.page.click("#acct-submit");
  await B.page.waitForSelector("#acct-dialog", { state: "hidden" });
  assert.equal(mock.userByEmail("zaid@example.com").password, "newpassword9");
  // Forgot password from a signed-out device.
  const C = await device({ mock });
  await open(C.page, "#/account");
  await C.page.click("#ac-signin");
  await C.page.click('[data-method="email"]');
  await C.page.fill("#acct-email", "zaid@example.com");
  await C.page.click("#acct-forgot");
  assert.equal(await C.page.inputValue("#acct-email"), "zaid@example.com");
  await C.page.click("#acct-submit");
  await C.page.waitForFunction(() => /we've sent a link to reset/.test(document.getElementById("acct-body").textContent));
  assert.equal(mock.state.recoverySent, "zaid@example.com");
  await C.page.click("[data-back]");
  await C.page.waitForSelector("#acct-pass");
  for (const d of [A, B, C]) { assert.deepEqual(d.page.errors, []); await d.context.close(); }
});

test("accounts: phone sign-in, validation and linking another method to the same account", async () => {
  const mock = createMock();
  const { page, context } = await device({ mock });
  await open(page, "#/account");
  await page.click("#ac-signin");
  await page.click('[data-method="phone"]');
  await page.fill("#acct-input", "07700 900123"); // missing country code
  await page.click("#acct-submit");
  assert.match(await page.textContent("#acct-msg"), /country code/);
  await page.fill("#acct-input", "+44 7700 900123");
  await page.click("#acct-submit");
  await page.waitForSelector("#acct-input.acct-code");
  assert.match(await page.textContent("#acct-body"), /\+447700900123/);
  assert.equal(await page.isDisabled("#acct-resend"), true); // resend cooldown
  await page.fill("#acct-input", "123456");
  await page.click("#acct-submit");
  await page.waitForSelector("#acct-dialog", { state: "hidden" });
  await page.waitForSelector("#ac-methods");
  // Add an email to the same account (no second account is created).
  await page.click('#ac-methods [data-link="email"]');
  await page.fill("#acct-input", "same.person@example.com");
  await page.click("#acct-submit");
  await page.waitForSelector("#acct-input.acct-code"); // wait for the code step before typing the code
  await page.fill("#acct-input", "123456");
  await page.click("#acct-submit");
  await page.waitForFunction(() => /same\.person@example\.com/.test(document.getElementById("ac-methods").textContent));
  assert.equal(mock.state.users.size, 1);
  // Link Google (OAuth round trip) → still one account, now with three methods.
  await page.click('#ac-methods [data-link="google"]');
  await page.waitForURL(/#\/account/);
  await page.waitForFunction(() => /Remove/.test((document.getElementById("ac-methods") || {}).textContent || ""), null, { timeout: 10000 });
  assert.equal(mock.state.users.size, 1);
  assert.deepEqual([...mock.state.users.values()][0].identities.map((i) => i.provider).sort(), ["email", "google", "phone"]);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("accounts: Continue with Google and Apple (OAuth + PKCE) and account deletion", async () => {
  const mock = createMock();
  for (const provider of ["google", "apple"]) {
    const { page, context } = await device({ mock });
    await open(page, "#/quran");
    await page.click("#account-btn");
    await page.click("#ac-signin");
    await page.click(`[data-method="${provider}"]`);
    await page.waitForURL(/#\/account/);
    await page.waitForFunction(() => window.SS && SS.account && SS.account.signedIn(), null, { timeout: 10000 });
    assert.doesNotMatch(page.url(), /[?&]code=/, "auth code removed from the address bar");
    const authorize = mock.state.log.find((l) => l.path === "/auth/v1/authorize" && l.search.indexOf("provider=" + provider) > -1);
    assert.match(authorize.search, /code_challenge=/, "PKCE in use");
    assert.match(await page.textContent("#ac-name"), provider === "google" ? /Google Person/ : /Apple Person/);
    if (provider === "apple") {
      await page.click("#ac-delete");
      assert.equal(await page.isDisabled("#acct-del-go"), true);
      await page.check("#acct-del-ok");
      await page.click("#acct-del-go");
      await page.waitForFunction(() => !SS.account.signedIn());
      assert.equal(mock.userByEmail("apple-user@example.com"), null);
    }
    assert.deepEqual(page.errors, []);
    await context.close();
  }
});

test("accounts: a sign-in method that isn't enabled yet gives a clear message", async () => {
  const mock = createMock();
  const { page, context } = await device({ mock });
  mock.state.failNext = { path: "/auth/v1/otp", status: 400, body: { code: 400, error_code: "phone_provider_disabled", msg: "Unsupported phone provider" } };
  await open(page, "#/account");
  await page.click("#ac-signin");
  await page.click('[data-method="phone"]');
  await page.fill("#acct-input", "+15551234567");
  await page.click("#acct-submit");
  await page.waitForFunction(() => /isn't switched on yet/.test(document.getElementById("acct-msg").textContent));
  await context.close();
});

/* ═══════════ Home & MSA ═══════════ */
test("ayah of the day: Listen plays just that ayah in the shared player", async () => {
  const { page, context } = await device();
  await open(page, "#/home");
  await page.waitForSelector("#da-play");
  assert.match(await page.textContent("#da-play"), /Listen/);
  await page.click("#da-play");
  await page.waitForSelector("#audio-bar:not([hidden])");
  assert.match(await page.textContent("#ab-now"), /1:1/);
  assert.deepEqual(await page.evaluate(() => SS.audio.state(1, 1).loaded), true);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("3.1 shortcut links, the Lock Screen card, and focus reading", async () => {
  const { page, context } = await device();
  // #/go/continue opens the ayah last read (or the Qur'an list before any reading).
  await open(page, "#/go/continue");
  await page.waitForFunction(() => location.hash === "#/quran");
  await page.evaluate(() => SS.store.set("quran:lastRead", { surah: 18, ayah: 10, at: Date.now() }));
  await page.evaluate(() => { location.hash = "#/go/continue"; });
  await page.waitForFunction(() => location.hash === "#/surah/18/10");
  await page.waitForSelector("#ayah-10");
  for (const [go, to] of [["qibla", "#/qibla"], ["morning", "#/adhkar/morning"], ["next-prayer", "#/prayer"], ["nonsense", "#/home"]]) {
    await page.evaluate((g) => { location.hash = "#/go/" + g; }, go);
    await page.waitForFunction((t) => location.hash === t, to);
  }
  // #/go/kahf opens Al-Kahf and starts it in the player.
  await page.evaluate(() => { location.hash = "#/go/kahf"; });
  await page.waitForFunction(() => location.hash === "#/surah/18" && SS.audio.state(18, 1).loaded);
  // The Lock Screen / Control Centre card: title, reciter, ayah of total, and a drawn artwork.
  await page.waitForFunction(() => navigator.mediaSession.metadata && navigator.mediaSession.metadata.artwork.length === 1, null, { timeout: 8000 });
  const md = await page.evaluate(() => { const m = navigator.mediaSession.metadata; return { title: m.title, artist: m.artist, album: m.album, src: m.artwork[0].src.slice(0, 22), sizes: m.artwork[0].sizes }; });
  assert.equal(md.title, "Al-Kahf 18:1");
  assert.ok(md.artist.length > 0, "reciter");
  assert.equal(md.album, "Ayah 1 of 110 · The Cave");
  assert.equal(md.src, "data:image/png;base64,");
  assert.equal(md.sizes, "512x512");
  // Focus reading hides everything but the Qur'an, and Escape brings it back.
  await page.click("#sr-focus");
  assert.equal(await page.evaluate(() => document.body.classList.contains("reading-focus")), true);
  assert.equal(await page.isVisible(".bottomnav"), false);
  assert.equal(await page.isVisible("#sr-toolbar"), false);
  assert.equal(await page.isVisible("#sr-focus-exit"), true);
  await shot(page, "focus-reading");
  await page.keyboard.press("Escape");
  assert.equal(await page.isVisible(".bottomnav"), true);
  await page.click("#sr-focus");
  await page.click("#sr-focus-exit");
  assert.equal(await page.evaluate(() => document.body.classList.contains("reading-focus")), false);
  // Settings → Siri & Shortcuts lists the links, with copy buttons.
  await open(page, "#/settings");
  await page.waitForSelector("#st-shortcuts [data-sc='continue']");
  assert.equal(await page.locator("#st-shortcuts [data-sc]").count(), 9);
  assert.match(await page.textContent("#st-shortcuts"), /#\/go\/continue/);
  assert.equal(await page.evaluate(() => SS.shortcuts.link("continue")), base + "#/go/continue");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("NVHS MSA (2.11; hidden from the menus in 3.0.7): old #/msa links still open it", async () => {
  const { page, context } = await device({ context: { viewport: { width: 1440, height: 900 } } });
  await open(page, "#/msa");
  assert.equal(await page.isVisible("#view-msa"), true);
  assert.equal(await page.textContent("#msa-h"), "NVHS MSA");
  assert.equal(await page.locator('.sidenav a[href="#/msa"]').count(), 1, "kept in the page, so it can come back");
  assert.equal(await page.isVisible('.sidenav a[href="#/msa"]'), false);
  assert.equal(await page.locator('#more-sheet a[href="#/msa"]').count(), 1);
  assert.equal(await page.getAttribute('.sidenav a[href="#/msa"]', "aria-current"), "page");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("3.0.7: Modes, NVHS MSA, Adhkar, Dhikr and Learn Arabic are hidden from the menus, and their pages still open (Modes: Home since 3.1.2)", async () => {
  const { page, context } = await device({ context: { viewport: { width: 1440, height: 900 } } });
  await open(page, "#/home");
  for (const k of ["modes", "msa", "adhkar", "dhikr", "learn"]) {
    assert.equal(await page.isVisible(`.sidenav a[href="#/${k}"]`), false, "sidebar: " + k);
    assert.equal(await page.isHidden(`#more-sheet a[href="#/${k}"]`), true, "More: " + k);
  }
  for (const k of ["prayer", "qibla", "quran", "hadith", "duas", "names", "stories", "offline", "ai", "calendar", "mosques", "settings", "about"]) {
    assert.equal(await page.isVisible(`.sidenav a[href="#/${k}"]`), true, "still in the sidebar: " + k);
  }
  assert.equal(await page.isVisible('#quick-grid a[href="#/adhkar"]'), true, "Adhkar is still on Home");
  assert.equal(await page.isVisible('#quick-grid a[href="#/dhikr"]'), true, "Dhikr is still on Home");
  for (const k of ["adhkar", "dhikr", "learn"]) {
    await open(page, "#/" + k);
    assert.equal(await page.isVisible("#view-" + k), true, "page still opens: " + k);
  }
  // 3.1.2: Modes are hidden everywhere, so #/modes opens Home (see the 3.1.2 test).
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("3.1.0: the phone bottom bar, the half-dome of shortcuts, Qibla on Prayer and Account in Settings", async () => {
  const { page, context } = await device();
  await open(page, "#/home");
  const bar = await page.$$eval(".bottomnav > *", (els) => els.map((e) => e.getAttribute("data-nav")));
  assert.deepEqual(bar, ["home", "quran", "more", "prayer", "settings"]);
  assert.equal(await page.locator('.bottomnav a[href="#/qibla"]').count(), 0, "Qibla left the bar");
  // The centre button opens the dome; its six shortcuts sit on an arc above the button, in order from left to right.
  assert.equal(await page.isVisible("#dome"), false);
  await page.click("#dome-btn");
  await page.waitForSelector("#dome[open]");
  assert.equal(await page.getAttribute("#dome-btn", "aria-expanded"), "true");
  await page.waitForTimeout(450);
  await shot(page, "dome-open");
  const items = await page.$$eval(".dome-items > *", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { k: e.getAttribute("href") || e.id, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
  assert.deepEqual(items.map((i) => i.k), ["#/calendar", "#/mosques", "#/duas", "#/ai", "#/about", "more-btn"]);
  for (let i = 1; i < items.length; i++) assert.ok(items[i].x > items[i - 1].x, "left to right: " + items[i].k);
  const btn = await page.$eval(".dome-close", (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  for (const it of items) assert.ok(it.y < btn.y, "above the button: " + it.k);
  const vw = await page.evaluate(() => window.innerWidth);
  for (const it of items) assert.ok(it.x > 20 && it.x < vw - 20, "on screen: " + it.k);
  // Tapping the dimmed screen closes it.
  await page.mouse.click(vw / 2, 60);
  await page.waitForSelector("#dome:not([open])", { state: "attached" });
  assert.equal(await page.getAttribute("#dome-btn", "aria-expanded"), "false");
  // A shortcut opens its page and lights up the centre button.
  await page.click("#dome-btn");
  await page.click('.dome-items a[href="#/mosques"]');
  await page.waitForFunction(() => location.hash === "#/mosques");
  await page.waitForFunction(() => document.getElementById("dome-btn").classList.contains("active"), null, { timeout: 3000 });
  assert.equal(await page.evaluate(() => document.getElementById("dome").open), false);
  // X closes it; Esc closes it.
  await page.click("#dome-btn");
  await page.click(".dome-close");
  assert.equal(await page.evaluate(() => document.getElementById("dome").open), false);
  await page.click("#dome-btn");
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.getElementById("dome").open), false);
  // "All" opens the full grid with the rest.
  await page.click("#dome-btn");
  await page.click("#more-btn");
  await page.waitForSelector("#more-sheet[open]");
  assert.equal(await page.textContent("#more-h"), "All");
  for (const k of ["qibla", "hadith", "names", "stories", "offline"]) assert.equal(await page.isVisible(`#more-sheet a[href="#/${k}"]`), true, "in All: " + k);
  for (const k of ["calendar", "mosques", "duas", "ai", "about", "settings", "account"]) assert.equal(await page.locator(`#more-sheet a[href="#/${k}"]`).count(), 0, "not repeated in All: " + k);
  await page.click('#more-sheet a[href="#/hadith"]');
  // Qibla sits next to the next prayer, and the Qibla page lights up the Prayer tab.
  await open(page, "#/prayer");
  await page.waitForSelector("#pt-list .time-row.next .pt-qibla");
  assert.equal(await page.locator("#pt-list .pt-qibla").count(), 1);
  // 3.1.1: filled green and full width in the next prayer's card on a phone.
  const q = await page.$eval("#pt-list .pt-qibla", (a) => { const r = a.getBoundingClientRect(), row = a.closest(".time-row").getBoundingClientRect(), cs = getComputedStyle(a); return { w: r.width, rowW: row.width, h: r.height, bg: cs.backgroundColor }; });
  assert.ok(q.w > q.rowW * 0.8, "spans the card");
  assert.ok(q.h >= 44, "big enough to tap");
  assert.notEqual(q.bg, "rgba(0, 0, 0, 0)", "filled");
  await shot(page, "prayer-qibla");
  await page.click("#pt-list .pt-qibla");
  await page.waitForFunction(() => location.hash === "#/qibla");
  assert.equal(await page.getAttribute('.bottomnav a[href="#/prayer"]', "class"), "active");
  // Settings: Account at the top; the Account page lights up the Settings tab.
  await open(page, "#/settings");
  assert.equal(await page.textContent("#view-settings .group-label"), "Account");
  await page.waitForSelector("#st-account a[href='#/account']");
  await open(page, "#/account");
  assert.equal(await page.getAttribute('.bottomnav a[href="#/settings"]', "class"), "active");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("3.1.0: in Arabic the dome is mirrored (Calendar on the right)", async () => {
  const { page, context } = await device();
  await open(page, "#/home");
  await page.evaluate(() => SS.i18n.setLocale("ar"));
  await page.click("#dome-btn");
  await page.waitForSelector("#dome[open]");
  await page.waitForTimeout(450);
  await shot(page, "dome-open-ar");
  const xs = await page.$$eval(".dome-items > *", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }));
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] < xs[i - 1], "right to left");
  const vw = await page.evaluate(() => window.innerWidth);
  for (const x of xs) assert.ok(x > 20 && x < vw - 20, "on screen");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("layout: no horizontal overflow on phone, tablet and desktop", async () => {
  const mock = createMock();
  for (const vp of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1440, height: 900 }]) {
    const { page, context } = await device({ mock, context: { viewport: vp } });
    for (const v of ["#/account", "#/qibla", "#/settings", "#/home", "#/stories"]) {
      await open(page, v);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `${v} overflows by ${over}px at ${vp.width}px`);
    }
    if (vp.width === 1440) await shot(page, "home-desktop");
    // Dialogs: centred on tablets/desktops, a bottom sheet on phones.
    await open(page, "#/account");
    await page.click("#ac-signin");
    await page.waitForTimeout(450); // let the open animation finish
    const r = await page.evaluate(() => document.getElementById("acct-dialog").getBoundingClientRect().toJSON());
    if (vp.width >= 600) assert.ok(Math.abs(r.left + r.width / 2 - vp.width / 2) < 2 && r.top > 0, `dialog centred at ${vp.width}px: ${JSON.stringify(r)}`);
    else assert.ok(Math.abs(r.bottom - vp.height) < 2, `bottom sheet at ${vp.width}px: ${JSON.stringify(r)}`);
    await context.close();
  }
});

/* ═══════════ Offline Qur'an (2.6.0) ═══════════ */
async function offlineDevice(opts = {}) {
  const context = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: "block" }, opts.context || {}));
  const log = [];
  const { net } = await routeQuranApis(context, { log });
  await context.addInitScript(({ s, v }) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("salaamstreet:settings", JSON.stringify(s));
      localStorage.setItem("salaamstreet:onboarded", "true");
      localStorage.setItem("salaamstreet:seenVersion", JSON.stringify(v));
    }
  }, { s: Object.assign({ location: CHICAGO }, opts.settings || {}), v: VERSION });
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  return { context, page, log, net };
}

test("offline Qur'an: download text and audio, go offline, read a surah, play across surahs, remove it all", async () => {
  const { context, page, log, net } = await offlineDevice({ settings: { continuousPlay: true } });
  await open(page, "#/offline");
  await page.click('#off-root [data-act="dl-text"]');
  await page.waitForSelector('#off-root [data-key="text"] .progress');
  await page.waitForSelector('#off-root [data-key="text"] .off-done', { timeout: 30000 });
  await page.click('#off-root details[data-key="surahs"] > summary');
  for (const n of [113, 114]) {
    await page.click(`#off-root [data-act="dl-audio"][data-arg="${n}"]`);
    await page.waitForSelector(`#off-root [data-act="rm-audio"][data-arg="${n}"]`, { timeout: 15000 });
  }
  assert.match(await page.textContent('#off-root [data-key="storage"]'), /Offline downloads use [\d.]+ (KB|MB)/);
  await page.evaluate(() => window.scrollTo(0, document.getElementById("offline-quran").offsetTop - 70));
  await shot(page, "offline-settings-mobile");

  // No connection from here on.
  await context.setOffline(true);
  net.offline = true;
  log.length = 0;
  await page.evaluate(() => { location.hash = "#/quran"; });
  await page.waitForSelector('#qi-grid a[href="#/surah/113"] .off-mark-a');
  await page.evaluate(() => { location.hash = "#/surah/113"; });
  await page.waitForSelector("#ayah-5");
  assert.match(await page.textContent("#ayah-1"), /en\.sahih 113:1/);
  await page.evaluate(() => { location.hash = "#/surah/18"; });
  await page.waitForSelector("#ayah-110");
  await page.evaluate(() => { location.hash = "#/surah/113"; });
  await page.waitForSelector("#ayah-5");
  // Play the last ayah of Al-Falaq: it comes from the device and carries on into An-Nas.
  await page.evaluate(() => SS.audio.start(113, 5, SS.SURAHS[112]));
  await page.waitForFunction(() => document.getElementById("ab-now").textContent.includes("114:1"), null, { timeout: 15000 });
  const playing = await page.evaluate(() => new Promise((resolve) => setTimeout(() => resolve(SS.audio.state(114, 1).playing || SS.audio.state(114, 2).playing), 300)));
  assert.ok(playing, "An-Nas plays offline");
  assert.equal(log.length, 0, "nothing fetched while offline");
  assert.doesNotMatch(await page.textContent("#toast").catch(() => ""), /offline — showing|Couldn't play/);
  await page.click("#ab-close");

  // Remove everything.
  await page.evaluate(() => { location.hash = "#/offline"; });
  await page.click('#off-root [data-act="rm-all"]');
  await page.waitForFunction(() => !SS.offline.used() && SS.offline.totalBytes() === 0);
  assert.equal(await page.evaluate(() => caches.keys().then((k) => k.filter((n) => n.startsWith("ss-offline")).length)), 0);
  assert.ok(!(await page.evaluate(() => indexedDB.databases().then((l) => l.map((d) => d.name)))).includes("salaamstreet-offline"));
  await page.evaluate(() => { location.hash = "#/surah/18"; }); // read only from the download, never cached elsewhere
  await page.waitForSelector("#sr-list .state.error");
  assert.equal(await page.locator("#ayah-1").count(), 0, "gone from the device");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("Qur'an PDF: download it, go offline, open it in the viewer, then remove it", async () => {
  site.pdf = testPdf(3);
  try {
    for (const scheme of ["light", "dark"]) {
      const { context, page, net } = await offlineDevice({ context: { serviceWorkers: "allow", colorScheme: scheme } });
      await open(page, "#/quran");
      await page.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), null, { timeout: 10000 });
      if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await open(page, "#/quran");
      await page.waitForSelector("#qi-pdf .pdf-card");
      assert.match(await page.textContent("#qi-pdf"), /Translated by Maulawi Sher Ali · PDF/);
      const download = page.waitForEvent("download");
      await page.click('#qi-pdf [data-act="pdf-dl"]');
      assert.equal((await download).suggestedFilename(), "quran-english-sher-ali.pdf", "a copy is saved to the device");
      await page.waitForSelector('#qi-pdf [data-act="pdf-open"]');
      await page.waitForFunction(() => caches.open("ss-offline-pdf").then((c) => c.keys()).then((k) => k.length >= 4), null, { timeout: 10000 });

      // Offline: the site itself can't be reached; the app comes from the service worker.
      site.down = true;
      net.offline = true;
      await context.setOffline(true);
      await page.reload();
      await page.waitForFunction(() => !document.getElementById("boot"), null, { timeout: 10000 });
      await page.waitForSelector('#qi-pdf [data-act="pdf-open"]');
      await page.click('#qi-pdf [data-act="pdf-open"]');
      await page.waitForFunction(() => document.getElementById("pdf-total").textContent === "3", null, { timeout: 15000 });
      await page.waitForFunction(() => !document.getElementById("pdf-canvas").hidden && document.getElementById("pdf-canvas").width > 0);
      assert.match(await page.textContent("#pdf-credit"), /Maulawi Sher Ali · Source: alislam\.org/);
      await page.click("#pdf-next");
      await page.waitForFunction(() => document.getElementById("pdf-num").value === "2");
      await page.fill("#pdf-num", "3");
      await page.press("#pdf-num", "Enter");
      await page.waitForFunction(() => document.getElementById("pdf-num").value === "3" && document.getElementById("pdf-next").disabled);
      await page.click("#pdf-zoom-in");
      await page.waitForFunction(() => document.getElementById("pdf-zoom").textContent === "125%");
      await page.click("#pdf-zoom");
      await page.click("#pdf-prev");
      await page.waitForTimeout(400);
      await shot(page, "pdf-viewer-" + scheme);
      await page.click("#pdf-close");
      // The last page read is remembered on this device.
      await page.click('#qi-pdf [data-act="pdf-open"]');
      await page.waitForFunction(() => document.getElementById("pdf-num").value === "2", null, { timeout: 10000 });
      await page.click("#pdf-close");

      await page.click('#qi-pdf [data-act="pdf-remove"]');
      await page.waitForFunction(() => !SS.offline.pdf.stored());
      assert.equal(await page.evaluate(() => caches.has("ss-offline-pdf")), false, "the stored copy is gone");
      await page.waitForTimeout(300);
      assert.equal(await page.isHidden("#qi-pdf"), true, "offline and not stored: no card");
      assert.deepEqual(page.errors, []);
      site.down = false;
      await context.close();
    }
  } finally {
    site.pdf = null;
    site.down = false;
  }
});

/* ═══════════ Hadith + Knowledge (2.7.0) ═══════════ */
test("hadith library: ten grouped collections, hadith of the day, knowledge, books and gradings", async () => {
  const { page, context } = await device();
  await open(page, "#/hadith");
  await page.waitForSelector("#hd-daily .hd-daily");
  assert.equal(await page.locator("#hd-cats .hd-row").count(), 10, "ten collections");
  assert.equal(await page.locator("#hd-cats .hd-group").count(), 3, "in three groups");
  assert.match(await page.textContent("#hd-daily"), /Hadith of the day/);
  await shot(page, "hadith-home-mobile");

  // Knowledge tab: foundations with sources and the glossary.
  await page.click("#hd-tab-know");
  assert.equal(await page.isVisible("#hd-coll"), false);
  assert.match(await page.textContent("#hd-know"), /Sahih al-Bukhari 8/);
  assert.ok(await page.locator("#hd-know .know-item").count() >= 10);
  await page.locator("#hd-know summary", { hasText: "Da'if" }).click();
  assert.match(await page.textContent("#hd-know"), /not used to establish rulings/);
  await shot(page, "hadith-knowledge-mobile");

  // A Sunan: compiler, the mixed-grades note, the book picker and every grading.
  await open(page, "#/hadith/abudawud/100");
  await page.waitForSelector("#hd-list article");
  assert.match(await page.textContent("#hd-by"), /Imam Abu Dawud \(d\. 275 AH\)/);
  assert.equal(await page.isVisible("#hd-mixed"), true);
  await page.waitForSelector("#hd-book:not([hidden])");
  assert.match(await page.locator("#hd-book option:checked").textContent(), /^Book 1: Purification/);
  assert.match(await page.textContent("#hd-list .hd-bookname"), /Book 1: Purification/);
  assert.match(await page.textContent("#hd-list .badge.grade-ok"), /Sahih — Al-Albani/);
  await page.click("#hd-list .hd-grades summary");
  assert.match(await page.textContent("#hd-list .hd-grades"), /Daif — Zubair Ali Zai/);
  // Choosing a book jumps to its first hadith.
  await page.selectOption("#hd-book", { label: await page.locator("#hd-book option").nth(1).textContent() });
  await page.waitForFunction(() => /#\/hadith\/abudawud\/391$/.test(location.hash));
  // The last hadith has no "next".
  await open(page, "#/hadith/abudawud/99999");
  await page.waitForSelector("#hd-list article");
  assert.equal(await page.inputValue("#hd-num"), "5274");
  assert.equal(await page.isDisabled("#hd-next"), true);

  // A forty opens at the hadith a Knowledge link points to.
  await open(page, "#/hadith/nawawi/2");
  await page.waitForSelector("#hd-n2");
  assert.equal(await page.isVisible("#hd-browse"), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no sideways scrolling");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("less crowded: Settings links to the Offline page; Home shortcuts share one card", async () => {
  const { page, context } = await device();
  await open(page, "#/settings");
  await page.waitForSelector("#st-offline-link a[href='#/offline']");
  assert.equal(await page.locator("#view-settings .off-card").count(), 0, "the long section isn't on the Settings page");
  assert.equal(await page.isVisible("#st-method"), true);
  await page.click("#st-offline-link a");
  await page.waitForSelector("#off-root .off-card");
  assert.equal(await page.isVisible("#st-method"), false);
  assert.equal(await page.isVisible("#off-h"), true);
  await page.goBack();
  await page.waitForSelector("#st-method", { state: "visible" });

  await open(page, "#/home");
  assert.equal(await page.locator(".home-side .widget-list > .widget").count(), 4);
  assert.deepEqual(page.errors, []);
  await context.close();
});

/* ═══════════ The SalaamStreet App (2.8.0) ═══════════ */
test("app helpers: did-you-pray check-in, 'I prayed' links, Qur'an goal, Friday summary, sleep timer, settings", async () => {
  const { page, context } = await device({ settings: { location: CHICAGO, quranGoal: 5 } });
  // Friday 5:00 PM: Asr (3:45) has started, Maghrib (6:30) hasn't.
  await page.clock.setFixedTime(new Date(2026, 9, 9, 17, 0));
  await open(page, "#/home");
  await page.waitForSelector("#np-checkin");
  assert.match(await page.textContent("#np-track"), /Did you pray Asr\?/);
  await page.click("#np-checkin");
  await page.waitForSelector("#np-track:not(.has-checkin)");
  assert.equal(await page.evaluate(() => SS.tracker.isDone(SS.localDate(), "Asr")), true);
  assert.match(await page.textContent("#np-track"), /1 of 5/);
  assert.equal(await page.locator('#np-strip .slot[data-key="Asr"].prayed').count(), 1);

  // A reminder's "I prayed" button opens #/home/prayed/<Prayer>/<date>.
  await page.evaluate(() => { location.hash = "#/home/prayed/Dhuhr/2026-10-09"; });
  await page.waitForFunction(() => location.hash === "#/home");
  assert.equal(await page.evaluate(() => SS.tracker.isDone("2026-10-09", "Dhuhr")), true);

  // Friday: the week in numbers, hidden for the day once dismissed.
  await page.waitForSelector("#week-card:not([hidden])");
  assert.match(await page.textContent("#week-card"), /2\/35/);
  await page.click("#week-close");
  assert.equal(await page.isVisible("#week-card"), false);

  // Qur'an goal: ayahs reached while reading count once each; Home shows the ring.
  await open(page, "#/surah/1");
  await page.waitForSelector("#ayah-7");
  for (let n = 1; n <= 7; n++) {
    await page.evaluate((k) => document.getElementById("ayah-" + k).scrollIntoView({ block: "center" }), n);
    await page.waitForTimeout(120);
  }
  await page.waitForFunction(() => SS.quranGoal.count() >= 5, null, { timeout: 5000 });
  await open(page, "#/home");
  await page.waitForSelector("#cr-ring:not([hidden]).done");
  assert.match(await page.textContent("#cr-pos"), /5\/5 ayahs today|\d\/5 ayahs today/);

  // Sleep timer on the audio bar.
  await page.evaluate(() => { document.getElementById("audio-bar").hidden = false; });
  await page.click("#ab-sleep");
  assert.equal(await page.getAttribute("#ab-sleep", "aria-pressed"), "true");
  assert.equal(await page.textContent("#ab-sleep-n"), "15′");

  // Settings: goal, reminder time and keep-screen-on.
  await open(page, "#/settings");
  assert.equal(await page.inputValue("#st-goal"), "5");
  assert.equal(await page.isVisible("#st-goal-time"), true);
  await page.selectOption("#st-goal", "0");
  assert.equal(await page.isVisible("#st-goal-time"), false);
  assert.equal(await page.evaluate(() => SS.store.settings().quranGoal), 0);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("prayer times keep working with no connection: calculated on the device", async () => {
  const { page, context } = await device();
  await context.route(/api\.aladhan\.com/, (route) => route.abort());
  await open(page, "#/prayer");
  await page.waitForSelector("#pt-list .pt-row, #pt-list [data-pray], #pt-list li", { timeout: 8000 });
  assert.equal(await page.isVisible("#pt-cache-note"), true);
  assert.match(await page.textContent("#pt-cache-note"), /calculated on your device/);
  const times = await page.evaluate(() => [...document.querySelectorAll("#pt-list")].map((e) => e.textContent).join(" "));
  assert.match(times, /\d{1,2}:\d{2}/);
  await open(page, "#/home");
  await page.waitForFunction(() => /\d/.test(document.getElementById("np-countdown").textContent));
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("reminders when closed: hidden until the server is set up, then offered under Prayer reminders", async () => {
  const a = await device();
  await a.context.route("**/js/config.js", (route) => route.fulfill({ contentType: "text/javascript",
    body: 'window.SS=window.SS||{};SS.CONFIG={supabaseUrl:"https://test.supabase.co",supabaseAnonKey:"k",signInMethods:["email"],pushPublicKey:""};' }));
  await open(a.page, "#/settings");
  assert.equal(await a.page.isVisible("#st-push-row"), false, "no key, no option");
  await a.context.close();
  const b = await device();
  await b.context.route("**/js/config.js", (route) => route.fulfill({ contentType: "text/javascript",
    body: 'window.SS=window.SS||{};SS.CONFIG={supabaseUrl:"https://test.supabase.co",supabaseAnonKey:"k",signInMethods:["email"],pushPublicKey:"BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U"};' }));
  await open(b.page, "#/settings");
  assert.equal(await b.page.isVisible("#st-push-row"), true);
  assert.match(await b.page.textContent("#st-push-note"), /about 1 km/);
  assert.deepEqual(b.page.errors, []);
  await b.context.close();
});

/* ═══════════ SalaamStreet Stories (2.9.0) ═══════════ */
test("stories: library in groups, tap-through viewer with Qur'an from the app's source, progress", async () => {
  const { page, context } = await device();
  await open(page, "#/home");
  assert.equal(await page.locator("#story-row").count(), 0, "not on Home (2.9.5)");
  await page.click("#dome-btn");
  await page.click("#more-btn");
  await page.click('#more-sheet a[href="#/stories"]');
  await page.waitForSelector("#stl-list .st-card");
  assert.equal(await page.locator("#stl-list .st-card").count(), 17);
  assert.equal(await page.locator("#stl-list .group-label").count(), 4);
  await page.click('#stl-list a[href="#/stories/yunus"]');
  await page.waitForSelector("#story-viewer:not([hidden])");
  assert.equal(await page.textContent("#sv-title"), "Yunus");
  assert.match(await page.textContent("#sv-count"), /1 of 9/);
  await page.waitForSelector("#sv-stage .sv-quran");
  assert.match(await page.textContent("#sv-stage .sv-src"), /Qur'an 37:139/);
  assert.match(await page.textContent("#sv-stage .sv-trans"), /Translation of 37:139/, "translation comes from the Qur'an source");
  // Next by button, keyboard and tapping the right side.
  await page.click("#sv-next");
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => /3 of 9/.test(document.getElementById("sv-count").textContent));
  await page.locator("#sv-stage").click({ position: { x: 300, y: 300 } });
  await page.waitForFunction(() => location.hash === "#/stories/yunus/4");
  await page.waitForFunction(() => /Qur'an 21:87/.test(document.getElementById("sv-stage").textContent));
  await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(() => /3 of 9/.test(document.getElementById("sv-count").textContent));
  // Close returns to the library; progress is kept.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => location.hash === "#/stories");
  assert.equal(await page.isVisible("#story-viewer"), false);
  assert.equal(await page.evaluate(() => SS.store.get("stories:progress").yunus.at), 4);
  // Read to the end → marked as read in the library.
  await open(page, "#/stories/yunus/9");
  await page.waitForSelector("#sv-stage .sv-lesson");
  await page.click("#sv-next");
  await page.waitForFunction(() => location.hash === "#/stories");
  await page.waitForFunction(() => /1 of 17 read/.test((document.getElementById("stl-progress") || {}).textContent || ""), null, { timeout: 5000 });
  assert.match(await page.textContent('#stl-list a[href="#/stories/yunus"]'), /Read ✓/);
  // Today: the day's Name is always available, even offline.
  await open(page, "#/stories/today/2");
  await page.waitForSelector("#sv-stage .sv-arabic.big");
  assert.match(await page.textContent("#sv-stage .sv-kicker"), /Name of the day/);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("stories: Play recites each slide and moves on by itself; Pause stops", async () => {
  const { page, context } = await device();
  // Recitation: each ayah "plays" for a moment (a tiny silent WAV), so the story can move on.
  const wav = Buffer.from("UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=", "base64");
  await context.route(/cdn\.islamic\.network|everyayah|audio/, (route) => route.fulfill({ status: 200, contentType: "audio/wav", body: wav }));
  await open(page, "#/stories/elephant");
  await page.waitForSelector("#sv-stage .sv-quran");
  assert.match(await page.textContent("#sv-play"), /Play/);
  await page.click("#sv-play");
  assert.equal(await page.getAttribute("#sv-play", "aria-pressed"), "true");
  assert.match(await page.textContent("#sv-play"), /Pause/);
  // Slide 1 (105:1) is recited, then the story moves to slide 2 on its own.
  await page.waitForFunction(() => /2 of 5/.test(document.getElementById("sv-count").textContent), null, { timeout: 8000 });
  assert.equal(await page.isVisible("#audio-bar"), false, "the audio bar stays out of the way");
  await page.click("#sv-play");
  assert.equal(await page.getAttribute("#sv-play", "aria-pressed"), "false");
  const at = await page.textContent("#sv-count");
  await page.waitForTimeout(2500);
  assert.equal(await page.textContent("#sv-count"), at, "paused: stays on this slide");
  // Space bar toggles too.
  await page.locator("#story-viewer").focus();
  await page.keyboard.press(" ");
  assert.equal(await page.getAttribute("#sv-play", "aria-pressed"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => SS.storiesUI.isPlaying()), false, "closing stops playback");
  assert.deepEqual(page.errors, []);
  await context.close();
});

/* ═══════════ 2.10 Modes ═══════════ */
const ISTANBUL = { lat: 41.01, lng: 28.98 };
/** City search (AlAdhan timingsByAddress) and nearby mosques (Overpass), mocked. */
async function modeApis(context) {
  await context.route(/timingsByAddress/, (route) => route.fulfill({ json: { data: { meta: { latitude: ISTANBUL.lat, longitude: ISTANBUL.lng } } } }));
  await context.route(/overpass-api\.de/, (route) => route.fulfill({ json: { elements: [
    { type: "node", id: 1, lat: 41.885, lon: -87.631, tags: { name: "Downtown Islamic Center", "addr:street": "S State St", "addr:city": "Chicago", website: "https://example.org/dic", phone: "+1 312 555 0100" } },
    { type: "way", id: 2, center: { lat: 41.9, lon: -87.65 }, tags: { name: "Masjid Al-Noor" } },
  ] } }));
}
const modeOf = (page) => page.evaluate(() => document.documentElement.getAttribute("data-mode"));
/** A fresh page load at this hash (page.goto to a different hash alone doesn't reload). */
async function reopen(page, hash) {
  await open(page, hash);
  await page.reload();
  await page.waitForFunction(() => !document.getElementById("boot"), null, { timeout: 8000 });
}

test("3.1.2: Modes are hidden everywhere: Account, suggestions, the top bar, Home and old links; a saved mode is kept", async () => {
  const { page, context } = await device();
  await open(page, "#/home");
  // Someone who had a mode on before 3.1.2: it's kept in storage but not shown or applied.
  await page.evaluate(() => { SS.store.set("mode:active", { id: "hajj", at: Date.now() }); SS.modes.apply(); });
  await open(page, "#/home");
  assert.equal(await page.evaluate(() => SS.modes.hidden()), true);
  assert.equal(await page.evaluate(() => SS.modes.active()), "normal");
  assert.equal(await page.evaluate(() => SS.store.get("mode:active").id), "hajj", "the saved choice isn't deleted");
  assert.equal(await page.isVisible("#mode-pill"), false, "no mode badge in the top bar");
  assert.equal(await page.isVisible("#mode-home"), false, "no mode panel on Home");
  assert.equal(await page.isVisible('#quick-grid a[href="#/adhkar"]'), true, "Home keeps the normal quick links");
  // Account: no Modes card and no Family & Kids Mode card.
  await open(page, "#/account");
  await page.waitForSelector("#view-account:not([hidden])");
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#view-account a[href="#/modes"]').count(), 0);
  assert.equal(await page.locator('#view-account a[href="#/family"]').count(), 0);
  assert.doesNotMatch(await page.textContent("#view-account"), /Modes|Kids Mode/);
  // No "try Mosque Mode" suggestion on Mosques.
  await open(page, "#/mosques");
  await page.waitForTimeout(400);
  assert.equal(await page.locator(".mode-suggest, [aria-label='Mode suggestion']").count(), 0);
  // Old links open Home.
  for (const h of ["#/modes", "#/mode/travel", "#/family", "#/kids"]) {
    await open(page, h);
    assert.equal(await page.evaluate(() => location.hash), "#/home", h);
    assert.equal(await page.isVisible("#view-home"), true, h);
  }
  // Not in the dome, its All grid or the sidebar.
  assert.equal(await page.isVisible('.dome-items a[href="#/modes"]'), false);
  assert.equal(await page.isVisible('#more-sheet a[href="#/modes"]'), false);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("modes: Choose Your Mode from the Account page; switch through every mode; it persists and falls back safely", async () => {
  const mock = createMock();
  const { page, context } = await device({ showModes: true,  mock });
  page.on("dialog", (d) => d.accept());
  await open(page, "#/account");
  await page.click('.acct-modes a[href="#/modes"]');
  await page.waitForSelector("#modes-list .mode-row");
  assert.equal(await page.textContent("#modes-h"), "Choose Your Mode");
  assert.match(await page.textContent("#view-modes .page-head p"), /fits what you’re doing right now/);
  const rows = await page.$$eval("#modes-list .mode-row", (c) => c.map((x) => x.getAttribute("data-go")));
  assert.deepEqual(rows, ["normal", "travel", "hajj", "mosque"], "Kids Mode is set up from Family, not switched on here");
  assert.equal(await page.getAttribute('.mode-row[data-go="normal"]', "aria-pressed"), "true");
  assert.match(await page.textContent('.mode-row[data-go="normal"]'), /Active/, "the active state is in words, not only colour");
  assert.match(await page.textContent('.mode-row[data-go="travel"]'), /how many rak'ahs/, "each mode says what it's for");
  assert.equal(await page.$("#modes-list .mode-emoji"), null, "the app's own icons, not emoji");
  assert.equal(await page.isVisible("#mode-pill"), false, "no badge in Normal Mode");

  // Normal → Travel
  await page.click('[data-go="travel"]');
  await page.waitForFunction(() => location.hash === "#/mode/travel");
  assert.equal(await modeOf(page), "travel");
  assert.equal(await page.isVisible("#mode-pill"), true);
  assert.match(await page.textContent("#mode-pill"), /Travel/);
  await page.waitForSelector("#tv-tabs");
  // Survives a reload, and Home's prayer card answers the mode's question.
  await open(page, "#/home");
  assert.equal(await modeOf(page), "travel");
  await page.waitForSelector(".hero #mode-home .hm-rakah");
  assert.match(await page.textContent("#quick-grid"), /Travel duas/);
  assert.equal(await page.isVisible('[data-home="name"]'), false, "Travel Mode steps the Name card back");
  assert.equal(await page.$$eval("#mode-home .mode-tile", (x) => x.length), 0, "no box of tiles above Home any more");
  // The top-bar badge opens a quick switcher; switching there keeps you where you are.
  await page.click("#mode-pill");
  await page.waitForSelector("#mode-sheet[open] .mode-row");
  await page.click('#mode-sheet [data-go="mosque"]');
  await page.waitForFunction(() => document.documentElement.getAttribute("data-mode") === "mosque");
  assert.equal(await page.evaluate(() => location.hash), "#/home");
  await page.waitForSelector("#mode-home [data-visit]");
  await page.click("#mode-pill");
  await page.click('#mode-sheet [data-go="travel"]');
  await page.waitForSelector("#mode-home .hm-rakah");
  // Kids Mode is parent-managed, so it starts at the Family page and the active mode is untouched.
  await open(page, "#/modes");
  await page.click(".mode-kids");
  await page.waitForFunction(() => location.hash === "#/family");
  await page.waitForSelector("#fam-pair");
  assert.equal(await modeOf(page), "travel");
  // → Hajj & Umrah → Mosque → Normal
  for (const id of ["hajj", "mosque", "normal"]) {
    await open(page, "#/modes");
    await page.click(`[data-go="${id}"]`);
    await page.waitForFunction((m) => document.documentElement.getAttribute("data-mode") === m, id);
  }
  assert.equal(await page.evaluate(() => location.hash), "#/home");
  assert.equal(await page.isHidden("#mode-home"), true, "Normal Mode restores the standard Home");
  await page.waitForSelector('[data-home="name"]', { state: "visible", timeout: 5000 });
  assert.equal(await page.evaluate(() => localStorage.getItem("salaamstreet:mode:active")), null);
  // Every other combination switches cleanly.
  const ids = ["normal", "travel", "hajj", "mosque"];
  for (const a of ids) for (const b of ids) {
    const got = await page.evaluate(([x, y]) => { SS.modes.set(x, true); SS.modes.set(y, true); return [SS.modes.active(), document.documentElement.getAttribute("data-mode")]; }, [a, b]);
    assert.deepEqual(got, [b, b], a + " → " + b);
  }
  // Bad or unknown stored data falls back to Normal; "kids" can never be set by sync or by hand.
  for (const bad of ['{"id":"bogus"}', '"travel"', "{not json", '{"id":"kids"}']) {
    await page.evaluate((v) => localStorage.setItem("salaamstreet:mode:active", v), bad);
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("boot"));
    assert.equal(await modeOf(page), "normal", bad);
  }
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("modes: the mode follows a guest into their account and onto their other devices", async () => {
  const mock = createMock();
  const A = await device({ showModes: true,  mock });
  await open(A.page, "#/modes");
  await A.page.click('[data-go="hajj"]');
  await A.page.waitForSelector("[data-type=umrah]");
  await A.page.click("[data-type=umrah]");
  await A.page.waitForSelector(".steps-list");
  await A.page.click('.steps-list a[href="#/mode/hajj/step/u-prep"]');
  await A.page.click("#hj-done");
  await emailSignIn(A.page, "pilgrim@example.com");
  await A.page.waitForFunction(() => SS.account.signedIn());
  await syncNow(A.page);
  const B = await device({ showModes: true,  mock });
  await emailSignIn(B.page, "pilgrim@example.com");
  await B.page.waitForFunction(() => SS.account.signedIn());
  await syncNow(B.page);
  await open(B.page, "#/home");
  assert.equal(await modeOf(B.page), "hajj");
  await B.page.waitForSelector("#mode-home .hm-row");
  assert.match(await B.page.textContent("#mode-home"), /Umrah · next step, 2 of 7/);
  assert.match(await B.page.textContent("#mode-home"), /Ihram/);
  // Switching on one device reaches the other.
  await open(B.page, "#/modes");
  await B.page.click('[data-go="normal"]');
  await syncNow(B.page);
  await syncNow(A.page);
  await open(A.page, "#/home");
  assert.equal(await modeOf(A.page), "normal");
  await A.context.close(); await B.context.close();
});

test("travel mode: works without location permission — search, destination, saved places, checklist, guidance, offline", async () => {
  const { page, context } = await device({ showModes: true,  settings: { location: null } });
  await modeApis(context);
  page.on("dialog", (d) => d.accept());
  await open(page, "#/modes");
  await page.click('[data-go="travel"]');
  await page.waitForSelector("#tv-loc");
  await page.waitForFunction(() => document.getElementById("tv-loc").textContent !== "…");
  assert.equal(await page.textContent("#tv-loc"), "No location yet", "never invents a location");
  assert.match(await page.textContent("#tv-qibla"), /Set your location/);
  // Destination by name — no permission needed.
  await page.click("#tv-dest-form [type=submit]");
  assert.match(await page.textContent("#tv-dest-form-err"), /at least two letters/, "accessible form error");
  assert.equal(await page.getAttribute("#tv-dest-form-q", "aria-invalid"), "true");
  await page.fill("#tv-dest-form-q", "Istanbul");
  await page.click("#tv-dest-form [type=submit]");
  await page.waitForSelector("#tv-dest-times .times-list");
  assert.match(await page.textContent("#tv-dest"), /Istanbul/);
  assert.match(await page.textContent("#tv-dest"), /Qibla: \d+° from north/);
  await page.click("#tv-dest-use");
  assert.equal(await page.evaluate(() => SS.store.settings().location.label), "Istanbul", "the whole app now uses the destination");
  // Saved places.
  await page.click("#mt-places");
  await page.waitForSelector("#tv-add");
  await page.fill("#tv-add-q", "Istanbul Airport");
  await page.click("#tv-add [type=submit]");
  await page.waitForSelector("[data-del]");
  // Checklist: tick, reload, still ticked; reset.
  await open(page, "#/mode/travel/checklist");
  await page.waitForSelector("#tv-checklist .cl-item");
  await page.click('label[for="cl-travelchecklist-docs"]');
  await page.click('label[for="cl-travelchecklist-dua"]');
  await open(page, "#/mode/travel/checklist");
  await page.waitForSelector("#tv-checklist .cl-item");
  assert.equal(await page.isChecked("#cl-travelchecklist-docs"), true);
  assert.match(await page.textContent("#tv-checklist .cl-head"), /2 of 18 done/);
  await page.click("#tv-checklist [data-reset]");
  assert.equal(await page.isChecked("#cl-travelchecklist-docs"), false);
  // Guidance cites sources and states differences honestly.
  await open(page, "#/mode/travel/guide");
  await page.waitForSelector("#tg-qasr");
  const g = await page.textContent("#mode-root");
  assert.match(g, /Qur'an 4:101/); assert.match(g, /Sahih Muslim 686/); assert.match(g, /Where scholars differ/); assert.match(g, /Hanafi/);
  assert.match(g, /ask a scholar you trust/);
  // Offline: guidance, duas and prayer times (calculated on the device) still work.
  await context.setOffline(true);
  await page.evaluate(() => { location.hash = "#/mode/travel/duas"; });
  await page.waitForSelector("#tv-body .mode-dua");
  assert.match(await page.textContent("#tv-body"), /Sahih Muslim 1342/);
  await page.evaluate(() => { location.hash = "#/mode/travel"; });
  await page.waitForSelector("#tv-times .times-list");
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("travel mode: Home says how to pray while travelling; a trip end date brings you home in one tap", async () => {
  const { page, context } = await device({ showModes: true,  settings: { location: CHICAGO } });
  await modeApis(context);
  await open(page, "#/modes");
  await page.click('[data-go="travel"]');
  await page.waitForSelector("#tv-times .times-list");
  assert.match(await page.textContent("#tv-loc"), /Chicago/);
  assert.match(await page.textContent("#tv-qibla"), /Qibla: \d+° from north · .* to Makkah/);
  assert.match(await page.textContent("#tv-cd"), /^\d\d:\d\d:\d\d$/);
  // The answer: rak'ahs while travelling, with sources.
  assert.deepEqual(await page.$$eval(".rakah-table li", (l) => l.map((x) => x.querySelector("b").textContent + (x.classList.contains("short") ? "*" : ""))), ["2", "2*", "2*", "3", "2*"]);
  assert.match(await page.textContent(".pray-card"), /Qur'an 4:101 · Sahih Muslim 686/);
  // Travelling to Istanbul: the whole app uses it, and home is remembered.
  await page.fill("#tv-dest-form-q", "Istanbul");
  await page.click("#tv-dest-form [type=submit]");
  await page.waitForSelector("#tv-dest-use");
  await page.click("#tv-dest-use");
  assert.equal(await page.evaluate(() => SS.store.settings().location.label), "Istanbul");
  // A trip that has ended: Home asks once, and "I'm home" switches everything back.
  await page.waitForSelector("#tv-trip-end");
  await page.fill("#tv-trip-end", "2026-01-02");
  await page.click("#tv-trip [type=submit]");
  await open(page, "#/home");
  await page.waitForSelector("#mode-home .hm-rakah");
  assert.match(await page.textContent("#mode-home"), /Dhuhr, Asr and Isha can be prayed as 2 rak'ahs/);
  assert.equal(await page.$$eval("#mode-home .hm-rakah li.short", (l) => l.length), 3);
  assert.match(await page.textContent("#mode-home .hm-ask"), /Back home\? Your trip was set to end on/);
  await page.click("#tv-h-home");
  await page.waitForFunction(() => document.documentElement.getAttribute("data-mode") === "normal");
  assert.equal(await page.evaluate(() => SS.store.settings().location.label), "Chicago", "prayer times are for home again");
  assert.equal(await page.isHidden("#mode-home"), true);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("hajj & umrah: choose, follow the guide, progress survives a refresh, change type, start over", async () => {
  const { page, context } = await device({ showModes: true });
  page.on("dialog", (d) => d.accept());
  await open(page, "#/mode/hajj");
  await page.waitForSelector("#hj-ask");
  assert.equal(await page.textContent("#hj-ask"), "What are you preparing for?");
  await page.click("#mode-off-btn"); // turn the mode on from its own page
  assert.equal(await modeOf(page), "hajj");
  await page.click("[data-type=umrah]");
  await page.waitForSelector(".steps-list");
  assert.equal(await page.$$eval(".steps-list li", (l) => l.length), 7);
  assert.deepEqual(await page.$$eval(".steps-list .step-t", (l) => l.map((x) => x.firstChild.textContent)),
    ["Preparation", "Ihram", "The Miqat", "The Talbiyah", "Tawaf", "Sa'i between Safa and Marwah", "Shaving or shortening — completion"]);
  await page.click(".mode-grid .card .btn:not(.btn-ghost)"); // Start the guide
  await page.waitForSelector("#hj-done");
  await page.click("#hj-done");
  assert.equal(await page.getAttribute("#hj-done", "aria-pressed"), "true");
  await page.click(".step-nav .btn:not(.btn-outline)"); // Next
  await page.waitForFunction(() => /Step 2 of 7/.test(document.querySelector("#mode-root .guide-text").textContent));
  await page.click(".step-nav .btn:not(.btn-outline)");
  await page.click(".step-nav .btn:not(.btn-outline)");
  await page.click(".step-nav .btn:not(.btn-outline)"); // → Tawaf
  await page.waitForFunction(() => /Step 5 of 7/.test(document.querySelector("#mode-root .guide-text").textContent));
  const tawaf = await page.textContent("#mode-root");
  assert.match(tawaf, /Sahih al-Bukhari 305, 1613/);
  assert.match(tawaf, /Rabbana atina/);
  assert.match(tawaf, /Where scholars differ/);
  // Refresh: progress kept, current step and "continue" resume where we were.
  await open(page, "#/mode/hajj");
  await page.waitForSelector(".steps-list");
  assert.match(await page.textContent("#mode-root"), /1 of 7 done/);
  assert.equal(await page.getAttribute('.steps-list [aria-current="step"]', "href"), "#/mode/hajj/step/u-ihram");
  assert.equal(await page.getAttribute(".mode-grid .card a.btn:not(.btn-ghost)", "href"), "#/mode/hajj/step/u-tawaf", "continue where you left off");
  // Hajj keeps its own progress.
  await page.click('a[href="#/mode/hajj/choose"]');
  await page.click("[data-type=hajj]");
  await page.waitForSelector(".steps-list");
  assert.equal(await page.$$eval(".steps-list li", (l) => l.length), 11);
  assert.match(await page.textContent("#mode-root"), /0 of 11 done/);
  await open(page, "#/mode/hajj/step/h-halq");
  await page.waitForSelector("#hj-done");
  assert.match(await page.textContent("#mode-root"), /Do it — there is no harm/);
  // The round counter: tap after each round; it says where each round goes and when you're done.
  await open(page, "#/mode/hajj/count");
  await page.waitForSelector("#hj-tap");
  assert.match(await page.textContent("#hj-round-note"), /Round 1: start and end at the line of the Black Stone/);
  for (let i = 0; i < 7; i++) await page.click("#hj-tap");
  assert.match(await page.textContent(".round-n"), /7 of 7/);
  assert.match(await page.textContent("#hj-round-note"), /Maqam Ibrahim/);
  assert.equal(await page.isDisabled("#hj-tap"), true);
  await page.click("#hj-undo");
  assert.match(await page.textContent(".round-n"), /6 of 7/);
  await page.click('[data-kind="sai"]'); // asks first, then starts a fresh count
  assert.match(await page.textContent("#hj-round-note"), /Round 1: from Safa to Marwah/);
  await page.click("#hj-tap");
  assert.match(await page.textContent("#hj-round-note"), /Round 2: from Marwah back to Safa/);
  await open(page, "#/mode/hajj/count");
  await page.waitForSelector("#hj-tap");
  assert.match(await page.textContent(".round-n"), /1 of 7/, "the count survives leaving the page");
  // Back to Umrah and start over.
  await open(page, "#/mode/hajj/choose");
  await page.click("[data-type=umrah]");
  await page.waitForSelector("#hj-reset");
  await page.click("#hj-reset");
  assert.match(await page.textContent("#mode-root"), /0 of 7 done/);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("mosque mode: near me, choose and save a mosque, honest times, a Jumu'ah note, Quiet Mode", async () => {
  const { page, context } = await device({ showModes: true });
  await modeApis(context);
  await open(page, "#/modes");
  await page.click('[data-go="mosque"]');
  await page.waitForSelector("#mq-near"); // no mosque yet → the finder
  await page.click("#mq-near");
  await page.waitForSelector("#mq-results [data-sel]");
  assert.match(await page.textContent("#mq-res-from"), /2 mosques near you/);
  await page.fill("#mq-filter", "noor");
  assert.equal(await page.$$eval("#mq-results .place-row", (r) => r.length), 1);
  await page.fill("#mq-filter", "");
  await page.click('#mq-results [data-save="node/1"]');
  await page.waitForSelector('#mq-saved-h + .stack [data-sel="node/1"], #mq-saved-h ~ .stack');
  await page.click('#mq-results [data-sel="node/1"]');
  await page.waitForSelector("#mq-name");
  assert.equal(await page.textContent("#mq-name"), "Downtown Islamic Center");
  const today = await page.textContent("#mode-root");
  assert.match(today, /OpenStreetMap contributors, not verified by the mosque/);
  assert.match(today, /iqamah \(congregation\) times may be later/);
  assert.match(today, /doesn't have this mosque's khutbah time/);
  assert.match(today, /doesn't have verified announcements or events/);
  assert.equal(await page.getAttribute('a[href="https://example.org/dic"]', "rel"), "noopener nofollow");
  await page.waitForSelector("#mq-times .times-list");
  // A Jumu'ah time the user notes is shown as their note.
  await page.fill("#mq-jtime", "13:30");
  await page.click("#mq-jform [type=submit]");
  await page.waitForFunction(() => /Your note: khutbah at/.test(document.getElementById("mq-jform").textContent));
  // Quiet Mode: calmer UI, only prayer reminders get through, and never a chime.
  await page.click('label:has(#mq-quiet)');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("quiet")), true);
  const toasts = await page.evaluate(() => {
    const before = document.getElementById("toast") ? document.getElementById("toast").textContent : "";
    SS.reminders.notify("Read Al-Kahf", "", "kahf-test");
    const afterOther = document.getElementById("toast").textContent;
    SS.reminders.notify("Asr now", "", "prayer-test", "./#/home", { essential: true });
    return [before, afterOther, document.getElementById("toast").textContent];
  });
  assert.notEqual(toasts[1], "Read Al-Kahf", "non-prayer reminder held back");
  assert.match(toasts[2], /Asr now/, "prayer reminder still shown");
  await open(page, "#/home");
  await page.waitForSelector("#mode-home .hm-row");
  assert.match(await page.textContent("#mode-home"), /Downtown Islamic Center/);
  assert.match(await page.textContent("#mode-home"), /13:30|1:30/);
  assert.match(await page.textContent("#mode-home .visit"), /Until you turn it off/);
  // "I'm at the mosque": one tap from Home, Quiet Mode for an hour, then it ends by itself.
  await page.click('#mode-home [data-visit="end"]');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("quiet")), false);
  await page.click('#mode-home [data-visit="start"]');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("quiet")), true);
  assert.match(await page.textContent("#mode-home .visit"), /Quiet Mode is on.*Until \d/);
  const until = await page.evaluate(() => SS.modes.quietUntil() - Date.now());
  assert.ok(until > 59 * 60000 && until <= 60 * 60000, "an hour");
  await page.evaluate(() => { SS.store.set("modes:quiet", { until: Date.now() + 300 }); SS.modes.apply(); });
  await page.waitForFunction(() => !document.documentElement.classList.contains("quiet"));
  await page.waitForSelector('#mode-home [data-visit="start"]');
  // Leaving Mosque Mode turns Quiet Mode's effect off.
  await page.evaluate(() => SS.modes.set("normal"));
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("quiet")), false);
  assert.deepEqual(page.errors, []);
  await context.close();
});

test("mode suggestions: offered on the right pages, at most once a visit, and 'Not now' is remembered", async () => {
  const { page, context } = await device({ showModes: true });
  await open(page, "#/mosques");
  await page.waitForSelector("#view-mosques .mode-suggest");
  assert.match(await page.textContent(".mode-suggest"), /Mosque Mode/);
  await page.click('.mode-suggest [data-s="no"]');
  assert.equal(await page.$(".mode-suggest"), null);
  await page.evaluate(() => { location.hash = "#/calendar"; });
  await page.waitForTimeout(300);
  assert.equal(await page.$("#view-calendar .mode-suggest"), null, "one suggestion per visit");
  await reopen(page, "#/mosques");
  await page.waitForTimeout(300);
  assert.equal(await page.$(".mode-suggest"), null, "dismissed: not shown again");
  await reopen(page, "#/calendar");
  await page.waitForSelector("#view-calendar .mode-suggest");
  await page.click('.mode-suggest [data-s="try"]');
  await page.waitForFunction(() => location.hash === "#/mode/hajj");
  assert.equal(await modeOf(page), "hajj");
  await reopen(page, "#/duas/travel");
  await page.waitForTimeout(300);
  assert.equal(await page.$(".mode-suggest"), null, "one suggestion per visit");
  await context.close();
});

test("kids mode: parent adds children, a child's device pairs with a code, learning is saved per child, restrictions and security hold", async () => {
  const pg = await familyDb();
  const mock = createMock({ pg });
  const P = await device({ showModes: true,  mock });
  P.page.on("dialog", (d) => d.accept());
  await emailSignIn(P.page, "parent@example.com");
  await P.page.waitForFunction(() => SS.account.signedIn());
  await open(P.page, "#/account");
  await P.page.click('.acct-modes a[href="#/family"]');
  await P.page.waitForSelector("#fam-root .state, #fam-root .fam-child");
  // + Add Kid, with accessible validation and parental consent.
  await P.page.click('a[href="#/family/add"]');
  await P.page.waitForSelector("#kid-form");
  await P.page.click("#kid-form [type=submit]");
  assert.match(await P.page.textContent("#kf-name-err"), /1–24 characters/);
  assert.match(await P.page.textContent("#kf-consent-err"), /parent or guardian/);
  assert.equal(await P.page.evaluate(() => document.activeElement.id), "kf-name");
  await P.page.fill("#kf-name", "Ahmed");
  await P.page.check("#kf-consent");
  await P.page.click("#kid-form [type=submit]");
  await P.page.waitForSelector("#fam-child-h");
  const ahmedId = await P.page.evaluate(() => location.hash.split("/")[2]);
  // A second child with only the Qur'an and duas switched on.
  await open(P.page, "#/family/add");
  await P.page.waitForSelector("#kid-form");
  await P.page.fill("#kf-name", "Maryam");
  await P.page.selectOption("#kf-age", "4-6");
  for (const s of ["prayer", "stories", "learn", "quiz"]) await P.page.uncheck(`[name="kf-sec"][value="${s}"]`);
  await P.page.check("#kf-consent");
  await P.page.click("#kid-form [type=submit]");
  await P.page.waitForSelector("#fam-child-h");
  const maryamId = await P.page.evaluate(() => location.hash.split("/")[2]);
  await open(P.page, "#/family");
  await P.page.waitForSelector(".fam-child");
  assert.equal(await P.page.$$eval(".fam-child", (c) => c.length), 2);
  // A one-time code for Ahmed's tablet.
  await P.page.click(`[data-pair="${ahmedId}"]`);
  await P.page.waitForSelector("#kid-dlg-body .pair-code");
  const code = (await P.page.textContent("#kid-dlg-body .pair-code")).replace("-", "");
  assert.match(code, /^[A-Z2-9]{8}$/);
  await P.page.keyboard.press("Escape");

  // ── Ahmed's tablet: no account, just the code.
  const K = await device({ showModes: true,  mock, context: { viewport: { width: 820, height: 1180 } } });
  K.page.on("dialog", (d) => d.accept());
  await open(K.page, "#/modes");
  await K.page.click(".mode-kids");
  await K.page.waitForSelector("#fam-code");
  await K.page.fill("#fam-code", "WRONG123");
  await K.page.click("#fam-pair [type=submit]");
  await K.page.waitForFunction(() => /didn't work/.test(document.getElementById("fam-code-err").textContent));
  await K.page.fill("#fam-code", code.toLowerCase());
  await K.page.click("#fam-pair [type=submit]");
  await K.page.waitForSelector("#kid-newpin");
  await K.page.fill("#kid-np", "12");
  await K.page.fill("#kid-np2", "12");
  await K.page.press("#kid-np2", "Enter");
  assert.match(await K.page.textContent("#kid-np-err"), /4 to 8 digits/);
  await K.page.fill("#kid-np", "2468");
  await K.page.fill("#kid-np2", "2468");
  await K.page.press("#kid-np2", "Enter");
  await K.page.waitForFunction(() => location.hash === "#/kids" && /Ahmed/.test((document.getElementById("kids-h") || {}).textContent || ""));
  assert.equal(await K.page.isVisible(".sidenav"), false, "no app navigation in Kids Mode");
  assert.equal(await K.page.isVisible("#account-btn"), false);
  for (const h of ["#/account", "#/settings", "#/family", "#/modes"]) {
    await K.page.evaluate((x) => { location.hash = x; }, h);
    await K.page.waitForFunction(() => location.hash === "#/kids");
  }
  assert.deepEqual(await K.page.$$eval(".kid-tile span:nth-child(2)", (t) => t.map((x) => x.textContent)),
    ["Learn", "Read", "Listen", "Practice", "Explore", "Duas", "My progress"]);
  // Wudu: put the steps in order, then "I learned this!".
  await open(K.page, "#/kids/prayer/wudu");
  for (let i = 0; i < 8; i++) {
    await K.page.click(`[data-step="${i}"]`);
  }
  await K.page.click('[data-learned="prayer:wudu"]');
  // A quiz, all right.
  await open(K.page, "#/kids/quiz/prayer");
  const answers = [0, 1, 2, 0, 1, 1];
  for (const a of answers) {
    await K.page.click(`[data-a="${a}"]`);
    await K.page.click("#kz-next");
  }
  await K.page.waitForFunction(() => /You got 6 out of 6/.test(document.getElementById("kids-root").textContent));
  // A dua.
  await open(K.page, "#/kids/duas/before-eating");
  await K.page.click("#kd-hide");
  assert.equal(await K.page.getAttribute("#kd-hide", "aria-pressed"), "true");
  await K.page.click('[data-learned="duas:before-eating"]');
  await K.page.waitForFunction(() => !(SS.store.get("kids:queue:" + SS.modes.kidDevice().id) || []).length, null, { timeout: 8000 });
  await open(K.page, "#/kids/progress");
  await K.page.waitForSelector(".ach-list");
  const earned = await K.page.$$eval(".ach:not(.locked) span:nth-child(2)", (a) => a.map((x) => x.textContent));
  assert.deepEqual(earned.sort(), ["First Dua Learned", "First Quiz Completed", "Wudu Basics Completed"]);

  // The child's device can't reach parent or sibling data — the server refuses.
  const probe = await K.page.evaluate(async (mid) => {
    const c = await SS.account.client(), tok = SS.modes.kidDevice().token;
    const list = await c.rpc("family_children_list");
    const other = await c.rpc("family_child_detail", { p_child: mid });
    const mine = await c.rpc("kid_progress", { p_token: tok });
    return { list: !!list.error, other: !!other.error, mine: mine.data.child.name, items: mine.data.progress.length, parentId: "parent_id" in mine.data.child };
  }, maryamId);
  assert.deepEqual(probe, { list: true, other: true, mine: "Ahmed", items: 3, parentId: false });

  // The parent sees Ahmed's real progress — and nothing of it on Maryam.
  await open(P.page, "#/family/" + ahmedId);
  await P.page.waitForSelector(".ach-list");
  assert.equal(await P.page.$$eval(".ach:not(.locked)", (a) => a.length), 3);
  assert.match(await P.page.textContent("#fam-root"), /Prayer quiz 100%/);
  await open(P.page, "#/family/" + maryamId);
  await P.page.waitForSelector(".ach-list");
  assert.equal(await P.page.$$eval(".ach:not(.locked)", (a) => a.length), 0);
  assert.match(await P.page.textContent("#fam-root"), /Nothing yet/);

  // Maryam on the parent's own phone: the parent is signed out first; restrictions apply.
  await P.page.click("#fam-here1");
  await P.page.waitForSelector("#kid-here");
  await P.page.fill("#kid-hp", "1357");
  await P.page.fill("#kid-hp2", "1357");
  await P.page.press("#kid-hp2", "Enter");
  await P.page.waitForFunction(() => location.hash === "#/kids" && /Maryam/.test((document.getElementById("kids-h") || {}).textContent || ""));
  assert.equal(await P.page.evaluate(() => SS.account.signedIn() || !!localStorage.getItem("ss-auth")), false, "no parent session left on the device");
  assert.deepEqual(await P.page.$$eval(".kid-tile span:nth-child(2)", (t) => t.map((x) => x.textContent)), ["Read", "Duas", "My progress"]);
  await open(P.page, "#/kids/prayer/names");
  assert.match(await P.page.textContent("#kids-root"), /switched this off/);
  const forced = await P.page.evaluate(async () => {
    const c = await SS.account.client();
    const r = await c.rpc("kid_save", { p_token: SS.modes.kidDevice().token, p_items: [{ item: "prayer:names" }, { item: "duas:after-eating" }] });
    return r.data.rejected;
  });
  assert.deepEqual(forced, ["prayer:names"], "the server refuses progress in a switched-off section");
  // Leaving needs the grown-up PIN.
  await open(P.page, "#/kids");
  await P.page.click("#kid-grownups");
  await P.page.fill("#kid-pin", "0000");
  await P.page.press("#kid-pin", "Enter");
  await P.page.waitForFunction(() => /isn't right/.test(document.getElementById("kid-pin-err").textContent));
  await P.page.fill("#kid-pin", "1357");
  await P.page.press("#kid-pin", "Enter");
  await P.page.waitForSelector("#kid-leave");
  await P.page.click("#kid-leave");
  await P.page.waitForFunction(() => location.hash === "#/family" && !SS.modes.kidLocked());
  assert.equal(await P.page.evaluate(() => localStorage.getItem("salaamstreet:kids:device")), null);

  // The parent signs back in and removes Ahmed's tablet; the tablet drops out of Kids Mode.
  await emailSignIn(P.page, "parent@example.com");
  await P.page.waitForFunction(() => SS.account.signedIn());
  await open(P.page, "#/family/" + ahmedId);
  await P.page.waitForSelector("[data-revoke]");
  await P.page.click("[data-revoke]");
  await P.page.waitForFunction(() => /No devices yet/.test(document.getElementById("fam-root").textContent));
  // Next time the tablet opens SalaamStreet, the server refuses its token and Kids Mode closes on it.
  await K.page.reload();
  await K.page.waitForFunction(() => !SS.modes.kidLocked(), null, { timeout: 8000 });
  await K.page.waitForSelector("#kid-pair");
  assert.equal(await K.page.evaluate(() => Object.keys(localStorage).filter((k) => /kids:/.test(k)).length), 0, "nothing of Ahmed's left on the tablet");
  assert.deepEqual(P.page.errors, []);
  assert.deepEqual(K.page.errors, []);
  await P.context.close(); await K.context.close();
  await pg.close();
});

test("modes: no horizontal overflow on phone, tablet and desktop, in light and dark", async () => {
  const pg = await familyDb();
  const mock = createMock({ pg });
  for (const vp of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1440, height: 900 }]) {
    for (const theme of ["light", "dark"]) {
      const { page, context } = await device({ showModes: true,  mock, context: { viewport: vp }, settings: { location: CHICAGO, theme } });
      await modeApis(context);
      await page.evaluate(() => 0);
      for (const v of ["#/modes", "#/mode/travel", "#/mode/travel/guide", "#/mode/travel/checklist", "#/mode/hajj", "#/mode/hajj/count", "#/mode/mosque/find", "#/family", "#/kids", "#/msa"]) {
        await open(page, v);
        await page.waitForTimeout(150);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(over <= 0, `${v} overflows by ${over}px at ${vp.width}px (${theme})`);
        assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), theme);
        if (vp.width === 390 || vp.width === 1440) await shot(page, `modes-${v.replace(/[#/]+/g, "-").replace(/^-|-$/g, "")}-${vp.width}-${theme}`);
      }
      assert.deepEqual(page.errors, []);
      await context.close();
    }
  }
  await pg.close();
});

/* ═══════════ 2.11 NVHS MSA ═══════════ */
test("msa: a poster posts an announcement with a photo; members see it on the MSA page and Home (3.0.4: nobody else); nobody else can post", async () => {
  const pg = await familyDb();
  // The real list holds the MSA's own accounts (as hashes); the test adds one of its own the same way.
  await pg.query(`insert into public.msa_admins (email_hash) values (sha256(convert_to('poster@example.org', 'UTF8')))`);
  const mock = createMock({ pg });

  // ── A poster signs in, writes an announcement with a photo and puts it on everyone's Home.
  const A = await device({ mock });
  A.page.on("dialog", (d) => d.accept());
  await emailSignIn(A.page, "Poster@Example.org");
  await A.page.waitForFunction(() => SS.account.signedIn());
  await open(A.page, "#/msa");
  await A.page.waitForSelector("#msa-new:not([hidden])");
  assert.match(await A.page.textContent("#msa-list"), /No announcements right now/);
  await A.page.click("#msa-new");
  await A.page.waitForSelector("#msa-dialog[open] #msa-form");
  await A.page.click("#msa-f-go");
  assert.match(await A.page.textContent("#msa-f-err"), /Add a title/);
  await A.page.fill("#msa-f-title", "Bake sale this Friday");
  await A.page.fill("#msa-f-body", "After school in the cafeteria.\nAll proceeds go to charity: https://example.org/give.");
  await A.page.setInputFiles("#msa-f-file", path.join(ROOT, "icons", "icon-512.png"));
  await A.page.waitForSelector(".msa-pick-prev img");
  const src = await A.page.getAttribute(".msa-pick-prev img", "src");
  assert.match(src, /^data:image\/jpeg;base64,/, "the photo is re-drawn as a JPEG (no camera or location data)");
  await A.page.check("#msa-f-home");
  await A.page.click("#msa-f-go");
  await A.page.waitForFunction(() => !document.getElementById("msa-dialog").open);
  await A.page.waitForSelector(".msa-post .msa-img img");
  assert.equal(await A.page.textContent(".msa-post .msa-title"), "Bake sale this Friday");
  assert.equal(await A.page.getAttribute(".msa-text a", "href"), "https://example.org/give", "links work; the full stop isn't part of them");
  await shot(A.page, "msa-poster-390");

  // ── A member (here the poster) sees it on Home with its photo, and it opens on the MSA page.
  await open(A.page, "#/home");
  await A.page.waitForSelector("#msa-home:not([hidden]) .msa-home-title");
  assert.equal(await A.page.textContent(".msa-home-title"), "Bake sale this Friday");
  await A.page.waitForFunction(() => /url\("data:image\/jpeg/.test(document.querySelector(".msa-thumb").style.backgroundImage));
  await shot(A.page, "msa-home-390");
  await A.page.click(".msa-home-link");
  await A.page.waitForFunction(() => location.hash.indexOf("#/msa/") === 0);
  await A.page.waitForSelector(".msa-post.focus .msa-img img");

  // ── 3.0.4: a guest (no account) sees no announcement — not on Home, not on the MSA page — and how to join.
  const G = await device({ mock });
  await open(G.page, "#/home");
  await G.page.waitForTimeout(800);
  assert.equal(await G.page.isHidden("#msa-home"), true);
  await open(G.page, "#/msa");
  await G.page.waitForSelector("#msa-list .msa-locked");
  assert.doesNotMatch(await G.page.textContent("#msa-list"), /Bake sale/);
  assert.match(await G.page.textContent("#msa-list"), /Announcements are for NVHS MSA members/);
  assert.equal(await G.page.$("[data-edit]"), null);
  assert.equal(await G.page.isHidden("#msa-new"), true);
  assert.match(await G.page.textContent("#msa-member"), /Sign in with school email/);
  const personal = await G.page.textContent(".msa-personal");
  assert.match(personal, /ask Ibrahim Ahmed for the 6-digit meeting code/);
  assert.match(personal, /works for 10 minutes/);
  assert.equal(await G.page.getAttribute('.msa-contact a[href^="sms:"]', "href"), "sms:+14642433663");
  assert.match(await G.page.getAttribute('.msa-contact a[href^="mailto:"]', "href"), /^mailto:ibrahim\.asim\.contact@gmail\.com\?subject=/);
  await shot(G.page, "msa-guest-390");
  // Even asking the database directly gets nothing.
  assert.deepEqual(await G.page.evaluate(() => fetch(SS.CONFIG.supabaseUrl + "/rest/v1/rpc/msa_feed", { method: "POST", headers: { apikey: SS.CONFIG.supabaseAnonKey, "content-type": "application/json" }, body: "{}" }).then((r) => r.json())), []);
  // Hiding the Home card keeps it hidden (a member).
  await open(A.page, "#/home");
  await A.page.waitForSelector("#msa-home:not([hidden])");
  await A.page.click(".msa-home-x");
  await A.page.reload();
  await A.page.waitForFunction(() => !document.getElementById("boot"));
  await A.page.waitForTimeout(300);
  assert.equal(await A.page.isHidden("#msa-home"), true);

  // ── Someone signed in but not on the list: no buttons, and the database refuses them anyway.
  const O = await device({ mock });
  await emailSignIn(O.page, "student@example.com");
  await O.page.waitForFunction(() => SS.account.signedIn());
  await open(O.page, "#/msa");
  await O.page.waitForSelector("#msa-list .msa-locked");
  assert.doesNotMatch(await O.page.textContent("#msa-list"), /Bake sale/, "3.0.4: not a member, no announcements");
  assert.ok(await O.page.$(".msa-personal"), "how to join with a personal account");
  assert.equal(await O.page.isHidden("#msa-new"), true);
  const refused = await O.page.evaluate(() => SS.account.client().then((c) => c.rpc("msa_post_save", { p: { title: "Not allowed" } })).then((r) => r.error && r.error.message));
  assert.match(refused, /not an MSA poster/);

  // ── The poster edits (removes the photo, unpins from Home) and then deletes it.
  await open(A.page, "#/msa");
  await A.page.waitForSelector("[data-edit]");
  await A.page.click("[data-edit]");
  await A.page.waitForSelector("#msa-dialog[open] #msa-f-rm");
  await A.page.click("#msa-f-rm");
  await A.page.uncheck("#msa-f-home");
  await A.page.fill("#msa-f-title", "Bake sale moved to Monday");
  await A.page.click("#msa-f-go");
  await A.page.waitForFunction(() => /Bake sale moved to Monday/.test(document.getElementById("msa-list").textContent));
  assert.equal(await A.page.$(".msa-img"), null);
  await A.page.click("[data-del]");
  await A.page.waitForFunction(() => /No announcements right now/.test(document.getElementById("msa-list").textContent));

  assert.deepEqual(A.page.errors, []); assert.deepEqual(G.page.errors, []); assert.deepEqual(O.page.errors, []);
  await A.context.close(); await G.context.close(); await O.context.close();
  await pg.close();
});

test("msa membership: the live meeting code lets you in, a taken name is flagged for an in-person check, the approver decides; members-only posts reach members only", async () => {
  const pg = await familyDb();
  await pg.query(`insert into public.msa_admins (email_hash) values (sha256(convert_to('approver@example.org', 'UTF8')))`);
  const mock = createMock({ pg });
  // ── The approver: roster, a members-only post, and the live code.
  const A = await device({ mock });
  A.page.on("dialog", (d) => d.accept());
  await emailSignIn(A.page, "approver@example.org");
  await A.page.waitForFunction(() => SS.account.signedIn());
  await open(A.page, "#/msa");
  await A.page.waitForSelector("#msa-admin-btn:not([hidden])");
  assert.match(await A.page.textContent("#msa-member"), /You're an MSA admin/);
  await A.page.click("#msa-admin-btn");
  await A.page.waitForSelector("#msa-edit summary");
  await A.page.click("#msa-edit summary");
  await A.page.fill("#msa-roster-in", "Teachers\n* Sample Teacher\n\nClassmates\n124 students\nAmina Yusuf\nOmar Khan\n");
  await A.page.click("#msa-roster [type=submit]");
  await A.page.waitForFunction(() => /3 names on the roster/.test(document.getElementById("msa-roster-n").textContent));
  assert.equal(await A.page.inputValue("#msa-roster-in"), "Sample Teacher\nAmina Yusuf\nOmar Khan", "headings and counts are skipped");
  await A.page.click("#msa-code-wrap summary");
  await A.page.waitForFunction(() => /^\d{3} \d{3}$/.test(document.getElementById("msa-code").textContent));
  const code = (await A.page.textContent("#msa-code")).replace(/\D/g, "");
  // 3.0.4: when it changes, as a clock time on the ten minutes (e.g. 4:40), not a countdown.
  assert.match(await A.page.textContent("#msa-code-left"), /Current code until \d{1,2}:[0-5]0/);
  await shot(A.page, "msa-manage-390");
  await open(A.page, "#/msa");
  await A.page.waitForSelector("#msa-new:not([hidden])");
  await A.page.click("#msa-new");
  await A.page.waitForSelector("#msa-dialog[open] #msa-form");
  await A.page.fill("#msa-f-title", "Meeting moved to room 1234");
  assert.equal(await A.page.$("#msa-f-mem"), null, "3.0.4: every announcement is for members, so there's no switch");
  await A.page.click("#msa-f-go");
  await A.page.waitForSelector(".msa-post");

  // ── A guest sees no members-only post, and a join card.
  const G = await device({ mock });
  await open(G.page, "#/msa");
  await G.page.waitForSelector("#msa-list .msa-empty, #msa-list .msa-post");
  assert.doesNotMatch(await G.page.textContent("#msa-list"), /room 1234/);
  assert.match(await G.page.textContent("#msa-member"), /school email.*not \u201cContinue with Google\u201d/);

  // ── Amina is at the meeting: name + the code on the screen → in at once.
  const S1 = await device({ mock });
  await emailSignIn(S1.page, "amina@example.com");
  await S1.page.waitForFunction(() => SS.account.signedIn());
  await open(S1.page, "#/msa");
  await S1.page.waitForSelector("#msa-join");
  assert.doesNotMatch(await S1.page.textContent("#msa-list"), /room 1234/);
  await S1.page.fill("#msa-j-name", "Amina");
  await S1.page.click("#msa-j-go");
  assert.match(await S1.page.textContent("#msa-j-err"), /first and last name/);
  await S1.page.fill("#msa-j-name", "Amina Yusuf");
  await S1.page.fill("#msa-j-code", code === "000000" ? "111111" : "000000");
  await S1.page.click("#msa-j-go");
  await S1.page.waitForFunction(() => /wrong or has changed/.test(document.getElementById("msa-j-err").textContent));
  await S1.page.fill("#msa-j-code", code);
  await S1.page.click("#msa-j-go");
  await S1.page.waitForFunction(() => /You're a member · until/.test(document.getElementById("msa-member").textContent));
  await S1.page.waitForFunction(() => /room 1234/.test(document.getElementById("msa-list").textContent));

  // ── Someone else claims Amina's name — even with the code — and is told to come in person.
  const S2 = await device({ mock });
  await emailSignIn(S2.page, "notamina@example.com");
  await S2.page.waitForFunction(() => SS.account.signedIn());
  await open(S2.page, "#/msa");
  await S2.page.waitForSelector("#msa-join");
  await S2.page.fill("#msa-j-name", "amina yusuf");
  await S2.page.fill("#msa-j-code", code);
  await S2.page.click("#msa-j-go");
  await S2.page.waitForSelector(".msa-join.flagged");
  assert.match(await S2.page.textContent("#msa-member"), /Please see Ibrahim in person.*next MSA meeting/);
  assert.doesNotMatch(await S2.page.textContent("#msa-list"), /room 1234/);
  await shot(S2.page, "msa-flagged-390");

  // ── Omar sends a request without a code; it waits.
  const S3 = await device({ mock });
  await emailSignIn(S3.page, "omar@example.com");
  await S3.page.waitForFunction(() => SS.account.signedIn());
  await open(S3.page, "#/msa");
  await S3.page.waitForSelector("#msa-join");
  await S3.page.fill("#msa-j-name", "Omar Khan");
  await S3.page.click("#msa-j-go");
  await S3.page.waitForFunction(() => /Request sent/.test(document.getElementById("msa-member").textContent));

  // ── The approver: the flagged one first, with the roster check; approves Omar, denies the impostor.
  await open(A.page, "#/msa/manage");
  await A.page.waitForSelector("#msa-req .msa-person");
  const rows = await A.page.$$eval("#msa-req .msa-person", (r) => r.map((x) => x.textContent));
  assert.match(rows[0], /amina yusuf.*Flagged.*notamina@example.com.*On the roster.*Talk to both people in person/);
  assert.match(rows[1], /Omar Khan.*Waiting.*omar@example.com.*On the roster/);
  assert.match(await A.page.textContent("#msa-mem"), /Amina Yusuf.*meeting code/);
  await A.page.click('#msa-req .msa-person:nth-child(1) [data-act="approve"]');
  await A.page.waitForFunction(() => /already belongs to a member/.test(document.getElementById("toast").textContent));
  await A.page.click('#msa-req .msa-person:nth-child(1) [data-act="deny"]');
  await A.page.waitForFunction(() => !/notamina/.test(document.getElementById("msa-req").textContent), null, { timeout: 8000 });
  assert.match(await A.page.textContent("#msa-stats"), /1\s*members.*1\s*waiting.*1\/3\s*of the list joined/s);
  await A.page.click('#msa-req [data-act="approve"][data-name="Omar Khan"]');
  await A.page.waitForFunction(() => [...document.querySelectorAll("#msa-mem .msa-row.in")].some((r) => /Omar Khan/.test(r.textContent)));
  await A.page.fill("#msa-find", "omar");
  assert.equal(await A.page.$$eval("#msa-mem .msa-row", (r) => r.length), 1);
  await reopen(S3.page, "#/msa");
  await S3.page.waitForFunction(() => /room 1234/.test(document.getElementById("msa-list").textContent));
  assert.match(await S3.page.textContent("#msa-member"), /You're a member/);
  // Members can't open the approver's page.
  await open(S3.page, "#/msa/manage");
  await S3.page.waitForFunction(() => /Only MSA admins can open this page/.test(document.getElementById("msa-manage").textContent));
  for (const P of [A, G, S1, S2, S3]) { assert.deepEqual(P.page.errors, []); await P.context.close(); }
  await pg.close();
});

test("msa school accounts: sign in with the school email (not Google) and you're accepted automatically", async () => {
  const pg = await familyDb();
  await pg.query(`insert into public.msa_admins (email_hash) values (sha256(convert_to('approver@example.org', 'UTF8')))`);
  await pg.query(`insert into public.msa_roster (name_key, name, keys) values ('amina yusuf', 'Amina Yusuf', public.msa_email_keys('Amina Yusuf'))`);
  const mock = createMock({ pg });
  const P = await device({ mock });
  await emailSignIn(P.page, "approver@example.org");
  await P.page.waitForFunction(() => SS.account.signedIn());
  await open(P.page, "#/msa");
  await P.page.waitForSelector("#msa-new:not([hidden])");
  await P.page.click("#msa-new");
  await P.page.waitForSelector("#msa-dialog[open] #msa-form");
  await P.page.fill("#msa-f-title", "Members: Friday in room 1234");
  await P.page.click("#msa-f-go");
  await P.page.waitForSelector(".msa-post");

  // A student who signed in with a personal account is told to switch.
  const S = await device({ mock });
  await emailSignIn(S.page, "amina.personal@example.com");
  await S.page.waitForFunction(() => SS.account.signedIn());
  await open(S.page, "#/msa");
  await S.page.waitForSelector(".msa-school");
  const card = await S.page.textContent(".msa-school");
  assert.match(card, /signed in as amina\.personal@example\.com/);
  assert.match(card, /@k12\.ipsd\.org/);
  assert.match(card, /not \u201cContinue with Google\u201d/);
  await shot(S.page, "msa-school-390");
  // One tap: signed out, straight to "email me a code" — no Google button in the way.
  await S.page.click("#msa-school-go");
  await S.page.waitForSelector("#acct-dialog[open] #acct-input");
  assert.equal(await S.page.$("#acct-dialog[open] [data-method=google]"), null);
  await S.page.fill("#acct-input", "aminayus4821@k12.ipsd.org");
  await S.page.click("#acct-submit");
  await S.page.waitForSelector("#acct-input.acct-code");
  await S.page.fill("#acct-input", "123456");
  await S.page.click("#acct-submit");
  await S.page.waitForFunction(() => /You're a member · until/.test(document.getElementById("msa-member").textContent), null, { timeout: 15000 });
  await S.page.waitForFunction(() => /room 1234/.test(document.getElementById("msa-list").textContent));
  assert.deepEqual(S.page.errors, []);
  await P.context.close(); await S.context.close();
  await pg.close();
});

test("msa admins (2.11.8): add a student by email, approve everyone on the list at once, download the list, add and remove admins", async () => {
  const pg = await familyDb();
  await pg.query(`insert into public.msa_admins (email_hash) values (sha256(convert_to('approver@example.org', 'UTF8')))`);
  await pg.query(`insert into public.msa_roster (name_key, name, keys) values ('omar khan', 'Omar Khan', public.msa_email_keys('Omar Khan'))`);
  const mock = createMock({ pg });
  const A = await device({ mock });
  A.page.on("dialog", (d) => d.accept());
  await emailSignIn(A.page, "approver@example.org");
  await A.page.waitForFunction(() => SS.account.signedIn());
  await open(A.page, "#/msa/manage");
  await A.page.waitForSelector("#msa-add");
  // The admin list: the two owners (not signed in yet here) and you.
  await A.page.waitForSelector("#msa-adm .msa-row");
  const adm = await A.page.textContent("#msa-adm");
  assert.match(adm, /approver@example\.org.*You/);
  assert.equal((adm.match(/Owner/g) || []).length, 2);
  // Add a student with the email they'll sign in with.
  await A.page.click("#msa-add-go");
  assert.match(await A.page.textContent("#msa-add-err"), /first and last name/);
  await A.page.fill("#msa-add-name", "Yusuf  Ahmed");
  await A.page.fill("#msa-add-email", "yusuf@example.com");
  await A.page.click("#msa-add-go");
  await A.page.waitForFunction(() => /Yusuf Ahmed.*Joins with yusuf@example\.com/.test(document.getElementById("msa-mem").textContent));
  await A.page.click('[data-filter="joined"]');
  assert.doesNotMatch(await A.page.textContent("#msa-mem"), /Yusuf/);
  await A.page.click('[data-filter="notyet"]');
  assert.match(await A.page.textContent("#msa-mem"), /Yusuf Ahmed/);
  assert.match(await A.page.textContent("#msa-filter"), /All\s*2.*Joined\s*0.*Not yet\s*2/s);
  // Yusuf signs in with that email: he's a member, no code.
  const Y = await device({ mock });
  await emailSignIn(Y.page, "yusuf@example.com");
  await Y.page.waitForFunction(() => SS.account.signedIn());
  await open(Y.page, "#/msa");
  await Y.page.waitForFunction(() => /You're a member · until/.test(document.getElementById("msa-member").textContent));
  // Omar asks without a code; he's on the list, so "Approve 1 on the list" does it in one tap.
  const O = await device({ mock });
  await emailSignIn(O.page, "omar@example.com");
  await O.page.waitForFunction(() => SS.account.signedIn());
  await open(O.page, "#/msa");
  await O.page.waitForSelector("#msa-join");
  await O.page.fill("#msa-j-name", "Omar Khan");
  await O.page.click("#msa-j-go");
  await O.page.waitForFunction(() => /Request sent/.test(document.getElementById("msa-member").textContent));
  await reopen(A.page, "#/msa/manage");
  await A.page.waitForSelector("#msa-q-approve:not([hidden])");
  assert.match(await A.page.textContent("#msa-q-approve"), /Approve 1 on the list/);
  await A.page.click("#msa-q-approve");
  await A.page.waitForSelector("#msa-q-approve", { state: "hidden" });
  await A.page.waitForFunction(() => /2\/2\s*of the list joined.*2\s*joined this week/s.test(document.getElementById("msa-stats").textContent));
  await shot(A.page, "msa-manage-admins-390");
  // Download the list as a spreadsheet.
  const [dl] = await Promise.all([A.page.waitForEvent("download"), A.page.click("#msa-q-csv")]);
  const csv = fs.readFileSync(await dl.path(), "utf8");
  assert.match(csv, /^﻿Name,Status,How,Email,Joined/);
  assert.match(csv, /Yusuf Ahmed,member,approver,yusuf@example\.com/);
  assert.match(csv, /Omar Khan,member,approver,omar@example\.com/);
  // Add an admin: they can post and manage; then remove them.
  await A.page.fill("#msa-adm-email", "Exec@Example.org");
  await A.page.click("#msa-adm-go");
  await A.page.waitForFunction(() => /exec@example\.org.*added by approver@example\.org/.test(document.getElementById("msa-adm").textContent));
  const E = await device({ mock });
  await emailSignIn(E.page, "exec@example.org");
  await E.page.waitForFunction(() => SS.account.signedIn());
  await open(E.page, "#/msa");
  await E.page.waitForSelector("#msa-new:not([hidden])");
  await E.page.waitForSelector("#msa-admin-btn:not([hidden])");
  await A.page.click('#msa-adm [data-email="exec@example.org"]');
  await A.page.waitForFunction(() => !/exec@example\.org/.test(document.getElementById("msa-adm").textContent));
  await reopen(E.page, "#/msa");
  await E.page.waitForSelector(".msa-join-form, .msa-school");
  assert.equal(await E.page.isHidden("#msa-new"), true, "no longer an admin: no posting");
  // Take Yusuf off the list: his membership ends.
  await A.page.click('[data-filter="all"]');
  await A.page.click('#msa-mem [data-act="remove"][data-name="Yusuf Ahmed"]');
  await A.page.waitForFunction(() => [...document.querySelectorAll("#msa-mem .msa-row")].some((r) => /Yusuf Ahmed/.test(r.textContent) && !r.classList.contains("in")));
  await A.page.click('#msa-mem [data-act="unlist"][data-name="Yusuf Ahmed"]');
  await A.page.waitForFunction(() => !/Yusuf/.test(document.getElementById("msa-mem").textContent));
  for (const P of [A, Y, O, E]) { assert.deepEqual(P.page.errors, []); await P.context.close(); }
  await pg.close();
});

test("google sign-in always asks which account to use", async () => {
  const mock = createMock();
  const { page, context } = await device({ mock });
  let url = "";
  await context.route(/accounts\.google\.com|\/auth\/v1\/authorize/, (route) => { url = route.request().url(); return route.fulfill({ status: 200, body: "ok" }); });
  await open(page, "#/account");
  await page.click("#ac-signin");
  await page.waitForSelector('#acct-dialog[open] [data-method="google"]');
  await page.click('[data-method="google"]');
  await page.waitForFunction(() => true);
  for (let i = 0; i < 50 && !url; i++) await page.waitForTimeout(100);
  assert.match(url, /prompt=select_account/);
  await context.close();
});

/* ═══════════ AI Testing Lab (private) ═══════════
   The page talks to the REAL ai-lab server code (core.js, with its Postgres
   tables in PGlite) through the Supabase mock; only Gemini is a stand-in. */
test("ai lab + SalaamStreet AI: the admin's Lab, everyone else's #/ai with its allowance and waiting list", async () => {
  const crypto = require("crypto");
  const { aiDb, pgStore, fakeGemini } = require("./helpers/ai-lab-store");
  const { createHandler } = await import(path.join(ROOT, "backend/functions/ai-lab/core.js"));
  const KEY = "AIzaE2E-fake-key-for-tests-0000000000";
  const mock = createMock();
  const pg = await aiDb(), g = fakeGemini();
  const env = { GEMINI_API_KEY: KEY, AI_ALLOWED_ORIGINS: base.replace(/\/$/, ""), AI_TIMEOUT_MS: "1500", AI_RETRY_PAUSE_MS: "1",
    AI_ADMIN_EMAIL_SHA256: crypto.createHash("sha256").update("google-user@example.com").digest("hex") };
  mock.functions["ai-lab"] = createHandler({ env: (k) => env[k], fetch: g.fetch, store: pgStore(pg, (t) => mock.userForToken(t)), log: { warn() {} } });

  const A = await device({ mock });
  await A.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base.replace(/\/$/, "") });
  const toGoogle = [];
  A.page.on("request", (r) => { if (/generativelanguage\.googleapis\.com/.test(r.url())) toGoogle.push(r.url()); });
  A.page.on("dialog", (d) => d.accept());
  await open(A.page, "#/home");
  assert.equal(await A.page.$$eval('a[href="#/lab"]', (a) => a.length), 0, "not linked from any menu");
  assert.equal(await A.page.evaluate(() => !!window.SS.aiPage), false, "its script isn't loaded on other pages");
  assert.ok(await A.page.$$eval('a[href="#/ai"]', (a) => a.length) >= 2, "SalaamStreet AI is in the menus");
  await A.page.evaluate(() => { location.hash = "#/lab"; });
  await A.page.waitForSelector("#lab-signin");
  await A.page.click("#lab-signin");
  await A.page.click('#acct-dialog[open] [data-method="google"]');
  await A.page.waitForFunction(() => window.SS && SS.account && SS.account.signedIn(), null, { timeout: 10000 });
  if (!/#\/lab/.test(A.page.url())) await A.page.evaluate(() => { location.hash = "#/lab"; });
  await A.page.waitForSelector("#lab-app:not([hidden])", { timeout: 10000 });
  assert.match(await A.page.textContent("#lab-badges"), /AI requests on.*Gemini key set.*Model: gemini-3\.5-flash-lite/);
  assert.match(await A.page.textContent("#lab-stats"), /0 \/ 1,000/);
  assert.match(await A.page.textContent("#lab-badges"), /Open to everyone/);
  assert.match(await A.page.textContent("#lab-stats"), /Helpful · 7 days\s*No ratings yet/);
  assert.equal(await A.page.title(), "AI Testing Lab — SalaamStreet");
  await A.page.waitForFunction(() => /Accounts/.test(document.getElementById("lab-app-stats").textContent));

  // A real conversation turn: Enter sends, the reply shows with tokens and cost.
  await A.page.fill("#lab-input", "What are the pillars of Islam?");
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForSelector(".lab-msg.ai .lab-bubble:not(.lab-typing)");
  assert.equal(await A.page.textContent(".lab-msg.me .lab-bubble"), "What are the pillars of Islam?");
  assert.equal(await A.page.textContent(".lab-msg.ai .lab-bubble"), "Test reply to: What are the pillars of Islam?");
  assert.match(await A.page.textContent(".lab-msg.ai .lab-meta"), /gemini-3\.5-flash-lite · 1,300 tokens · ~\$0\.001\d if paid/);
  await A.page.waitForFunction(() => /1 \/ 1,000/.test(document.getElementById("lab-stats").textContent));
  // The second turn carries the history.
  await A.page.fill("#lab-input", "And the first one?");
  await A.page.click("#lab-send");
  await A.page.waitForFunction(() => document.querySelectorAll(".lab-msg.ai .lab-bubble:not(.lab-typing)").length === 2);
  assert.deepEqual(g.calls[1].body.contents.map((c) => c.role), ["user", "model", "user"]);
  assert.match(await A.page.textContent("#lab-session"), /2 requests · 2,600 tokens/);
  await A.page.click('.lab-msg.ai [data-copy="1"]');
  await A.page.waitForFunction(() => navigator.clipboard.readText().then((t) => t === "Test reply to: What are the pillars of Islam?"));

  // Slash commands: /help answers on the page; /bookmarks sends a ready-made prompt plus the app data.
  await A.page.evaluate(() => SS.store.set("quran:bookmarks", { "2:255": { at: Date.now(), note: "Ayat al-Kursi", folder: "Protection" } }));
  await A.page.fill("#lab-input", "/help");
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForSelector(".lab-local .lab-bubble");
  assert.match(await A.page.textContent(".lab-local:last-child .lab-bubble"), /\/bookmarks .*\n.*\/ayah 2:255/s);
  assert.equal(g.calls.filter((c) => /generateContent/.test(c.url)).length, 2, "/help never reaches Gemini");
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  await A.page.click('#lab-cmds [data-cmd="bookmarks"]');
  await A.page.waitForFunction(() => document.querySelectorAll(".lab-msg.ai:not(.lab-local) .lab-bubble:not(.lab-typing)").length === 3);
  const bmCall = g.calls[g.calls.length - 1];
  assert.match(bmCall.body.contents.slice(-1)[0].parts[0].text, /my bookmarked ayahs/);
  assert.equal(bmCall.body.contents.length, 5, "local /help turns aren't sent");
  assert.match(bmCall.body.systemInstruction.parts[1].text, /"ref":"Al-Baqarah 2:255","note":"Ayat al-Kursi","folder":"Protection"/);
  assert.equal(await A.page.$$eval(".lab-msg.me .lab-bubble", (b) => b[b.length - 1].textContent), "/bookmarks");
  // With app data off, data commands explain why they can't run, and nothing is sent.
  await A.page.uncheck("#lab-usedata");
  await A.page.fill("#lab-input", "/progress");
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForFunction(() => /I can.t do \/progress right now because .Use my app data. is turned off/.test(
    [...document.querySelectorAll(".lab-local .lab-bubble")].pop().textContent));
  assert.equal(g.calls.filter((c) => /generateContent/.test(c.url)).length, 3, "nothing sent");
  await A.page.check("#lab-usedata");
  await A.page.fill("#lab-input", "");
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");

  // Connection test.
  await A.page.click("#lab-test");
  await A.page.waitForFunction(() => /Connected\. gemini-3\.5-flash-lite \(Fake Gemini\)/.test(document.getElementById("lab-test-out").textContent));

  // Google's quota error: a clear message, and the question comes back to send again.
  g.next = { status: 429, json: { error: { message: "Quota exceeded", status: "RESOURCE_EXHAUSTED" } } };
  await A.page.fill("#lab-input", "Explain tafsir of Al-Fatiha");
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForSelector("#lab-err:not([hidden])");
  assert.match(await A.page.textContent("#lab-err"), /quota/i);
  assert.equal(await A.page.inputValue("#lab-input"), "Explain tafsir of Al-Fatiha");
  assert.equal(await A.page.$$eval(".lab-msg.me", (m) => m.length), 5, "including the /progress that explained itself");
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'"); // past the per-minute limit

  // The server can't be reached.
  mock.state.offlineContexts.add(A.mockId);
  await A.page.click("#lab-send");
  await A.page.waitForFunction(() => /Couldn.t reach the AI server|offline/.test(document.getElementById("lab-err").textContent));
  mock.state.offlineContexts.delete(A.mockId);

  // Emergency switch: off stops requests on the server; on again works.
  await A.page.click("#lab-settings summary");
  await A.page.uncheck("#lab-enabled");
  await A.page.waitForFunction(() => /Off \(emergency switch\)/.test(document.getElementById("lab-badges").textContent));
  assert.equal(await A.page.isDisabled("#lab-send"), true);
  assert.equal((await pg.query("select enabled from public.ai_settings")).rows[0].enabled, false);
  await A.page.check("#lab-enabled");
  await A.page.waitForFunction(() => /AI requests on/.test(document.getElementById("lab-badges").textContent));

  // Settings: a new model and daily limit are saved on the server.
  await A.page.fill("#lab-s-model", "gemini-3.8-flash");
  await A.page.fill("#lab-s-daily_limit", "10");
  await A.page.click("#lab-set-form button[type=submit]");
  await A.page.waitForFunction(() => /Model: gemini-3\.8-flash/.test(document.getElementById("lab-badges").textContent));
  assert.match(await A.page.textContent("#lab-stats"), /\/ 10/);

  // Phone and desktop: nothing wider than the screen.
  const fits = () => A.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.equal(await fits(), true, "phone");
  await shot(A.page, "ai-lab-390");
  await A.page.setViewportSize({ width: 1280, height: 900 });
  assert.equal(await fits(), true, "desktop");
  await shot(A.page, "ai-lab-1280");

  // New conversation clears this page's memory.
  await A.page.click("#lab-new");
  await A.page.waitForSelector(".lab-empty");
  assert.equal(await A.page.$$eval(".lab-msg", (m) => m.length), 0);

  // The key never reaches the browser, and the browser never calls Google.
  assert.ok((await A.page.content()).indexOf(KEY) === -1);
  assert.deepEqual(toGoogle, []);
  assert.deepEqual(A.page.errors, []);

  // Another account (Apple here) can't use the Lab, whatever the page does…
  const B = await device({ mock });
  await open(B.page, "#/account");
  await B.page.click("#ac-signin");
  await B.page.click('#acct-dialog[open] [data-method="apple"]');
  await B.page.waitForFunction(() => window.SS && SS.account && SS.account.signedIn(), null, { timeout: 10000 });
  await B.page.evaluate(() => { location.hash = "#/lab"; });
  await B.page.waitForFunction(() => /can.t use the AI Testing Lab/.test((document.getElementById("lab-gate") || {}).textContent || ""));
  assert.equal(await B.page.isHidden("#lab-app"), true);
  // Even calling the server directly with this account's own session gets nothing from the Lab.
  const direct = await B.page.evaluate(() => SS.account.client().then((c) => c.auth.getSession()).then((r) =>
    fetch(SS.CONFIG.supabaseUrl + "/functions/v1/ai-lab", { method: "POST", headers: { authorization: "Bearer " + r.data.session.access_token, "content-type": "application/json" },
      body: JSON.stringify({ action: "status" }) }).then((x) => x.status)));
  assert.equal(direct, 403);
  assert.equal(g.calls.length, 5, "two chats, /bookmarks, the quota-error try and one connection test reached Gemini; nothing from the other account");

  // …but, like everyone with an account, it can use SalaamStreet AI at #/ai.
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  await pg.query("update public.ai_settings set user_daily_limit = 5, minute_limit = 1");
  await B.page.evaluate(() => { location.hash = "#/ai"; });
  // First the AI Terms: the rules (with the off-topic warning) must be accepted before asking anything.
  await B.page.waitForSelector("#ai-terms-go");
  assert.equal(await B.page.isHidden("#lab-app"), true);
  assert.match(await B.page.textContent(".ai-terms"), /third off-topic question within 30 days pauses SalaamStreet AI for you for 7 days/);
  assert.equal(await B.page.isDisabled("#ai-terms-go"), true, "can't continue without ticking the box");
  assert.equal(await B.page.getAttribute('.ai-terms a[href="terms/"]', "target"), "_blank");
  await shot(B.page, "ai-terms-390");
  await B.page.check("#ai-terms-ok");
  await B.page.click("#ai-terms-go");
  await B.page.waitForSelector("#lab-app:not([hidden]) #ai-quota");
  assert.equal((await pg.query("select count(*)::int as n from public.ai_members where terms_accepted_at is not null")).rows[0].n, 1, "acceptance recorded");
  assert.match(await B.page.textContent("#ai-rule"), /Islamic and SalaamStreet questions only.*pauses SalaamStreet AI for you for 7 days/);
  assert.equal(await B.page.title(), "SalaamStreet AI — SalaamStreet");
  assert.equal((await B.page.textContent("#lab-h")).trim(), "SalaamStreet AI", "out of beta: no badge");
  assert.match(await B.page.textContent("#ai-quota"), /5 of 5 questions left today/);
  assert.equal(await B.page.$$eval("#lab-settings, #lab-badges, #lab-app-stats", (e) => e.length), 0, "none of the Lab's admin tools");
  await B.page.fill("#lab-input", "What is Laylat al-Qadr?");
  await B.page.press("#lab-input", "Enter");
  await B.page.waitForSelector(".lab-msg.ai:not(.lab-wait) .lab-bubble:not(.lab-typing)");
  assert.equal(await B.page.textContent(".lab-msg.ai .lab-bubble"), "Test reply to: What is Laylat al-Qadr?");
  assert.equal(await B.page.textContent(".lab-msg.ai .lab-meta span"), "", "no tokens or costs for everyone else");
  await B.page.waitForFunction(() => /4 of 5 questions left/.test(document.getElementById("ai-quota").textContent));

  // Busy (one request a minute here): the next question waits in line, then goes by itself.
  await B.page.fill("#lab-input", "And which nights is it sought in?");
  await B.page.press("#lab-input", "Enter");
  await B.page.waitForSelector(".lab-wait");
  assert.match(await B.page.textContent(".lab-wait"), /You.re number 1 in line/);
  assert.equal(await B.page.isDisabled("#lab-send"), true);
  assert.equal((await pg.query("select count(*)::int as n from public.ai_queue")).rows[0].n, 1);
  // "Leave the line" gives the question back and the place up…
  await B.page.click(".lab-wait [data-leave]");
  await B.page.waitForFunction(() => !document.querySelector(".lab-wait"));
  assert.equal(await B.page.inputValue("#lab-input"), "And which nights is it sought in?");
  await B.page.waitForFunction(() => /You left the line/.test(document.getElementById("lab-err").textContent));
  // …and asking again rejoins; once there's room it's answered without doing anything.
  await B.page.press("#lab-input", "Enter");
  await B.page.waitForSelector(".lab-wait");
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  await B.page.waitForFunction(() => document.querySelectorAll(".lab-msg.ai:not(.lab-wait) .lab-bubble:not(.lab-typing)").length === 2, null, { timeout: 15000 });
  assert.equal(await B.page.$$eval(".lab-msg.ai .lab-bubble", (b) => b[1].textContent), "Test reply to: And which nights is it sought in?");
  assert.equal(await B.page.$$eval(".lab-msg.me", (m) => m.length), 2, "the question is shown once");
  assert.equal((await pg.query("select count(*)::int as n from public.ai_queue")).rows[0].n, 0);
  await B.page.waitForFunction(() => /3 of 5 questions left/.test(document.getElementById("ai-quota").textContent));

  // Google has a hiccup twice in a row: a plain message and "Try again", which then works.
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  await pg.query("update public.ai_settings set user_daily_limit = 20, daily_limit = 100"); // room for the rest of this test
  g.next = [{ status: 503, json: { error: { message: "overloaded" } } }, { status: 503, json: { error: { message: "overloaded" } } }];
  await B.page.fill("#lab-input", "What is sadaqah?");
  await B.page.press("#lab-input", "Enter");
  await B.page.waitForSelector("#lab-again:not([hidden])");
  assert.match(await B.page.textContent("#lab-err"), /couldn.t get an answer just now/);
  assert.doesNotMatch(await B.page.textContent("#lab-err"), /Google said|overloaded|HTTP/);
  assert.equal(await B.page.inputValue("#lab-input"), "What is sadaqah?");
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  await B.page.click("#lab-again");
  await B.page.waitForFunction(() => /Test reply to: What is sadaqah\?/.test(document.getElementById("lab-log").textContent));
  assert.equal(await B.page.isHidden("#lab-again"), true);

  // Off-topic: the reply comes with a stern warning, and the notice shows the count.
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  await B.page.fill("#lab-input", "Who won the football last night?");
  await B.page.press("#lab-input", "Enter");
  await B.page.waitForSelector(".lab-warn");
  assert.match(await B.page.textContent(".lab-warn"), /Warning 1 of 3: .*2 more and your access will be paused for 7 days/);
  assert.doesNotMatch(await B.page.textContent("#lab-log"), /OFF_TOPIC/);
  await B.page.waitForFunction(() => /You have 1 of 3 warnings/.test(document.getElementById("ai-rule").textContent));
  assert.equal(await B.page.$$eval("#ai-rule.on", (e) => e.length), 1);

  // App data off: the server is told, so the assistant can explain why it can't see their data.
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  await B.page.uncheck("#lab-usedata");
  await B.page.fill("#lab-input", "What have I bookmarked?");
  await B.page.press("#lab-input", "Enter");
  await B.page.waitForFunction(() => document.querySelectorAll(".lab-msg.ai:not(.lab-wait):not(.lab-warn) .lab-bubble:not(.lab-typing)").length === 5);
  assert.match(g.calls[g.calls.length - 1].body.systemInstruction.parts[1].text, /switched OFF "Use my app data"/);

  // Stop: a slow answer can be abandoned; the question goes back in the box.
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  g.next = ["hang", "hang"];
  await B.page.fill("#lab-input", "A slow one");
  await B.page.press("#lab-input", "Enter");
  await B.page.waitForSelector(".lab-pending [data-stop]");
  await B.page.click(".lab-pending [data-stop]");
  await B.page.waitForFunction(() => !document.querySelector(".lab-pending"));
  assert.equal(await B.page.inputValue("#lab-input"), "A slow one");
  assert.equal(await B.page.isDisabled("#lab-send"), false);
  await B.page.fill("#lab-input", "");

  // A third strike pauses access: the page says until when, and sending is off.
  await pg.query("update public.ai_members set strikes = 2, last_strike_at = now()");
  await pg.query("update public.ai_usage set at = at - interval '2 minutes'");
  await B.page.fill("#lab-input", "football again");
  await B.page.press("#lab-input", "Enter");
  await B.page.waitForFunction(() => /Your access to SalaamStreet AI is paused because you asked 3 off-topic questions/.test(document.getElementById("lab-err").textContent));
  assert.equal(await B.page.isDisabled("#lab-send"), true);
  assert.equal(await B.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "fits a phone");
  await shot(B.page, "ai-beta-390");
  assert.deepEqual(B.page.errors, []);
  await A.context.close(); await B.context.close();
  await pg.close();
});

/* SalaamStreet AI 3.0: answers built on the app's own Qur'an, tafsir and hadith, and the extras around them. */
test("SalaamStreet AI 3.0: verified text from the app, ayah links, follow-ups, ratings, read aloud, save, command completion and the tafsir sheet's link", async () => {
  const { aiDb, pgStore, fakeGemini } = require("./helpers/ai-lab-store");
  const { createHandler } = await import(path.join(ROOT, "backend/functions/ai-lab/core.js"));
  const mock = createMock();
  const pg = await aiDb(), g = fakeGemini();
  const env = { GEMINI_API_KEY: "AIzaE2E-fake-key-for-tests-0000000000", AI_ALLOWED_ORIGINS: base.replace(/\/$/, ""), AI_TIMEOUT_MS: "1500", AI_RETRY_PAUSE_MS: "1" };
  mock.functions["ai-lab"] = createHandler({ env: (k) => env[k], fetch: g.fetch, store: pgStore(pg, (t) => mock.userForToken(t)), log: { warn() {} } });
  const tick = () => pg.query("update public.ai_usage set at = at - interval '2 minutes'"); // past the per-person minute limit
  const chats = () => g.calls.filter((c) => /generateContent/.test(c.url));
  const lastAi = (sel) => `.lab-msg.ai:not(.lab-local):not(.lab-warn):last-of-type ${sel || ""}`;
  const answers = () => A.page.$$eval(".lab-msg.ai:not(.lab-local):not(.lab-warn) > .lab-bubble", (b) => b.length);

  const A = await device({ mock });
  // The browser's own voice, replaced by a stand-in so the test can see what would be read.
  await A.context.addInitScript(() => {
    window.__spoken = [];
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak(u) { window.__spoken.push(u.text); }, cancel() { window.__spoken.push("(stop)"); } } });
  });
  await open(A.page, "#/account");
  await A.page.click("#ac-signin");
  await A.page.click('#acct-dialog[open] [data-method="apple"]');
  await A.page.waitForFunction(() => window.SS && SS.account && SS.account.signedIn(), null, { timeout: 10000 });

  // The tafsir sheet offers "Ask SalaamStreet AI about this ayah": it opens #/ai with /tafsir in the box, sending nothing.
  await A.page.evaluate(() => { location.hash = "#/surah/112"; });
  await A.page.waitForSelector("#ayah-1 [data-tafsir]");
  await A.page.click("#ayah-1 [data-tafsir]");
  await A.page.waitForSelector("#tafsir-dialog[open] #tafsir-ai:not([hidden])");
  assert.equal(await A.page.getAttribute("#tafsir-ai", "href"), "#/ai/ask/%2Ftafsir%20112%3A1");
  await A.page.click("#tafsir-ai");
  await A.page.waitForSelector("#ai-terms-go");
  assert.equal(await A.page.isVisible("#tafsir-dialog"), false, "the sheet closes");
  await A.page.check("#ai-terms-ok");
  await A.page.click("#ai-terms-go");
  await A.page.waitForSelector("#lab-app:not([hidden]) #ai-quota");
  assert.equal(await A.page.inputValue("#lab-input"), "/tafsir 112:1");
  assert.match(A.page.url(), /#\/ai$/, "the link's text isn't left in the address");
  assert.equal(chats().length, 0);
  assert.equal(await A.page.isDisabled("#ai-save"), true, "nothing to save yet");

  // /tafsir sends Ibn Kathir's text and the ayah from the app, as verified text beside (not inside) the question.
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForFunction(() => document.querySelectorAll(".lab-msg.ai:not(.lab-local) > .lab-bubble:not(.lab-typing)").length === 1);
  let call = chats().pop();
  const verified = call.body.systemInstruction.parts.find((p) => /^Verified text from the app follows/.test(p.text));
  assert.ok(verified, "sent as verified text");
  assert.match(verified.text, /\[Al-Ikhlas 112:1\]\nآية\nIn the name of Allah/);
  assert.match(verified.text, /\[Tafsir Ibn Kathir \(abridged\) on Al-Ikhlas 112:1\]\nCommentary for 112:1/);
  assert.match(call.body.contents[0].parts[0].text, /^Al-Ikhlas 112:1\. Using Ibn Kathir's tafsir from the app/);
  assert.doesNotMatch(call.body.contents[0].parts[0].text, /Commentary for/, "the person's own message limit isn't used up");
  assert.equal(await A.page.textContent(".lab-msg.me .lab-bubble"), "/tafsir 112:1");
  assert.match(await A.page.textContent(lastAi(".ai-src summary")), /Verified text from the app · 2/);
  await A.page.click(lastAi(".ai-src summary"));
  assert.equal(await A.page.getAttribute(lastAi(".ai-src-open"), "href"), "#/surah/112/1");
  assert.match(await A.page.textContent(lastAi(".ai-src")), /Commentary for 112:1/);
  // Ayah references in the answer link to the Qur'an.
  assert.equal(await A.page.getAttribute(lastAi(".lab-bubble a.ai-ref"), "href"), "#/surah/112/1");

  // A plain question that mentions an ayah carries its text; a time ("at 5:30") is left alone. Earlier sources stay with the conversation.
  await tick();
  await A.page.fill("#lab-input", "What does 2:255 teach? I read it at 5:30 after Fajr");
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForFunction(() => document.querySelectorAll(".lab-msg.ai:not(.lab-local) > .lab-bubble:not(.lab-typing)").length === 2);
  call = chats().pop();
  const v2 = call.body.systemInstruction.parts.find((p) => /^Verified text from the app follows/.test(p.text)).text;
  assert.match(v2, /\[Al-Baqarah 2:255\]/);
  assert.match(v2, /\[Tafsir Ibn Kathir \(abridged\) on Al-Ikhlas 112:1\]/, "the earlier tafsir still goes with follow-ups");
  assert.doesNotMatch(v2, /5:30/);
  assert.equal(call.body.contents.slice(-1)[0].parts[0].text, "What does 2:255 teach? I read it at 5:30 after Fajr");
  assert.match(await A.page.textContent(lastAi(".ai-src summary")), /· 1/);
  assert.deepEqual(await A.page.$$eval(lastAi(".lab-bubble a.ai-ref"), (a) => a.map((x) => x.textContent + " " + x.getAttribute("href"))), ["2:255 #/surah/2/255"]);

  // Follow-up chips sit under the latest answer only, and ask straight away.
  assert.equal(await A.page.$$eval(".ai-follow", (f) => f.length), 1);
  await tick();
  await A.page.click('.ai-follow [data-ask="Sum it up in 3 points"]');
  await A.page.waitForFunction(() => document.querySelectorAll(".lab-msg.ai:not(.lab-local) > .lab-bubble:not(.lab-typing)").length === 3);
  assert.equal(chats().pop().body.contents.slice(-1)[0].parts[0].text, "Sum it up in 3 points");
  assert.equal(await A.page.$$eval(".ai-follow", (f) => f.length), 1);

  // "Was this helpful?": only the number reaches the server, and tapping again takes it back.
  await A.page.click(lastAi('[data-rate][data-v="1"]'));
  await A.page.waitForFunction(() => /glad it helped/.test(document.body.textContent));
  assert.equal(await A.page.getAttribute(lastAi('[data-rate][data-v="1"]'), "aria-pressed"), "true");
  assert.deepEqual((await pg.query("select rating from public.ai_usage where rating is not null")).rows, [{ rating: 1 }]);
  await A.page.click(lastAi('[data-rate][data-v="-1"]'));
  await A.page.waitForFunction(() => document.querySelector('.lab-msg.ai:not(.lab-local):last-of-type [data-rate][data-v="1"]').getAttribute("aria-pressed") === "false");
  for (let i = 0; i < 20 && (await pg.query("select rating from public.ai_usage where rating = -1")).rows.length !== 1; i++) await A.page.waitForTimeout(100);
  assert.deepEqual((await pg.query("select rating from public.ai_usage where rating is not null")).rows, [{ rating: -1 }]);

  // Read aloud with the device's voice; tapping again stops.
  await A.page.click(lastAi("[data-speak]"));
  assert.equal(await A.page.textContent(lastAi("[data-speak]")), "Stop");
  assert.deepEqual(await A.page.evaluate(() => window.__spoken), ["Test reply to: Sum it up in 3 points"]);
  await A.page.click(lastAi("[data-speak]"));
  assert.equal(await A.page.textContent(lastAi("[data-speak]")), "Read aloud");

  // Commands: chips narrow as you type, Tab finishes one, and Enter finishes and runs one without arguments.
  await A.page.fill("#lab-input", "/h");
  assert.deepEqual(await A.page.$$eval("#lab-cmds .chip:not([hidden])", (c) => c.map((x) => x.textContent)), ["/help", "/hadith"]);
  await A.page.fill("#lab-input", "/taf");
  await A.page.press("#lab-input", "Tab");
  assert.equal(await A.page.inputValue("#lab-input"), "/tafsir ");
  await A.page.fill("#lab-input", "/hel");
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForFunction(() => /\/hadith nawawi 1/.test([...document.querySelectorAll(".lab-local .lab-bubble")].pop().textContent));
  // /hadith without a number lists the collections; with one it sends the hadith and its grading from the app.
  await A.page.fill("#lab-input", "/hadith");
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForFunction(() => /bukhari — Sahih al-Bukhari \(1–7563\)/.test([...document.querySelectorAll(".lab-local .lab-bubble")].pop().textContent));
  await tick();
  await A.page.fill("#lab-input", "/hadith abu dawud 7");
  await A.page.press("#lab-input", "Enter");
  await A.page.waitForFunction(() => document.querySelectorAll(".lab-msg.ai:not(.lab-local) > .lab-bubble:not(.lab-typing)").length === 4);
  const v3 = chats().pop().body.systemInstruction.parts.find((p) => /^Verified text from the app follows/.test(p.text)).text;
  assert.match(v3, /\[Sunan Abu Dawud 7\] \(grading: Sahih \(Al-Albani\); Daif \(Zubair Ali Zai\)\)\nHadith text abudawud 7/);
  assert.equal(await A.page.getAttribute(lastAi(".ai-src-open"), "href"), "#/hadith/abudawud/7");

  // Save: the conversation downloads as text on this device, sources included.
  const [dl] = await Promise.all([A.page.waitForEvent("download"), A.page.click("#ai-save")]);
  assert.match(dl.suggestedFilename(), /^salaamstreet-ai-\d{4}-\d{2}-\d{2}\.txt$/);
  const saved = fs.readFileSync(await dl.path(), "utf8");
  assert.match(saved, /^SalaamStreet AI — conversation, /);
  assert.match(saved, /You:\n\/tafsir 112:1\n\nSalaamStreet AI:\n/);
  assert.match(saved, /Verified text from the app — Sunan Abu Dawud 7 \(Sahih \(Al-Albani\)/);
  assert.match(saved, /Answers can be wrong/);

  if (SHOTS) {
    await A.page.click(lastAi(".ai-src summary"));
    await A.page.$eval(lastAi(""), (m) => m.scrollIntoView({ block: "end" }));
    await shot(A.page, "ai-3-answer-390");
  }

  // Following an ayah link opens the Qur'an; coming back, the conversation is still there.
  await A.page.click(".lab-msg.ai .lab-bubble a.ai-ref");
  await A.page.waitForFunction(() => /#\/surah\/112\/1/.test(location.hash));
  await A.page.goBack();
  await A.page.waitForSelector("#lab-app:not([hidden]) .lab-msg");
  assert.equal(await answers(), 4);

  assert.equal(await A.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "fits a phone");
  await shot(A.page, "ai-3-390");
  assert.deepEqual(A.page.errors, []);
  await A.context.close();
  await pg.close();
});

/* ═══════════ Admin Panel (3.0.1) ═══════════
   The page talks to the REAL admin server code (core.js, with its Postgres
   functions in PGlite) through the Supabase mock. */
test("admin panel: only an admin sees the link and gets in; overview, users, one account, ban, flags and the log", async () => {
  const crypto = require("crypto");
  const { adminDb, adminStore } = require("./helpers/admin-store");
  const { createHandler } = await import(path.join(ROOT, "backend/functions/admin/core.js"));
  const ADMIN_EMAIL = "google-user@example.com";
  const TROLL = "b0000000-0000-0000-0000-000000000002";
  const pg = await adminDb();
  await pg.query("insert into public.app_admins (email_hash) values ($1)", [crypto.createHash("sha256").update(ADMIN_EMAIL).digest()]);
  await pg.query(`insert into auth.users (id, email, raw_app_meta_data, email_confirmed_at, created_at, last_sign_in_at) values
    ($1, 'n1gger.lol@gmail.com', '{"provider":"email"}', now(), now() - interval '1 day', now()),
    (gen_random_uuid(), 'fatima@example.com', '{"provider":"google"}', now(), now() - interval '3 days', now() - interval '2 hours'),
    (gen_random_uuid(), 'yusuf@example.com', '{"provider":"apple"}', null, now() - interval '9 days', null)`, [TROLL]);
  await pg.query("insert into auth.sessions (user_id) values ($1)", [TROLL]);
  // Anonymous daily visits (3.0.5): 3 guests today, 2 yesterday.
  await pg.query(`insert into public.app_visits (day, kind, n) values ((now() at time zone 'UTC')::date, 'guest', 3),
    ((now() at time zone 'UTC')::date - 1, 'guest', 2)`);
  const mock = createMock();
  const store = adminStore(pg, async (t) => {
    const u = mock.userForToken(t);
    // Supabase keeps the signed-in account in auth.users; the mock keeps it in memory.
    if (u) await pg.query(`insert into auth.users (id, email, raw_app_meta_data, email_confirmed_at, last_sign_in_at) values ($1, $2, $3, now(), now())
      on conflict (id) do nothing`, [u.id, u.email, JSON.stringify(u.app_metadata)]);
    return u;
  });
  mock.functions.admin = createHandler({ env: (k) => (k === "ADMIN_ALLOWED_ORIGINS" ? base.replace(/\/$/, "") : undefined), store, log: { warn() {} } });

  const A = await device({ mock, context: { viewport: { width: 1280, height: 900 } } });
  A.page.on("dialog", (d) => d.accept());
  await open(A.page, "#/settings");
  assert.equal(await A.page.$$eval("[data-admin-link]", (els) => els.length === 2 && els.every((e) => e.hidden)), true, "guests never see the link");
  assert.equal(await A.page.evaluate(() => !!window.SS.adminPage), false, "its script isn't loaded on other pages");

  await A.page.evaluate(() => { location.hash = "#/admin"; });
  await A.page.waitForSelector("#adm-signin");
  await A.page.click("#adm-signin");
  await A.page.click('#acct-dialog[open] [data-method="google"]');
  await A.page.waitForFunction(() => window.SS && SS.account && SS.account.signedIn(), null, { timeout: 10000 });
  if (!/#\/admin/.test(A.page.url())) await A.page.evaluate(() => { location.hash = "#/admin"; });
  await A.page.waitForSelector("#adm-app:not([hidden]) .adm-chart", { timeout: 10000 });
  assert.equal(await A.page.title(), "Admin Panel — SalaamStreet");
  const overview = await A.page.textContent("#adm-panel");
  assert.match(overview, /1 account flagged/);
  assert.match(overview, /Accounts\s*4/);
  assert.match(overview, /Guests today\s*3/);
  assert.doesNotMatch(overview, /Never signed in|Blocked emails|Synced items/, "3.0.5: the rest is on Analytics");
  assert.equal(await A.page.textContent('[data-count="flags"]'), "1");
  await shot(A.page, "admin-1-overview-1280");

  // 3.0.5 Analytics: second tab; guests (anonymous daily visits), growth, sign-in methods, languages and the rest.
  assert.deepEqual(await A.page.$$eval(".adm-tabs [data-tab]", (els) => els.slice(0, 4).map((e) => e.getAttribute("data-tab"))), ["overview", "analytics", "finals", "users"]);
  await A.page.click('[data-tab="analytics"]');
  await A.page.waitForFunction(() => /Guests yesterday/.test(document.getElementById("adm-panel").textContent));
  const analytics = await A.page.textContent("#adm-panel");
  assert.match(analytics, /Guests today\s*3/);
  assert.match(analytics, /Guests yesterday\s*2/);
  assert.match(analytics, /Never signed in\s*1/);
  assert.match(analytics, /Apple\s*1/);
  assert.equal(await A.page.$$eval("#adm-panel .adm-chart", (els) => els.map((e) => e.querySelectorAll(".adm-bar").length).join()), "30,30");
  await shot(A.page, "admin-1b-analytics-1280");

  // Finals: what the PE / Health final site at /finals sends (finals/js/stats.js), by time range.
  await pg.exec("set role anon;");
  await pg.query("select public.finals_log($1, $2, $3)", ["devaaaaaaaa1", "sesaaaaaaaa1", JSON.stringify([
    { k: "visit", i: { ref: "instagram.com", device: "phone", os: "iOS", browser: "Safari", app: "home screen", lang: "en" } },
    { k: "page", p: "home" }, { k: "page", p: "unit", u: 1 }, { k: "page", p: "test" }, { k: "quiz_start", p: "unit", u: 1 },
    { k: "answer", u: 1, r: "<b>What does FITT stand for?</b>", ok: false }, { k: "answer", u: 1, r: "Name a stretch", ok: true },
    { k: "quiz_done", p: "unit", u: 1, n: 1, t: 2 }, { k: "card", u: 1, ok: true }, { k: "game_start", p: "match" }, { k: "game_done", p: "match", n: 42 },
    { k: "time", n: 300 }])]);
  await pg.query("select public.finals_log($1, $2, $3)", ["devbbbbbbbb2", "sesbbbbbbbb2", JSON.stringify([
    { k: "visit", i: { ref: "direct", device: "computer", os: "Windows", browser: "Chrome", app: "browser", lang: "en" } }, { k: "page", p: "flashcards" }])]);
  await pg.exec("reset role;");
  await A.page.click('[data-tab="finals"]');
  await A.page.waitForFunction(() => /Hardest questions/.test(document.getElementById("adm-panel").textContent));
  const finals = await A.page.textContent("#adm-panel");
  assert.match(finals, /Studying now\s*2/);
  assert.match(finals, /Students today\s*2/);
  assert.match(finals, /Average score\s*50%/);
  assert.match(finals, /Fastest match\s*42 s/);
  assert.match(finals, /instagram\.com/);
  assert.match(finals, /<b>What does FITT stand for\?<\/b>/, "question text is shown as text, never as HTML");
  assert.equal(await A.page.$$eval("#adm-panel table b", (b) => b.length), 0);
  await shot(A.page, "admin-1c-finals-1280");
  await A.page.click('[data-act="fin-days"][data-days="30"]');
  await A.page.waitForSelector('[data-act="fin-days"][data-days="30"][aria-pressed="true"]');
  await A.page.check('[data-act="fin-off"]');
  assert.equal(await A.page.evaluate(() => localStorage.getItem("finals-stats-off")), "1", "this device can stop counting itself");
  await A.page.uncheck('[data-act="fin-off"]');
  assert.equal(await A.page.evaluate(() => localStorage.getItem("finals-stats-off")), null);

  // Users: search and filters; one account opens in a sheet with what it uses and the actions.
  await A.page.click('[data-tab="users"]');
  await A.page.waitForSelector("#adm-users .adm-user");
  assert.match(await A.page.textContent("#adm-total"), /^4 accounts/);
  await A.page.click('[data-filter="flagged"]');
  await A.page.waitForFunction(() => /^1 account/.test(document.getElementById("adm-total").textContent));
  await A.page.click('[data-filter="all"]');
  await A.page.fill("#adm-q", "fatima");
  await A.page.press("#adm-q", "Enter");
  await A.page.waitForFunction(() => /^1 account matching/.test(document.getElementById("adm-total").textContent));
  await A.page.fill("#adm-q", "");
  await A.page.press("#adm-q", "Enter");
  await A.page.waitForFunction(() => /^4 accounts/.test(document.getElementById("adm-total").textContent));
  await A.page.click(`#adm-users [data-user="${TROLL}"]`);
  await A.page.waitForSelector('#admin-dialog[open] [data-uact="ban"]');
  const sheet = await A.page.textContent("#admin-dialog");
  assert.match(sheet, /Flagged .*contains “n••••r”/, "screened words are masked");
  assert.match(sheet, /Questions\s*0 in all/);
  await shot(A.page, "admin-2-user-1280");
  // Your own account and other admins can't be acted on.
  await A.page.click("#admin-dialog [data-close]");
  await A.page.click('[data-filter="admins"]');
  await A.page.waitForFunction(() => /^1 account/.test(document.getElementById("adm-total").textContent));
  await A.page.click("#adm-users .adm-user");
  await A.page.waitForFunction(() => /your own account/.test(document.getElementById("admin-dialog").textContent));
  assert.equal(await A.page.$$eval('#admin-dialog [data-uact="ban"], #admin-dialog [data-uact="delete"]', (b) => b.length), 0);
  await A.page.click("#admin-dialog [data-close]");

  // Ban from the sheet (3.0.2): a Community Rules reason, a message they see, a private note, the email blocked.
  await A.page.waitForFunction(() => !document.getElementById("admin-dialog").open);
  await A.page.click('[data-filter="flagged"]');
  await A.page.waitForSelector(`#adm-users [data-user="${TROLL}"]`);
  await A.page.click(`#adm-users [data-user="${TROLL}"]`);
  await A.page.waitForSelector('#admin-dialog[open] [data-uact="ban"]');
  await A.page.click('#admin-dialog [data-uact="ban"]');
  await A.page.waitForSelector("#adm-reason-form");
  assert.equal(await A.page.inputValue("#adm-r-reason"), "offensive_name", "a flagged account starts with “Offensive name or email”");
  assert.equal(await A.page.isChecked("#adm-r-block"), true);
  await A.page.fill("#adm-r-msg", "Your email contains a slur. Use a respectful one.");
  await A.page.fill("#adm-r-note", "abusive email");
  await shot(A.page, "admin-6-ban-form-1280");
  await A.page.click('#adm-reason-form [type="submit"]');
  await A.page.waitForSelector('#admin-dialog [data-uact="unban"]');
  const row = (await pg.query("select until > now() + interval '50 years' as forever from public.account_bans where user_id = $1", [TROLL])).rows[0];
  assert.equal(row.forever, true);
  assert.equal((await pg.query("select banned_until from auth.users where id = $1", [TROLL])).rows[0].banned_until, null, "they can still sign in");
  const ban = (await pg.query("select reason, message, note, email_blocked from public.account_bans where user_id = $1", [TROLL])).rows[0];
  assert.deepEqual(ban, { reason: "offensive_name", message: "Your email contains a slur. Use a respectful one.", note: "abusive email", email_blocked: true });
  assert.match(await A.page.textContent("#admin-dialog"), /Banned .*They see\s*Your email contains a slur/s);
  assert.match(await A.page.textContent("#admin-dialog"), /History.*Banned.*Offensive name or email/s);
  await A.page.click("#admin-dialog [data-close]");

  // Flags: nothing left to review; the word list is masked until shown.
  await A.page.click('[data-tab="flags"]');
  await A.page.waitForFunction(() => /Nothing to review/.test(document.getElementById("adm-panel").textContent));
  assert.equal(await A.page.isHidden('[data-count="flags"]'), true);
  assert.ok(!/nigger/.test(await A.page.textContent(".adm-words")), "masked");
  await shot(A.page, "admin-4-flags-1280");
  await A.page.click('[data-act="show-words"]');
  await A.page.waitForFunction(() => /nigger/.test(document.querySelector(".adm-words").textContent));
  await A.page.click('[data-act="show-words"]');

  // The log, and the app remembers the account is an admin: the More menu shows the link.
  // 3.1.3 Printify tab: profit for what's showing in the shop, and boxes that save. The database is a stand-in here;
  // tests/schema.test.js checks that only admins can read these rows.
  await A.page.setViewportSize({ width: 390, height: 844 });
  await A.page.evaluate((rows) => {
    window.__saved = [];
    window.__client = SS.account.client;
    SS.account.client = () => Promise.resolve({ from: (table) => ({
      select: () => Promise.resolve({ data: rows, error: null }),
      update: (row) => ({ eq: (col, id) => ({ select: () => ({ single: () => { window.__saved.push([table, id, row]); return Promise.resolve({ data: {}, error: null }); } }) }) }),
    }) });
  }, [
    { product_id: "hoodie", printify_url: "https://printify.com/app/products/1", provider: "", provider_note: "", cost_cents: 2158, stage: "idea", notes: "", shop_products: { name: "SalaamStreet star hoodie", price_cents: 5800, shipping_cents: 879, visible: true, sort: 10 } },
    { product_id: "mug", printify_url: "https://printify.com/app/products/1", provider: "", provider_note: "", cost_cents: 503, stage: "idea", notes: "", shop_products: { name: "Test mug", price_cents: 1800, shipping_cents: 729, visible: true, sort: 20 } },
    { product_id: "tee", printify_url: "https://printify.com/app/products/1", provider: "", provider_note: "", cost_cents: 934, stage: "idea", notes: "", shop_products: { name: "Test tee", price_cents: 2800, shipping_cents: 569, visible: false, sort: 30 } },
  ]);
  await A.page.click('[data-tab="printify"]');
  await A.page.waitForSelector("#pf-glance tbody tr");
  const glance = await A.page.$$eval("#pf-glance tbody tr", (els) => els.map((e) => [].map.call(e.children, (c) => c.textContent).join("|")));
  assert.deepEqual(glance, ["Test mug|$18.00|$5.03|$12.97|72%", "SalaamStreet star hoodie|$58.00|$21.58|$36.42|63%"], "best margin first, hidden products left out");
  assert.ok(await A.page.$eval("#pf-glance", (e) => e.scrollWidth <= e.clientWidth), "the profit list fits a phone");
  await A.page.fill('[data-pf="price"][data-id="mug"]', "20");
  await A.page.press('[data-pf="price"][data-id="mug"]', "Tab");
  await A.page.waitForFunction(() => /\$14\.97\|?75%/.test(document.getElementById("pf-glance").textContent.replace(/\s/g, "")));
  await A.page.fill('[data-pf="ship"][data-id="mug"]', "6.5");
  await A.page.press('[data-pf="ship"][data-id="mug"]', "Tab");
  await A.page.waitForFunction(() => window.__saved.length === 2);
  assert.deepEqual(await A.page.evaluate(() => window.__saved), [["shop_products", "mug", { price_cents: 2000 }], ["shop_products", "mug", { shipping_cents: 650 }]]);
  await shot(A.page, "admin-printify-390");
  await A.page.evaluate(() => { SS.account.client = window.__client; });
  await A.page.setViewportSize({ width: 1280, height: 900 });

  await A.page.click('[data-tab="log"]');
  await A.page.waitForFunction(() => /Banned · n1\*\*\*@gmail\.com — Offensive name or email · until unbanned · email blocked — abusive email/.test(document.getElementById("adm-panel").textContent));
  await A.page.setViewportSize({ width: 390, height: 844 });
  await A.page.evaluate(() => { location.hash = "#/admin/overview"; });
  await A.page.waitForSelector("#adm-panel .adm-chart");
  assert.equal(await A.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "fits a phone");
  await shot(A.page, "admin-3-overview-390");
  if (SHOTS) {
    await A.page.evaluate((id) => { location.hash = "#/admin/user/" + id; }, TROLL);
    await A.page.waitForSelector('#admin-dialog[open] [data-uact="unban"]');
    await A.page.$eval("#admin-dialog .modal-scroll", (el) => { el.scrollTop = el.scrollHeight; });
    await shot(A.page, "admin-5-user-390");
    await A.page.click("#admin-dialog [data-close]");
  }
  await A.page.evaluate(() => { location.hash = "#/home"; });
  await A.page.waitForFunction(() => !document.querySelector("#more-sheet [data-admin-link]").hidden);
  await A.page.click("#dome-btn");
  await A.page.click("#more-btn");
  await A.page.click("#more-sheet [data-admin-link]");
  await A.page.waitForFunction(() => /#\/admin/.test(location.hash));
  assert.deepEqual(A.page.errors, []);
  await A.context.close();

  // Someone who isn't an admin: no link, and the panel says no.
  await pg.query("delete from public.app_admins");
  await pg.query("insert into public.app_admins (email_hash) values (sha256('owner@example.com'))");
  const B = await device({ mock });
  await open(B.page, "#/admin");
  await B.page.click("#adm-signin");
  await B.page.click('#acct-dialog[open] [data-method="google"]');
  await B.page.waitForFunction(() => window.SS && SS.account && SS.account.signedIn(), null, { timeout: 10000 });
  if (!/#\/admin/.test(B.page.url())) await B.page.evaluate(() => { location.hash = "#/admin"; });
  await B.page.waitForFunction(() => /can.t use the Admin Panel/.test((document.getElementById("adm-gate") || {}).textContent || ""));
  await B.page.evaluate(() => { location.hash = "#/home"; });
  await B.page.waitForTimeout(500);
  assert.equal(await B.page.$$eval("[data-admin-link]", (els) => els.every((e) => e.hidden)), true, "no link for someone who isn't an admin");
  await B.context.close();
  await pg.close();
});

/* ═══════════ 3.0.2: Community Rules, warnings, bans and appeals (the person's side) ═══════════
   Real database functions (PGlite) behind the Supabase mock, and the real admin
   server code acting as the admin. */
test("community rules, warnings, bans and appeals: the rules box before sign-in, the ban screen with its reason, an appeal, the Home banner", async () => {
  const { adminDb, adminStore } = require("./helpers/admin-store");
  const { createHandler } = await import(path.join(ROOT, "backend/functions/admin/core.js"));
  const pg = await adminDb();
  const ADMIN = { id: "a0000000-0000-0000-0000-0000000000aa", email: "owner@example.com", email_confirmed_at: "2026-10-01T00:00:00Z", app_metadata: { provider: "google", providers: ["google"] } };
  await pg.query("insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())", [ADMIN.id, ADMIN.email]);
  await pg.query("insert into public.app_admins (email_hash) values (sha256('owner@example.com'))");
  const mock = createMock({ pg });
  const admin = createHandler({ env: () => undefined, store: adminStore(pg, (t) => (t === "admin" ? ADMIN : null)), log: { warn() {} } });
  // Opening SalaamStreet again on this device (a real reload, not just a new #hash).
  async function reopen(page) {
    await page.reload();
    await page.waitForFunction(() => !document.getElementById("boot"), null, { timeout: 8000 });
  }
  async function act(body) {
    const res = await admin(new Request("https://x.supabase.co/functions/v1/admin", { method: "POST", headers: { authorization: "Bearer admin", "content-type": "application/json" }, body: JSON.stringify(body) }));
    const j = await res.json();
    assert.equal(res.status, 200, JSON.stringify(j));
    return j;
  }

  const A = await device({ mock, rulesAgreed: false });
  A.page.on("dialog", (d) => d.accept());
  await open(A.page, "#/home");
  // The rules come first: a sign-in button does nothing until the box is ticked.
  await A.page.evaluate(() => SS.account.openSignIn());
  await A.page.waitForSelector("#acct-dialog[open] #acct-rules");
  assert.equal(await A.page.isChecked("#acct-rules"), false);
  assert.equal(await A.page.getAttribute(".acct-rules-link a", "href"), "terms/#rules");
  await A.page.click('#acct-dialog [data-method="google"]');
  assert.match(await A.page.textContent("#acct-msg"), /Tick the box to agree/);
  assert.equal(await A.page.evaluate(() => SS.account.signedIn()), false);
  await shot(A.page, "rules-1-signin-390");
  await A.page.check("#acct-rules");
  await A.page.click('#acct-dialog [data-method="google"]');
  await A.page.waitForFunction(() => SS.account.signedIn(), null, { timeout: 10000 });
  const uid = await A.page.evaluate(() => SS.account.user().id);
  // Agreeing is recorded on the account (with the version), so they're not asked again.
  for (let i = 0; i < 50 && !(await pg.query("select rules_version from public.profiles where id = $1", [uid])).rows[0]?.rules_version; i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal((await pg.query("select rules_version from public.profiles where id = $1", [uid])).rows[0].rules_version, "2026-10-28");
  // A warning: shown once, with the reason, in the person's language.
  await act({ action: "warn", id: uid, reason: "ai_rules", message: "Please only ask Islamic questions." });
  await A.page.evaluate(() => SS.standing.check());
  await A.page.waitForSelector("#standing-dialog[open] #standing-ok");
  const warning = await A.page.textContent("#standing-dialog");
  assert.match(warning, /A warning from SalaamStreet/);
  assert.match(warning, /Repeatedly breaking SalaamStreet AI's rules/);
  assert.match(warning, /Please only ask Islamic questions\./);
  await shot(A.page, "rules-2-warning-390");
  await A.page.click("#standing-ok");
  await A.page.waitForFunction(() => !document.getElementById("standing-dialog").open);
  assert.ok((await pg.query("select seen_at from public.account_warnings where user_id = $1", [uid])).rows[0].seen_at);

  // A ban (3.0.3): they stay signed in and see why; the account's online features are off, offline ones work.
  await act({ action: "ban", id: uid, days: 30, reason: "ai_abuse", message: "Mocking the Qur'an isn't allowed.", note: "private note" });
  await A.page.evaluate(() => SS.standing.check());
  await A.page.waitForSelector("#standing-dialog[open] #standing-appeal");
  assert.equal(await A.page.evaluate(() => SS.account.signedIn()), true, "still signed in");
  const screen = await A.page.textContent("#standing-dialog");
  assert.match(screen, /Your account has been banned/);
  assert.match(screen, /Hateful, sexual or disrespectful use of SalaamStreet AI/);
  assert.match(screen, /Mocking the Qur'an isn't allowed\./);
  assert.match(screen, /Ends /);
  assert.match(screen, /online features are off: SalaamStreet AI, the NVHS MSA and sync/);
  assert.match(screen, /Appeals left for this ban: 3/);
  assert.ok(!/private note/.test(screen), "the private note stays private");
  await shot(A.page, "rules-3-banned-390");
  await A.page.click("#standing-close");
  assert.equal(await A.page.isVisible("#ban-bar"), true, "a bar says the account is restricted");
  assert.equal(await A.page.evaluate(() => SS.standing.restricted()), true);
  // Pages that need the account show the ban instead; offline pages open as usual.
  await A.page.evaluate(() => { location.hash = "#/msa"; });
  await A.page.waitForSelector("#standing-dialog[open]");
  assert.match(await A.page.textContent("#standing-dialog"), /This needs your account, which is banned\./);
  assert.equal(await A.page.evaluate(() => location.hash), "#/home");
  await A.page.click("#standing-close");
  await A.page.evaluate(() => { location.hash = "#/ai"; });
  await A.page.waitForSelector("#standing-dialog[open]");
  assert.equal(await A.page.evaluate(() => location.hash), "#/home");
  await A.page.click("#standing-close");
  await A.page.evaluate(() => { location.hash = "#/duas"; });
  await A.page.waitForSelector("#view-duas:not([hidden])");
  assert.equal(await A.page.evaluate(() => document.getElementById("standing-dialog").open), false);
  // Sync is off: nothing goes to the server.
  const syncCalls = [];
  const onReq = (r) => { if (/\/rest\/v1\/(rpc\/sync_push|sync_records)/.test(r.url())) syncCalls.push(r.url()); };
  A.page.on("request", onReq);
  await A.page.evaluate(() => { SS.store.set("bookmarks", { "2:255": { t: Date.now() } }); return SS.account.syncNow(); });
  await A.page.waitForTimeout(2500);
  A.page.off("request", onReq);
  assert.deepEqual(syncCalls, [], "no sync while banned");

  // Appeal from the ban screen (the bar opens it); it reaches the admins.
  await A.page.click("#ban-bar");
  await A.page.waitForSelector("#standing-dialog[open] #standing-appeal-text");
  await A.page.fill("#standing-appeal-text", "I'm sorry, it was a joke. I will be respectful.");
  await A.page.click("#standing-appeal-go");
  await A.page.waitForFunction(() => /Appeal sent/.test(document.getElementById("standing-dialog").textContent));
  const appeals = (await act({ action: "appeals" })).appeals;
  assert.equal(appeals.length, 1);
  assert.equal(appeals[0].text, "I'm sorry, it was a joke. I will be respectful.");
  await A.page.click("#standing-close");

  // Opening SalaamStreet again: still signed in, restricted at once, the ban shown once.
  await reopen(A.page);
  await A.page.waitForSelector("#standing-dialog[open]");
  assert.match(await A.page.textContent("#standing-dialog"), /Appeal sent/);
  assert.equal(await A.page.evaluate(() => SS.account.signedIn()), true);
  await A.page.click("#standing-close");

  // The admin turns it down with a reply; the person sees it and can try again.
  await act({ action: "appeal_decide", id: appeals[0].id, accept: false, reply: "Please wait a week." });
  await reopen(A.page);
  await A.page.waitForSelector("#standing-dialog[open] #standing-appeal");
  assert.match(await A.page.textContent("#standing-dialog"), /Your appeal was turned down\. Reply: Please wait a week\./);
  assert.match(await A.page.textContent("#standing-dialog"), /Appeals left for this ban: 2/);
  await A.page.click("#standing-close");

  // Lifting the ban: no ban screen, no bar, everything back.
  await act({ action: "unban", id: uid });
  await reopen(A.page);
  await A.page.waitForFunction(() => SS.account.signedIn() && localStorage.getItem("ss-ban") === null, null, { timeout: 10000 });
  assert.equal(await A.page.isHidden("#ban-bar"), true);
  assert.equal(await A.page.evaluate(() => document.getElementById("standing-dialog").open), false);

  // A ban for an offensive name or email is strict: only the ban (appeal or sign out), it can't be closed.
  await act({ action: "ban", id: uid, days: null, reason: "offensive_name" });
  await A.page.evaluate(() => SS.standing.check());
  await A.page.waitForSelector("#standing-dialog[open] #standing-signout");
  assert.equal(await A.page.$("#standing-close"), null, "no “continue”");
  assert.match(await A.page.textContent("#standing-dialog"), /you can't use SalaamStreet with this account/);
  await A.page.keyboard.press("Escape");
  assert.equal(await A.page.evaluate(() => document.getElementById("standing-dialog").open), true, "Escape doesn't close it");
  await shot(A.page, "rules-5-strict-390");
  await act({ action: "unban", id: uid });
  await reopen(A.page);
  await A.page.waitForFunction(() => SS.account.signedIn() && localStorage.getItem("ss-ban") === null, null, { timeout: 10000 });

  // The Home banner.
  await act({ action: "notice_set", active: true, text: "Eid Mubarak from everyone at SalaamStreet!", tone: "celebrate" });
  await A.page.evaluate(() => { localStorage.removeItem("ss-notice"); location.hash = "#/home"; });
  await reopen(A.page);
  await A.page.waitForSelector("#app-notice:not([hidden])");
  assert.match(await A.page.textContent("#app-notice"), /Eid Mubarak from everyone at SalaamStreet!/);
  await shot(A.page, "rules-4-banner-390");
  await A.page.click("#app-notice button");
  assert.equal(await A.page.isHidden("#app-notice"), true, "it can be hidden");

  assert.equal(await A.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "fits a phone");
  assert.deepEqual(A.page.errors, []);
  await A.context.close();
  await pg.close();
});

test("3.0.5: crawlers never call the server, and a guest's device doesn't ask for the members-only MSA feed", async () => {
  const META = "Mozilla/5.0 (compatible; meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))";
  const bot = await device({ context: { userAgent: META } });
  const botCalls = [];
  bot.page.on("request", (r) => { if (/supabase\.co/.test(r.url())) botCalls.push(new URL(r.url()).pathname); });
  await open(bot.page, "#/home");
  await bot.page.waitForTimeout(5000); // past the visit count's 4-second wait
  assert.deepEqual(botCalls, [], "a crawler costs the server nothing");
  assert.deepEqual(bot.page.errors, []);
  await bot.context.close();

  const guest = await device();
  const calls = [];
  guest.page.on("request", (r) => { if (/supabase\.co/.test(r.url())) calls.push(new URL(r.url()).pathname); });
  await open(guest.page, "#/home");
  await guest.page.waitForTimeout(5000);
  assert.ok(!calls.some((p) => /msa_feed|msa_image/.test(p)), "guests don't ask for the members-only feed: " + calls.join());
  assert.ok(calls.some((p) => /app_notice_get/.test(p)), "people still get the Home banner");
  assert.ok(calls.some((p) => /visit_count/.test(p)), "and are counted, anonymously");
  assert.deepEqual(guest.page.errors, []);
  await guest.context.close();
});

/* ═══════════ 3.0.6: "How did you hear about SalaamStreet?" ═══════════ */
const heardRows = async (pg) => (await pg.query("select source, via, n from public.heard_counts order by source, via")).rows;
const heardSent = (page) => page.waitForFunction(() => (JSON.parse(localStorage.getItem("salaamstreet:heard") || "null") || {}).sent === true);

test("3.0.6: a new device is asked once, after a look around; the answer is counted anonymously", async () => {
  const pg = await familyDb();
  const mock = createMock({ pg });
  // A brand-new device (nothing saved): not asked straight away, but on its second page.
  const A = await device({ mock, noSettings: true, heard: false });
  await open(A.page, "#/quran");
  await A.page.waitForTimeout(3000);
  assert.equal(await A.page.$("#heard-dialog[open]"), null, "not the moment the app opens");
  await A.page.evaluate(() => { location.hash = "#/duas"; });
  await A.page.waitForSelector("#heard-dialog[open]");
  const chips = await A.page.$$eval("#heard-dialog .heard-list [data-heard]", (b) => b.map((x) => x.getAttribute("data-heard")));
  assert.deepEqual(chips, await A.page.evaluate(() => SS.heard.SOURCES));
  assert.match(await A.page.textContent("#heard-h"), /How did you hear about SalaamStreet\?/);
  assert.equal(await A.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "fits a phone");
  await shot(A.page, "heard-sheet");
  await A.page.click('#heard-dialog [data-heard="friend"]');
  await A.page.waitForFunction(() => !document.getElementById("heard-dialog").open);
  await heardSent(A.page);
  assert.deepEqual(await heardRows(pg), [{ source: "friend", via: "device", n: 1 }]);
  // Never again on this device.
  await open(A.page, "#/quran");
  await A.page.evaluate(() => { location.hash = "#/duas"; });
  await A.page.waitForTimeout(3500);
  assert.equal(await A.page.$("#heard-dialog[open]"), null, "asked only once");
  assert.deepEqual(A.page.errors, []);
  await A.context.close();

  // Another new device: a tap outside or Esc does nothing; only ✕ or Skip close it (counted as skipped).
  const B = await device({ mock, noSettings: true, heard: false });
  await open(B.page, "#/quran");
  await B.page.evaluate(() => { location.hash = "#/duas"; });
  await B.page.waitForSelector("#heard-dialog[open]");
  await B.page.mouse.click(5, 5);
  await B.page.keyboard.press("Escape");
  await B.page.waitForTimeout(400);
  assert.equal(await B.page.evaluate(() => document.getElementById("heard-dialog").open), true, "outside taps and Esc don't close it");
  await B.page.click("#heard-dialog .heard-x");
  await B.page.waitForFunction(() => !document.getElementById("heard-dialog").open);
  await heardSent(B.page);
  assert.deepEqual(await heardRows(pg), [{ source: "friend", via: "device", n: 1 }, { source: "skip", via: "device", n: 1 }]);
  await open(B.page, "#/quran");
  await B.page.evaluate(() => { location.hash = "#/duas"; });
  await B.page.waitForTimeout(3500);
  assert.equal(await B.page.$("#heard-dialog[open]"), null);
  assert.deepEqual(B.page.errors, []);
  await B.context.close();

  // A device that has used SalaamStreet before (things saved) isn't asked.
  const C = await device({ mock, heard: false });
  await open(C.page, "#/quran");
  await C.page.evaluate(() => { location.hash = "#/duas"; });
  await C.page.waitForTimeout(3500);
  assert.equal(await C.page.$("#heard-dialog[open]"), null, "only new devices");
  await C.context.close();
  await pg.close();
});

test("3.0.6: creating an account asks once — not if this device already answered, nor on the account's other devices", async () => {
  const pg = await familyDb();
  const mock = createMock({ pg });
  // A device that's been used before signs up: asked right after.
  const A = await device({ mock, heard: false });
  await emailSignIn(A.page, "new-member@example.com");
  await A.page.waitForSelector("#heard-dialog[open]", { timeout: 10000 });
  await A.page.click('#heard-dialog [data-heard="mosque"]');
  await heardSent(A.page);
  assert.deepEqual(await heardRows(pg), [{ source: "mosque", via: "signup", n: 1 }]);
  assert.equal((await pg.query("select count(*)::int as n from public.heard_accounts")).rows[0].n, 1, "the account was asked (not what it said)");
  // Reopening the app the same day doesn't ask again.
  await open(A.page, "#/home");
  await A.page.waitForTimeout(4000);
  assert.equal(await A.page.$("#heard-dialog[open]"), null);
  assert.deepEqual(A.page.errors, []);
  await A.context.close();

  // The same new account on another device: not asked again.
  const B = await device({ mock, heard: false });
  await emailSignIn(B.page, "new-member@example.com");
  await B.page.waitForTimeout(5000);
  assert.equal(await B.page.$("#heard-dialog[open]"), null, "asked on another device already");
  assert.equal(await B.page.evaluate(() => JSON.parse(localStorage.getItem("salaamstreet:heard")).signup), true);
  await B.context.close();

  // A new device that answered as a guest isn't asked again when it then signs up.
  const C = await device({ mock, noSettings: true, heard: false });
  await open(C.page, "#/quran");
  await C.page.evaluate(() => { location.hash = "#/duas"; });
  await C.page.waitForSelector("#heard-dialog[open]");
  await C.page.click('#heard-dialog [data-heard="youtube"]');
  await heardSent(C.page);
  await emailSignIn(C.page, "second-member@example.com");
  await C.page.waitForTimeout(5000);
  assert.equal(await C.page.$("#heard-dialog[open]"), null, "answered here already");
  assert.equal(await C.page.evaluate(() => JSON.parse(localStorage.getItem("salaamstreet:heard")).signup), true);
  assert.equal((await pg.query("select count(*)::int as n from public.heard_accounts")).rows[0].n, 2, "so the account's other devices don't ask");
  assert.deepEqual(C.page.errors, []);
  await C.context.close();

  // A device that skipped as a guest is asked once more when it creates an account.
  const D = await device({ mock, noSettings: true, heard: false });
  await open(D.page, "#/quran");
  await D.page.evaluate(() => { location.hash = "#/duas"; });
  await D.page.waitForSelector("#heard-dialog[open]");
  await D.page.click("#heard-dialog .heard-skip");
  await heardSent(D.page);
  await emailSignIn(D.page, "third-member@example.com");
  await D.page.waitForSelector("#heard-dialog[open]", { timeout: 10000 });
  await D.page.click('#heard-dialog [data-heard="search"]');
  await D.page.waitForFunction(() => JSON.parse(localStorage.getItem("salaamstreet:heard")).source === "search");
  await heardSent(D.page);
  assert.deepEqual(D.page.errors, []);
  await D.context.close();

  assert.deepEqual(await heardRows(pg), [
    { source: "mosque", via: "signup", n: 1 }, { source: "search", via: "signup", n: 1 },
    { source: "skip", via: "device", n: 1 }, { source: "youtube", via: "device", n: 1 }]);
  await pg.close();
});

test("3.0.6: on a new device's Home, the question waits for the location question and comes right after it", async () => {
  const pg = await familyDb();
  const mock = createMock({ pg });
  const A = await device({ mock, noSettings: true, heard: false });
  await open(A.page, "#/home");
  await A.page.waitForSelector("#loc-dialog[open]");
  await A.page.waitForTimeout(23000); // past the 20 seconds, still deciding about location
  assert.equal(await A.page.$("#heard-dialog[open]"), null, "never on top of another question");
  await A.page.evaluate(() => document.getElementById("loc-dialog").close());
  await A.page.waitForSelector("#heard-dialog[open]", { timeout: 5000 });
  await A.page.click('#heard-dialog [data-heard="instagram"]');
  await heardSent(A.page);
  assert.deepEqual(await heardRows(pg), [{ source: "instagram", via: "device", n: 1 }]);
  assert.deepEqual(A.page.errors, []);
  await A.context.close();
  await pg.close();
});

test("3.0.6: sign-up still asks before the server is updated (answer kept and sent later)", async () => {
  const mock = createMock(); // no app_heard* functions on this server yet
  const A = await device({ mock, heard: false });
  await emailSignIn(A.page, "early-bird@example.com");
  await A.page.waitForSelector("#heard-dialog[open]", { timeout: 10000 });
  await A.page.click('#heard-dialog [data-heard="whatsapp"]');
  await A.page.waitForFunction(() => !document.getElementById("heard-dialog").open);
  await A.page.waitForTimeout(1500);
  const h = await A.page.evaluate(() => JSON.parse(localStorage.getItem("salaamstreet:heard")));
  assert.equal(h.source, "whatsapp");
  assert.equal(h.sent, false, "kept on the device until the server has the function");
  assert.deepEqual(A.page.errors, []);
  await A.context.close();
});

test("admin panel refuses to run inside another site's frame (clickjacking guard)", async () => {
  const mock = createMock();
  const { context, page } = await device({ mock });
  // Another site's page (localhost is a different origin from the site's 127.0.0.1)
  // with SalaamStreet's Admin Panel in an iframe.
  await context.route(/^http:\/\/localhost:/, (route) => route.continue()); // past mockApis' catch-all
  await page.goto(base.replace("127.0.0.1", "localhost") + "not-a-page");
  await page.setContent(`<iframe id="f" src="${base}index.html#/admin" width="390" height="800"></iframe>`);
  const frame = await (await page.waitForSelector("#f")).contentFrame();
  await frame.waitForSelector("#adm-gate .lab-gate", { timeout: 10000 });
  assert.match(await frame.textContent("#adm-gate"), /only opens in its own tab/);
  assert.equal(await frame.isHidden("#adm-app"), true, "no admin controls inside the frame");
  await context.close();
});

/* ═══════════ Admin Panel → Shop (3.1.3) ═══════════
   Who may change what is tested in schema.test.js; here a small stand-in for
   the shop tables and photo storage checks what the tab sends. */
test("admin shop tab: add a product with a photo, edit, move, delete, and the beta note", async () => {
  const mock = createMock();
  mock.functions.admin = async () => new Response(JSON.stringify({ ok: true, open_flags: 0, open_appeals: 0 }), { headers: { "content-type": "application/json" } });
  const blank = { kind: "product", price_cents: null, status: "soon", visible: true, summary: "", about: "", includes: [], sizes: [], images: [], alt: "", sketch: false, buy_url: null };
  let rows = [Object.assign({}, blank, { id: "tote", name: "<b>Tote</b>", sort: 10 })], settings = { id: true, beta_on: true, beta_text: "Beta" };
  const uploads = [], removed = [], guest = [];
  const A = await device({ mock });
  A.page.on("dialog", (d) => d.accept());
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  await A.context.route(/\/(rest\/v1\/shop_|storage\/v1\/)/, async (route) => {
    const q = route.request(), u = new URL(q.url()), m = q.method(), one = /pgrst\.object/.test(q.headers().accept || "");
    const reply = (body, status) => route.fulfill({ status: status || 200, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (m === "GET" && u.pathname.startsWith("/storage/v1/object/public/shop-images/")) return route.fulfill({ path: path.join(ROOT, "icons/icon-192.png") }); // looking at a photo needs no account
    if (!/^Bearer (?!anon)/.test(q.headers().authorization || "")) guest.push(m + " " + u.pathname);
    if (u.pathname.startsWith("/storage/")) {
      if (m === "DELETE") { removed.push(...q.postDataJSON().prefixes); return reply([]); }
      uploads.push(decodeURIComponent(u.pathname.split("/shop-images/")[1]));
      return reply({ Key: "k", Id: "i" });
    }
    if (u.pathname.endsWith("shop_settings")) { if (m === "PATCH") Object.assign(settings, q.postDataJSON()); return reply(one ? settings : [settings]); }
    const id = (u.searchParams.get("id") || "").replace(/^eq\./, "");
    if (m === "GET") return reply(rows.slice().sort((a, b) => a.sort - b.sort));
    if (m === "POST") {
      const r = q.postDataJSON();
      if (rows.some((x) => x.id === r.id)) return reply({ code: "23505", message: "duplicate key" }, 409);
      rows.push(Object.assign({}, blank, r));
      return reply(one ? r : [r], 201);
    }
    const row = rows.find((x) => x.id === id);
    if (m === "PATCH") Object.assign(row, q.postDataJSON());
    if (m === "DELETE") rows = rows.filter((x) => x.id !== id);
    return reply(one ? row : [row]);
  });
  await open(A.page, "#/admin/shop");
  await A.page.click("#adm-signin");
  await A.page.click('#acct-dialog[open] [data-method="google"]');
  await A.page.waitForFunction(() => window.SS && SS.account && SS.account.signedIn(), null, { timeout: 10000 });
  await A.page.evaluate(() => { location.hash = "#/admin/shop"; });
  await A.page.waitForSelector(".adm-shop-row");
  assert.equal(await A.page.textContent(".adm-shop-row b"), "<b>Tote</b>", "names are shown as text");
  await shot(A.page, "admin-shop-list-390");

  // Checks before anything is sent.
  await A.page.click('[data-act="shop-new"]');
  await A.page.click("#sh-save");
  assert.match(await A.page.textContent("#sh-err"), /Give it a name/);
  await A.page.fill("#sh-name", "Kid's Prayer Mat");
  assert.equal(await A.page.inputValue("#sh-id"), "kids-prayer-mat");
  await A.page.selectOption("#sh-status", "sale");
  await A.page.click("#sh-save");
  assert.match(await A.page.textContent("#sh-err"), /needs a checkout link/);
  await A.page.fill("#sh-url", "https://pay.example/mat");
  await A.page.fill("#sh-price", "twenty");
  await A.page.click("#sh-save");
  assert.match(await A.page.textContent("#sh-err"), /price like/);
  await A.page.fill("#sh-price", "$29.99");
  await A.page.fill("#sh-includes", "One mat\n\n A bag ");
  await A.page.fill("#sh-sizes", "S, M,");
  await A.page.setInputFiles("#sh-file", [path.join(ROOT, "icons/icon-192.png"), path.join(ROOT, "package.json")]);
  await A.page.waitForSelector("#sh-photos img");
  await A.page.waitForFunction(() => /couldn.t be opened as a photo/.test(document.getElementById("sh-err").textContent));
  await shot(A.page, "admin-shop-form-390");
  assert.ok(await A.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "no sideways scrolling");
  await A.page.click("#sh-save");
  await A.page.waitForFunction(() => document.querySelectorAll(".adm-shop-row").length === 2);
  const mat = rows.find((r) => r.id === "kids-prayer-mat");
  assert.equal(mat.price_cents, 2999);
  assert.deepEqual([mat.status, mat.includes, mat.sizes, mat.sort], ["sale", ["One mat", "A bag"], ["S", "M"], 20]);
  assert.match(mat.images[0], /^kids-prayer-mat\/[a-z0-9-]+\.(webp|jpg)$/);
  assert.deepEqual(uploads, mat.images);

  await A.page.click('[data-act="shop-up"][data-id="kids-prayer-mat"]');
  await A.page.waitForFunction(() => (document.querySelector(".adm-shop-row b") || {}).textContent === "Kid's Prayer Mat");
  assert.ok(mat.sort < rows.find((r) => r.id === "tote").sort);

  // Taking the photo off also deletes its file, after the product is saved.
  await A.page.click('[data-act="shop-edit"][data-id="kids-prayer-mat"]');
  await A.page.click('[data-act="photo-remove"]');
  await A.page.click("#sh-save");
  await A.page.waitForSelector(".adm-shop-row");
  assert.deepEqual(mat.images, []);
  assert.deepEqual(removed, uploads);

  await A.page.click('[data-act="shop-edit"][data-id="tote"]');
  await A.page.click('[data-act="shop-delete"]');
  await A.page.waitForFunction(() => document.querySelectorAll(".adm-shop-row").length === 1);
  await A.page.fill("#adm-beta-text", "Opening soon");
  await A.page.click("#adm-shop-beta button");
  await A.page.waitForFunction(() => document.getElementById("adm-beta-out").textContent === "Saved.");
  assert.equal(settings.beta_text, "Opening soon");
  assert.deepEqual(guest, [], "everything is sent with the admin's own session");
  await A.context.close();
});
