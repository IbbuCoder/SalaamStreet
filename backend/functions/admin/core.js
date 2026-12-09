// SalaamStreet — admin core (plain JavaScript, shared by the Edge Function
// and the tests). The Admin Panel (3.0.1, #/admin on the website and in the
// iPhone app): the app's numbers, accounts, flags, SalaamStreet AI's main
// switches, the NVHS MSA, the admin list and the activity log. 3.0.2: bans
// with a Community Rules reason and a message the person sees, warnings,
// appeals, blocked emails, the Home banner and CSV export.
//
// Every request is checked here, on the server, before anything else:
//   1. a Supabase session token that Supabase Auth itself confirms;
//   2. a confirmed email address, signed in with Google (like the AI Testing
//      Lab: a password account can't be made in the admin's name);
//   3. that email on the admin list (public.app_admins, checked in Postgres).
// Then each action's input is validated, and the database functions check
// the admin list again themselves and write every change to the activity log.
// Admins can't act on their own account or on another admin's. Deleting an
// account needs its email typed back. Nothing anyone wrote (AI
// conversations, synced notes) is ever shown, only counts.

export const DEFAULT_ORIGINS = ["https://salaamstreet.com", "https://www.salaamstreet.com", "https://ibbucoder.github.io",
  "app://salaamstreet"]; // the iPhone app (ios/: the website served at app://salaamstreet/)
const MAX_BODY = 20000; // bytes
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILTERS = ["all", "flagged", "banned", "new", "never", "unconfirmed", "admins"];
export const AI_LIMITS = Object.freeze({ user_daily_limit: [0, 1000], daily_limit: [0, 100000] });
/** The Community Rules' ban reasons (3.0.2; public.ban_reasons() in the database). */
export const BAN_REASONS = Object.freeze(["offensive_name", "ai_abuse", "ai_rules", "impersonation", "msa_post", "fake_accounts", "hacking", "other"]);
const TONES = ["info", "warn", "celebrate"];

/* ── TEMPORARY: the admin access code (November 2026) ──────────────────────
   While sign-in isn't working, the Admin Panel also opens with an access code
   instead of the admin's Google account. The app sends it in the
   "x-admin-code" header; it's checked here, on the server, and the panel then
   acts as the owner's admin account (public.admin_code_user()), so every
   change is still in the Log under that account.
   It switches itself OFF at `until` (the end of Nov 6, US time). To turn it
   off sooner: set `enabled: false` here and redeploy the admin function
   (Actions → Deploy Supabase), or set the Edge Function secret
   ADMIN_CODE_DISABLED=1 (no redeploy). Once it's off for good, delete this
   block, codeUser() and the "x-admin-code" part of authorize(), and
   ADMIN_CODE_UNTIL in js/config.js.
   Only the code's SHA-256 is kept here, never the code itself. To change the
   code without a redeploy, set the secret ADMIN_CODE_SHA256 to the new
   code's SHA-256 (hex). */
export const CODE_ACCESS = Object.freeze({
  enabled: true,
  until: "2026-11-07T08:00:00Z",
  sha256: "8d6568c42483931700414a72505cbd5248c5ed03ae3a541afa6277f02e154810",
});
async function sha256Hex(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

class AdminError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

/** What a database refusal means for the person using the panel. */
function dbError(e) {
  const code = e && e.code, msg = String((e && e.message) || "");
  if (code === "42501") {
    if (/not yourself/.test(msg)) return new AdminError(403, "self", "You can't do that to your own account.");
    if (/an admin/.test(msg)) return new AdminError(403, "is_admin", "That account is an admin. Remove it from the admin list first.");
    if (/last admin/.test(msg)) return new AdminError(403, "last_admin", "There must always be at least one admin.");
    return new AdminError(403, "forbidden", "This account can't use the Admin Panel.");
  }
  if (code === "P0002") return new AdminError(404, "not_found", "That account or post doesn't exist any more.");
  if (code === "22023") {
    if (/confirm/.test(msg)) return new AdminError(400, "confirm", "Type the account's email address exactly to confirm.");
    if (/bad word/.test(msg)) return new AdminError(400, "bad_request", "A word needs 3 to 40 letters.");
    if (/bad email/.test(msg)) return new AdminError(400, "bad_request", "That isn't a valid email address.");
    if (/bad reason/.test(msg)) return new AdminError(400, "bad_request", "Choose a reason from the Community Rules.");
    if (/other needs message/.test(msg)) return new AdminError(400, "bad_request", "With “Other”, write a message saying why.");
    if (/already decided/.test(msg)) return new AdminError(409, "decided", "Another admin already answered this appeal.");
    return new AdminError(400, "bad_request", "The server couldn't use that request.");
  }
  if (code === "54000") return new AdminError(409, "too_many", /admins/.test(msg) ? "The admin list is full (20)." : "The word list is full (500).");
  return null;
}

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
function uuid(v) {
  if (typeof v !== "string" || !UUID_RE.test(v)) throw new AdminError(400, "bad_request", "That isn't a valid account id.");
  return v.toLowerCase();
}
function reason(v) {
  if (BAN_REASONS.indexOf(v) === -1) throw new AdminError(400, "bad_request", "Choose a reason from the Community Rules.");
  return v;
}
function int(v, lo, hi, name) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new AdminError(400, "bad_request", `${name} must be a whole number from ${lo} to ${hi}.`);
  return n;
}

export function validateAiPatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new AdminError(400, "bad_request", "Settings must be an object.");
  const out = {};
  for (const k of Object.keys(patch)) {
    const v = patch[k];
    if (k === "enabled" || k === "beta_open") {
      if (typeof v !== "boolean") throw new AdminError(400, "bad_request", `${k} must be true or false.`);
      out[k] = v;
    } else if (AI_LIMITS[k]) {
      out[k] = int(v, AI_LIMITS[k][0], AI_LIMITS[k][1], k);
    } else {
      throw new AdminError(400, "bad_request", `Unknown setting: ${k}`);
    }
  }
  if (!Object.keys(out).length) throw new AdminError(400, "bad_request", "Nothing to change.");
  return out;
}

/**
 * deps.env(name) → string | undefined
 * deps.store     → { getUser(token), rpc(name, args) } — rpc rejects with { code, message } from Postgres
 * deps.log       → optional { warn(...) } (never given tokens or emails)
 * deps.now       → optional () => ms since 1970 (tests; the access code's end date)
 */
export function createHandler(deps) {
  const env = (k) => { const v = deps.env(k); return v === undefined || v === null ? "" : String(v); };
  const log = deps.log || console;
  const store = deps.store;

  async function rpc(name, args) {
    try {
      return await store.rpc(name, args);
    } catch (e) {
      const mapped = dbError(e);
      if (mapped) throw mapped;
      log.warn("admin: database error in", name);
      throw new AdminError(500, "server_error", "The database had a problem. Try again.");
    }
  }

  function origins() {
    const list = env("ADMIN_ALLOWED_ORIGINS");
    return list ? list.split(",").map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS;
  }
  function cors(req) {
    const o = req.headers.get("origin") || "";
    const h = { "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-admin-code",
      "access-control-allow-methods": "POST, OPTIONS", "access-control-max-age": "600", vary: "Origin" };
    if (o && origins().indexOf(o) > -1) h["access-control-allow-origin"] = o;
    return h;
  }
  function reply(req, status, body) {
    return new Response(JSON.stringify(body), { status, headers: Object.assign({ "content-type": "application/json", "cache-control": "no-store" }, cors(req)) });
  }

  /** TEMPORARY (see CODE_ACCESS): the owner's admin account, for a request that brings the access code. */
  function codeOn(now) {
    if (!CODE_ACCESS.enabled || /^(1|true|yes|on)$/i.test(env("ADMIN_CODE_DISABLED").trim())) return false;
    const until = Date.parse(CODE_ACCESS.until);
    return !isNaN(until) && now < until;
  }
  async function codeUser(code, action) {
    if (!codeOn(deps.now ? deps.now() : Date.now())) throw new AdminError(401, "code_off", "Access codes are switched off. Sign in with your admin Google account instead.");
    const want = (env("ADMIN_CODE_SHA256") || CODE_ACCESS.sha256).trim().toLowerCase();
    if (typeof code !== "string" || code.length > 100 || (await sha256Hex(code.trim())) !== want) {
      if (action !== "me") log.warn("admin: wrong access code");
      throw new AdminError(403, "bad_code", "That access code isn't right.");
    }
    const id = await rpc("admin_code_user", {});
    if (!id) throw new AdminError(503, "no_admin_account", "There's no admin account to act as yet. Sign in with the admin Google account once first.");
    return { id };
  }

  /** The admin's own account, or an AdminError. */
  async function authorize(req, action) {
    const code = req.headers.get("x-admin-code");
    if (code !== null) return codeUser(code, action);
    const m = (req.headers.get("authorization") || "").match(/^Bearer\s+(\S+)$/i);
    if (!m) throw new AdminError(401, "signed_out", "Sign in to use the Admin Panel.");
    let user = null;
    try { user = await store.getUser(m[1]); } catch (_) { user = null; }
    if (!user || !user.id) throw new AdminError(401, "invalid_session", "Your sign-in has expired or isn't valid. Sign in again.");
    const email = String(user.email || "").trim().toLowerCase();
    const confirmed = !!(user.email_confirmed_at || user.confirmed_at);
    const am = user.app_metadata || {};
    const providers = [].concat(am.providers || [], am.provider || [], (user.identities || []).map((i) => i && i.provider));
    const google = providers.indexOf("google") > -1;
    const listed = !!email && confirmed && !user.is_anonymous && (await rpc("admin_check", { p_user: user.id })) === true;
    if (listed && google) return user;
    // "me" is how the app asks whether to show the Admin Panel link: not worth a log line.
    if (action !== "me") { try { await store.rpc("admin_denied", { p_user: user.id, p_action: String(action || "").slice(0, 40) }); } catch (_) { /* never break the reply */ } }
    throw new AdminError(403, "forbidden", listed ? "Sign in with Google (your admin Google account) to use the Admin Panel."
      : "This account can't use the Admin Panel.");
  }

  const ACTIONS = {
    me: (a) => rpc("admin_hello", { p_admin: a }),
    overview: (a) => rpc("admin_overview", { p_admin: a }),
    analytics: (a) => rpc("admin_analytics", { p_admin: a }),
    /** The PE / Health final site at /finals: the last 1, 7, 30 or 90 days. */
    finals: (a, b) => {
      const days = b.days === undefined ? 7 : int(b.days, 1, 90, "days");
      if ([1, 7, 30, 90].indexOf(days) === -1) throw new AdminError(400, "bad_request", "Pick 1, 7, 30 or 90 days.");
      return rpc("admin_finals", { p_admin: a, p_days: days });
    },
    users: (a, b) => {
      const filter = b.filter === undefined ? "all" : b.filter;
      if (FILTERS.indexOf(filter) === -1) throw new AdminError(400, "bad_request", "Unknown filter.");
      return rpc("admin_users", { p_admin: a, p_search: str(b.search, 200), p_filter: filter, p_offset: b.offset === undefined ? 0 : int(b.offset, 0, 1e6, "offset") });
    },
    user: async (a, b) => {
      const u = await rpc("admin_user", { p_admin: a, p_id: uuid(b.id) });
      if (!u) throw new AdminError(404, "not_found", "That account doesn't exist any more.");
      return { user: u };
    },
    ban: (a, b) => {
      const why = reason(b.reason), message = str(b.message, 500);
      if (why === "other" && !message) throw new AdminError(400, "bad_request", "With “Other”, write a message saying why.");
      return rpc("admin_ban", { p_admin: a, p_id: uuid(b.id), p_days: b.days === null || b.days === undefined ? null : int(b.days, 1, 3650, "days"),
        p_reason: why, p_message: message || null, p_note: str(b.note, 500) || null, p_block: b.block === true });
    },
    warn: (a, b) => {
      const why = reason(b.reason), message = str(b.message, 500);
      if (why === "other" && !message) throw new AdminError(400, "bad_request", "With “Other”, write a message saying why.");
      return rpc("admin_warn", { p_admin: a, p_id: uuid(b.id), p_reason: why, p_message: message || null });
    },
    appeals: async (a, b) => {
      const status = b.status === undefined ? "open" : b.status;
      if (["open", "decided"].indexOf(status) === -1) throw new AdminError(400, "bad_request", "status must be open or decided.");
      return { appeals: await rpc("admin_appeals", { p_admin: a, p_status: status }) };
    },
    appeal_decide: (a, b) => {
      const id = Number(b.id);
      if (!Number.isSafeInteger(id) || id < 1) throw new AdminError(400, "bad_request", "That isn't a valid appeal.");
      if (typeof b.accept !== "boolean") throw new AdminError(400, "bad_request", "accept must be true or false.");
      return rpc("admin_appeal_decide", { p_admin: a, p_appeal: id, p_accept: b.accept, p_reply: str(b.reply, 500) || null });
    },
    blocked: async (a) => ({ blocked: await rpc("admin_blocked", { p_admin: a }) }),
    blocked_set: async (a, b) => {
      const add = b.add === undefined ? null : str(b.add, 320), remove = b.remove === undefined ? null : str(b.remove, 64);
      if (!add && !remove) throw new AdminError(400, "bad_request", "Nothing to change.");
      return { blocked: await rpc("admin_blocked_set", { p_admin: a, p_add_email: add || null, p_reason: add ? reason(b.reason || "other") : null, p_remove_id: remove || null }) };
    },
    notice: async (a) => ({ notice: await rpc("admin_notice", { p_admin: a }) }),
    notice_set: async (a, b) => {
      const tone = b.tone === undefined ? "info" : b.tone;
      if (TONES.indexOf(tone) === -1) throw new AdminError(400, "bad_request", "tone must be info, warn or celebrate.");
      if (typeof b.active !== "boolean") throw new AdminError(400, "bad_request", "active must be true or false.");
      const text = str(b.text, 280);
      if (b.active && !text) throw new AdminError(400, "bad_request", "Write the banner's text first.");
      let until = null;
      if (b.until !== undefined && b.until !== null && b.until !== "") {
        const d = new Date(b.until);
        if (isNaN(d.getTime())) throw new AdminError(400, "bad_request", "That isn't a valid date.");
        until = d.toISOString();
      }
      return { notice: await rpc("admin_notice_set", { p_admin: a, p_text: text || null, p_tone: tone, p_active: b.active, p_until: until }) };
    },
    export_users: async (a, b) => {
      const filter = b.filter === undefined ? "all" : b.filter;
      if (FILTERS.indexOf(filter) === -1) throw new AdminError(400, "bad_request", "Unknown filter.");
      return { users: await rpc("admin_users_export", { p_admin: a, p_search: str(b.search, 200), p_filter: filter }) };
    },
    unban: (a, b) => rpc("admin_unban", { p_admin: a, p_id: uuid(b.id) }),
    sign_out: (a, b) => rpc("admin_sign_out", { p_admin: a, p_id: uuid(b.id) }),
    delete: (a, b) => {
      if (!str(b.confirm, 320)) throw new AdminError(400, "confirm", "Type the account's email address exactly to confirm.");
      return rpc("admin_delete_user", { p_admin: a, p_id: uuid(b.id), p_confirm: str(b.confirm, 320), p_reason: str(b.reason, 150) });
    },
    flag: (a, b) => {
      if (["dismiss", "reopen", "add"].indexOf(b.op) === -1) throw new AdminError(400, "bad_request", "op must be dismiss, reopen or add.");
      return rpc("admin_flag", { p_admin: a, p_id: uuid(b.id), p_action: b.op, p_note: str(b.note, 200) });
    },
    flags: (a) => rpc("admin_flags_list", { p_admin: a }),
    ai_member: (a, b) => {
      if (["pause", "restore"].indexOf(b.op) === -1) throw new AdminError(400, "bad_request", "op must be pause or restore.");
      return rpc("admin_ai_member", { p_admin: a, p_id: uuid(b.id), p_action: b.op, p_days: b.op === "pause" ? int(b.days, 1, 3650, "days") : null });
    },
    screening: (a) => rpc("admin_screening", { p_admin: a }),
    screening_set: (a, b) => {
      if (b.block !== undefined && typeof b.block !== "boolean") throw new AdminError(400, "bad_request", "block must be true or false.");
      const add = b.add === undefined ? null : str(b.add, 60), remove = b.remove === undefined ? null : str(b.remove, 60);
      if (b.block === undefined && !add && !remove) throw new AdminError(400, "bad_request", "Nothing to change.");
      return rpc("admin_screening_set", { p_admin: a, p_block: b.block === undefined ? null : b.block, p_add: add || null, p_remove: remove || null });
    },
    admins: async (a) => ({ admins: await rpc("admin_admins", { p_admin: a }) }),
    admins_set: async (a, b) => {
      const add = b.add === undefined ? null : str(b.add, 320), remove = b.remove === undefined ? null : str(b.remove, 64);
      if (!add && !remove) throw new AdminError(400, "bad_request", "Nothing to change.");
      return { admins: await rpc("admin_admins_set", { p_admin: a, p_add_email: add || null, p_remove_id: remove || null }) };
    },
    ai: (a) => rpc("admin_ai", { p_admin: a }),
    ai_set: (a, b) => rpc("admin_ai_set", { p_admin: a, p_patch: validateAiPatch(b.patch) }),
    msa: (a) => rpc("admin_msa", { p_admin: a }),
    msa_delete_post: (a, b) => rpc("admin_msa_delete_post", { p_admin: a, p_post: uuid(b.id) }),
    audit: (a, b) => rpc("admin_audit_list", { p_admin: a, p_offset: b.offset === undefined ? 0 : int(b.offset, 0, 1e6, "offset") }),
  };

  return async function handle(req) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    try {
      if (req.method !== "POST") throw new AdminError(405, "method", "Use POST.");
      if (Number(req.headers.get("content-length") || 0) > MAX_BODY) throw new AdminError(413, "too_long", "The request is too large.");
      const raw = await req.text();
      if (raw.length > MAX_BODY) throw new AdminError(413, "too_long", "The request is too large.");
      let body;
      try { body = JSON.parse(raw || "{}"); } catch (_) { body = null; }
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new AdminError(400, "bad_request", "The request isn't valid JSON.");
      const action = typeof body.action === "string" ? body.action : "";
      const user = await authorize(req, action); // before any action runs
      if (!Object.prototype.hasOwnProperty.call(ACTIONS, action)) throw new AdminError(400, "bad_request", "Unknown action.");
      const out = await ACTIONS[action](user.id, body);
      return reply(req, 200, Object.assign({ ok: true }, out && typeof out === "object" && !Array.isArray(out) ? out : { result: out }));
    } catch (e) {
      if (e instanceof AdminError) return reply(req, e.status, { ok: false, error: e.code, message: e.message });
      log.warn("admin: unexpected", e && e.name);
      return reply(req, 500, { ok: false, error: "server_error", message: "Something went wrong on the server." });
    }
  };
}
