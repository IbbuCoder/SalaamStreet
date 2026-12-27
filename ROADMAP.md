# SalaamStreet Roadmap

What we plan to build after **3.1.3 — A link to the Shop**, in order. This is a plan, not a
promise: nothing planned below exists in the app yet, and there are no dates —
releases ship when they're ready and tested. The same list appears in the app
under About → Updates (`SS.ROADMAP` in `js/content.js`); keep the two in step.

**Status key:** ✅ Completed · 🚧 In progress · 📋 Planned · ⏸ Deferred · ✖ Cancelled

**How to maintain this file**

- Change a status only when it's true in `main`. A release is ✅ only when its
  completion criteria are met and its notes are in `SS.CHANGELOG`.
- When building something reveals a new dependency, or shows that something
  already exists, edit the release here in the same pull request.
- Move work between releases freely; record why in "Changes to the plan".
- Principles that apply to every release: Qur'an, hadith and rulings come from
  cited, trustworthy sources and are never generated; differences of scholarly
  opinion are presented as such; personal data stays on the device unless the
  person signs in; the essentials stay free; no ads.

| Release | Theme | Status |
|---|---|---|
| 2.10 | Modes | ✅ Completed |
| 2.11.0 | NVHS MSA | ✅ Completed |
| 2.11.5 | Modes, made useful | ✅ Completed |
| 2.11.6 | NVHS MSA members | ✅ Completed |
| 2.11.7 | NVHS MSA: join with your school email | ✅ Completed |
| 2.11.8 | Steadier Qibla camera, MSA admins | ✅ Completed |
| 3.0 Beta | SalaamStreet AI (Beta) | ✅ Completed |
| 3.0 | The AI update | ✅ Completed (paid plans ⏸ Deferred) |
| 3.0.1 | Admin Panel | ✅ Completed |
| 3.0.2 | Community Rules, bans you can see, appeals | ✅ Completed |
| 3.0.3 | Fairer bans: sign in and appeal, online features off | ✅ Completed |
| 3.0.4 | MSA announcements for members only | ✅ Completed |
| 3.0.5 | Analytics for admins (anonymous daily visit count) | ✅ Completed |
| 3.0.6 | "How did you hear about us?" for new devices and new accounts | ✅ Completed |
| 3.0.7 | A tidier menu: five pages leave the menus (kept, still open by link) | ✅ Completed |
| 3.1.0 | The dome menu: a new phone bottom bar with a half-dome of shortcuts; Qibla on the Prayer page | ✅ Completed |
| 3.1.1 | An easier-to-spot Qibla button on the Prayer page | ✅ Completed |
| 3.1.2 | Modes are hidden everywhere (kept in the code) | ✅ Completed |
| 3.1.3 | A link to the Shop, and a Shop tab in the Admin Panel | ✅ Completed |
| 3.1 | Personalization | 📋 Planned |
| 3.2 | Qur'an Experience | 📋 Planned |
| 3.3 | Community: mosque pages | 📋 Planned |
| 3.4 | Islamic Learning | 📋 Planned |
| 3.5 | Ramadan Experience | 📋 Planned |
| 3.6 | Advanced Islamic Tools | 📋 Planned |
| 3.7 | Family Ecosystem | 📋 Planned |
| 3.8 | Notifications | 📋 Planned |
| 3.9 | Performance, Security & Polish | 📋 Planned |
| 4.0 | Next-generation SalaamStreet | 📋 Proposal (not scheduled) |

---

## 2.10 — Modes · ✅ Completed

**Goal:** context-specific experiences across SalaamStreet.

Shipped: the Modes architecture (`js/modes.js`, lazy `js/modes/*.js`), Normal,
Travel, Kids, Hajj & Umrah and Mosque modes, mode switching and persistence
(synced when signed in), parent/child profiles with server-enforced
restrictions (`backend/supabase-schema.sql`), and tests for the database rules
(`tests/family.test.js`) and every mode in the browser (`tests/e2e.test.js`).
Release notes: [`docs/release-notes/2.10.0.md`](docs/release-notes/2.10.0.md).
Design notes: [`docs/06-modes.md`](docs/06-modes.md).

Known limits carried forward (each is planned below):

- Mosque information is OpenStreetMap only: no iqamah/Jumu'ah times,
  announcements or events from mosques yet → **3.3**.
- Kids Mode sends no notifications, and parents get no learning reminders → **3.8**.
- A child's device notices that a parent removed it the next time it talks to
  the server (opening the app, saving progress, or after a minute) → **3.9**.
- Travel destinations and saved mosques stay on each device on purpose
  (location privacy); syncing them would need an explicit opt-in → **3.1**.

## 2.11.0 — NVHS MSA · ✅ Completed

**Goal:** a home for the Neuqua Valley High School MSA inside SalaamStreet.

Shipped: the MSA page (`#/msa`, `js/msa.js`) with the club's announcements —
title, text, an optional picture, pinning and an end date — readable without an
account and offline once loaded; the newest "show on Home" announcement as one
slim, hideable card on Home; posting, editing and deleting for the MSA's own
accounts only, checked by the database on every write (`msa_*` in
`backend/supabase-schema.sql`, tested in `tests/msa.test.js`); pictures shrunk
and stripped of location data on the poster's device; nothing in Kids Mode.
Release notes: [`docs/release-notes/2.11.0.md`](docs/release-notes/2.11.0.md).

Not in this release (later, with mosque pages in 3.3): events with "add to
calendar", members-only details, reporting.

## 2.11.5 — Modes, made useful · ✅ Completed

**Goal:** give every mode a point, and make modes easier to use.

Shipped: each mode answers one question inside Home's prayer card (Travel:
how many rak'ahs and when to combine, and a trip end date that brings you home
in one tap; Mosque: one-tap "I'm at the mosque" quiet hour; Hajj & Umrah: the
next step and a tawaf/sa'i round counter); the top-bar badge opens a quick
switcher; a one-row-per-mode picker with Kids Mode moved to the Family page;
the app's own icons with a colour per mode instead of emoji; location errors in
Travel and Mosque Mode shown instead of loading forever. Release notes:
[`docs/release-notes/2.11.5.md`](docs/release-notes/2.11.5.md). Design notes:
[`docs/06-modes.md`](docs/06-modes.md) §5.

## 2.11.6 — NVHS MSA members · ✅ Completed

**Goal:** only real NVHS MSA members see members-only announcements.

Shipped: joining from the MSA page with a full name and either the live
meeting code (6 digits, changes every 10 minutes, shown only to the approver)
or a request the approver decides against a roster kept only in the database;
one approved account per name, with a second claim flagged for an in-person
check; members-only announcements left out by the database for everyone else;
membership until 1 July. Release notes:
[`docs/release-notes/2.11.6.md`](docs/release-notes/2.11.6.md).

Limit: SalaamStreet can't check school accounts (students sign in with
personal ones), so the meeting code and the approver are the proof.

## 2.11.7 — NVHS MSA: join with your school email · ✅ Completed

**Goal:** let real NVHS students on the MSA's list in without any work.

Shipped: a confirmed school email that fits a roster name is a member at
once; the MSA page tells students to sign in with their school email using
the emailed code, not Google; a simpler Manage page (at-a-glance numbers, only
what needs you on top, the list with joined / not joined yet and search);
Google sign-in always asks which account to use. Release notes:
[`docs/release-notes/2.11.7.md`](docs/release-notes/2.11.7.md).

Next (when they want it): teachers and MSA exec helping to manage members
and posts — shipped early, in **2.11.8**.

## 2.11.8 — Steadier Qibla camera, MSA admins · ✅ Completed

**Goal:** a Qibla camera that doesn't jump, and MSA admins who run the MSA
themselves.

Shipped: the iPhone heading no longer swings round when the phone is held
upright; the camera view's text, Kaaba marker, arrow and "raise your phone"
change only past a margin; camera mode opened from a link or a reload gets
the Qibla once the location arrives. One list of MSA admins (only they post);
admins add students by name and email and add or remove admins in the app;
the Manage page gains "approve all on the list", a new-announcement button,
joined-this-week, filters and a CSV download. Release notes:
[`docs/release-notes/2.11.8.md`](docs/release-notes/2.11.8.md).

## 3.0 — The AI update · ✅ Completed

Shipped in 3.0.0: SalaamStreet AI out of beta, free for everyone with an
account — answers built on the app's own verified Qur'an, tafsir and hadith
text (ayahs mentioned in a question, `/tafsir`, `/hadith`), shown under each
answer, ayah links in answers, "Ask SalaamStreet AI" from the tafsir sheet,
follow-up suggestions, read aloud, saving a conversation on the device, and
👍/👎 ratings reported to the Lab as counts only.
Release notes: [`docs/release-notes/3.0.0.md`](docs/release-notes/3.0.0.md).
Paid plans and payments are ⏸ deferred (see stages 5–8 and "Changes to the
plan"): nothing free got a new limit, and billing stays off.

**Goal:** SalaamStreet AI — an Islamic AI tutor that helps with Qur'an and
tafsir study, questions about Islam, learning and planning, honest about its
sources and never issuing rulings. The essentials stay free for everyone; the
AI features, which cost money to run, come with optional plans.

**Free — $0/month, always.** Everything free today stays free, with no ads and
no new limits: prayer times and reminders, the Qibla, the mosque finder, the
Qur'an with audio, translations and tafsir, Offline Qur'an, prayer check-ins,
duas, dhikr, hadith, the Islamic calendar, Stories, every Mode, Kids Mode and
the Family page, an account with sync, and the NVHS MSA page.

**Planned paid plans** (none is available yet; features are plans, not claims;
no plan is "unlimited"):

| Plan | Price | Planned |
|---|---|---|
| **Plus** | $4.99/month | Islamic AI tutor; Qur'an study and tafsir help where reliable content is available; personal study notes and saved research; learning and worship planning; a set AI allowance |
| **Pro** | $7.99/month | Everything in Plus; more extensive, source-aware research; organization and planning tools; family study spaces; Hajj and Umrah planning; a higher AI allowance |
| **Max** | $9.99/month | Everything in Pro; the highest AI and research allowances; larger research projects and multi-document analysis; more collaboration and family features |

**Stages**

1. ✅ A private, admin-only AI Testing Lab with real Gemini replies, checked on
   the server, with limits and an emergency switch
   ([`backend/README-ai.md`](backend/README-ai.md)). Not public.
2. ✅ **3.0 Beta:** SalaamStreet AI open to everyone with an account, at
   `#/ai` — Islamic questions only, app-data commands, a daily allowance per
   person, and a fair waiting list when it's busy. Plans are still off.
   Notes: [`docs/release-notes/3.0.0-beta.md`](docs/release-notes/3.0.0-beta.md).
3. ✅ **3.0.0:** better usage reporting (helpful/not-helpful counts in the
   Lab) and source-aware answers quoting the app's own verified Qur'an,
   tafsir and hadith data. Optional secure document testing is ⏸ deferred
   with the paid plans (it's a Max feature).
4. 🚧 Plan entitlements checked on the server — prepared in
   `backend/functions/ai-lab/plans.js` with billing off, so everyone is on Free.
5. ⏸ Build and test Plus features. 6. ⏸ Pro. 7. ⏸ Max.
8. ⏸ Payments (Stripe test mode first) — only when we decide to start billing.

**Rules:** AI answers never invent Qur'an verses, hadith, quotations or
citations, say when something is unverified, present differences of scholarly
opinion fairly, and never issue rulings. Conversations aren't published or
stored by default. Plans are enforced on the server.

**Risks:** charging for something people already use for free; AI accuracy on
religious questions; API costs; payment and tax rules.
**Completion criteria (met for 3.0.0, with plans deferred):** what's free is
listed in `backend/functions/ai-lab/plans.js` and the app; nothing that was
free gets a new limit; allowances are enforced on the server. **When paid
plans resume:** a public list of exactly what's free and what's paid;
nothing that was free gets a new limit; allowances enforced on the server;
payments handled by a trusted provider (we never see card details); cancelling
is easy and keeps your data.

## 3.0.1 — Admin Panel · ✅ Completed

A private Admin Panel (`#/admin`) on the website and in the iPhone app:
overview, users (ban, unban, sign out everywhere, flag, pause SalaamStreet AI,
delete), flags and sign-up screening, SalaamStreet AI's switches, the NVHS
MSA's posts, the admin list and a log of every admin action.
**Completion criteria (met):** only admins signed in with Google get in, and
the server and the database both check; admins never act on themselves or
each other; every action is logged; admins see counts, never anyone's
content. Notes: [`docs/release-notes/3.0.1.md`](docs/release-notes/3.0.1.md).

## 3.0.2 — Community Rules · ✅ Completed

Community Rules everyone agrees to; warnings and bans with a reason and
message the person sees; bans and "sign out everywhere" that work at once;
appeals; blocked emails, bulk actions, CSV downloads and a Home banner in the
Admin Panel. Notes: [`docs/release-notes/3.0.2.md`](docs/release-notes/3.0.2.md).

## 3.1 — Personalization · 📋 Planned

**Goal:** SalaamStreet adapts to each person's preferences.

**Proposed features:** a personalized Home with cards you can show, hide and
reorder; favourite tools and custom shortcuts (building on each mode's quick
links); clearer account preferences; an opt-in to sync travel places and saved
mosques; more notification choices; better mode suggestions (still dismissible,
still never inferred from sensitive signals).

**Dependencies:** the mode registry in `js/modes.js` (quick links and Home
blocks are already data); new synced keys in `js/sync.js`.
**Risks:** a cluttered Home; settings sprawl; sync conflicts on card order.
**Completion criteria:** Home layout is customizable per mode, persists and
syncs; defaults unchanged for people who never customize; tests cover
ordering conflicts across devices.

## 3.2 — Qur'an Experience · 📋 Planned

**Goal:** make reading, listening and learning the Qur'an more cohesive.

Much already exists (114 surahs, juz navigation, bookmarks with folders and
notes, resume, 4 reciters, speed/repeat, translation search, 9 translation
languages, reading plans, memorize mode, Offline Qur'an). This release joins
it up rather than rebuilding it.

**Proposed features:** reading history; more than one translation side by
side; a broader reciter list; improved audio controls with range repeat
(ayah A to B); memorization progress per surah; better search (Arabic and
transliteration).

**Dependencies:** AlQuran Cloud editions; Islamic Network audio CDN coverage
per reciter; Offline Qur'an storage limits.
**Risks:** licensing of additional translations and recitations; storage on
small phones.
**Completion criteria:** every new text or audio source is verified and
attributed; offline behaviour unchanged or better; no regressions in the
existing reader tests.

## 3.3 — Community: mosque pages · 📋 Planned

**Goal:** better access to mosques and their events.

Already in the app (2.11.0): the NVHS MSA page with announcements, posting
limited to the MSA's own accounts by the database.

**Proposed features:** mosque pages built the same way, with verified Jumu'ah
and iqamah times, event calendars ("add to calendar") and announcements;
reporting; event discovery. Mosque Mode reads these when a mosque has a page —
today it shows an honest empty state.

**Dependencies:** a verification process for who may publish for an
organization; moderation; new tables with RLS; Mosque Mode (`js/modes/mosque.js`).
**Risks:** impersonation and inaccurate times; moderation workload; Kids Mode
must never show community content unless a parent allows it.
**Completion criteria:** only verified organization admins can publish;
published data shows its source and last update; reporting and takedown
work; Kids Mode stays free of community content by default.

## 3.4 — Islamic Learning · 📋 Planned

**Goal:** a structured learning experience for all ages.

**Proposed features:** organized learning paths (beginner foundations,
prayer, Seerah, Prophets, Islamic history, hadith); lessons, quizzes and
flashcards built on the components Kids Mode introduced; progress for
signed-in adults; Kids Mode reuses the same lessons at age-appropriate levels.

**Dependencies:** Kids Mode content model (`js/modes/kids.js`); Stories;
Hadith library; Knowledge tab.
**Risks:** religious accuracy at scale — every lesson needs a source and
review; age-appropriateness.
**Completion criteria:** each lesson cites its sources; content reviewed by
someone qualified before release; progress stored per person (and per child).

## 3.5 — Ramadan Experience · 📋 Planned

**Goal:** a polished seasonal Ramadan experience — a seasonal feature, not a
sixth mode.

Already in the app: a Ramadan card with suhoor/iftar times and a countdown,
and a fasting log.

**Proposed features:** a Ramadan dashboard; Qur'an goals for the month;
Ramadan calendar; daily duas and dhikr; Laylat al-Qadr information (with
scholarly views on the date); an Eid countdown; optional Ramadan reminders.

**Dependencies:** prayer times using the person's location and calculation
method (including Imsak); 3.8 for reminders.
**Risks:** moon-sighting differences — dates must be presented as approximate
and adjustable.
**Completion criteria:** suhoor/iftar always follow the chosen location and
method; date differences explained; works offline once opened.

## 3.6 — Advanced Islamic Tools · 📋 Planned

**Goal:** expand and improve the tool collection.

Already in the app: Qibla compass and camera mode, Islamic calendar, prayer
times and tracker, dhikr counter, mosque finder.

**Proposed features:** a Hijri ↔ Gregorian date converter; a zakat calculator
(with the nisab basis and madhhab differences explained); fasting tools;
better tool search; more tools working offline.

**Dependencies:** a reliable source for gold/silver prices (or manual entry).
**Risks:** zakat and nisab differ between scholars; prices go stale.
**Completion criteria:** every calculation states its assumptions and
sources; results reproducible in tests.

## 3.7 — Family Ecosystem · 📋 Planned

**Goal:** grow the parent-managed Kids experience into a family platform.

**Proposed features:** a richer family dashboard and progress summaries;
shared family learning activities and goals; finer parental controls (per
lesson, time limits); family-friendly Ramadan tools; optional family event
planning.

**Dependencies:** 3.4 learning paths; 3.5 Ramadan; the family tables and
`family_*`/`kid_*` functions from 2.10.
**Risks:** children's privacy — keep data minimal; never add social features
between families.
**Completion criteria:** every new piece of child data is justified and
deletable; authorization tests extended for each new function.

## 3.8 — Notifications · 📋 Planned

**Goal:** notifications that are useful, configurable and never spam.

Already in the app: prayer reminders (in-app and, when set up, Web Push when
the app is closed), Friday Al-Kahf, morning/evening adhkar and Qur'an-goal
reminders; Quiet Mode holds back non-prayer reminders.

**Proposed features:** Jumu'ah reminders for your mosque; Qur'an and learning
reminders (including parent-set reminders for a child); event and MSA
announcements (after 3.3); custom schedules; one place for all notification
preferences; better delivery reliability.

**Dependencies:** the push server (`backend/functions/send-reminders`);
3.3 for events.
**Risks:** notification fatigue; platform limits (iOS web push requires an
installed app).
**Completion criteria:** every notification type is opt-in and individually
switchable; rate limits prevent bursts; Quiet Mode respected.

## 3.9 — Performance, Security & Polish · 📋 Planned

**Goal:** prepare SalaamStreet for its next major stage.

**Planned work:** faster loading and smaller scripts; caching and offline
improvements; PWA polish; an accessibility review with assistive-technology
users; navigation and search polish; a security review (including the family
functions and device tokens — e.g. revoking a child's device instantly via
realtime, and token rotation); API and database performance; error handling;
cross-device testing; bug fixes.

**Dependencies:** none beyond the releases before it.
**Risks:** polishing without measuring.
**Completion criteria:** measured improvements (load time, bundle size,
Lighthouse/axe scores) recorded before and after; no open high-severity
security findings.

## 4.0 — Next-generation SalaamStreet · 📋 Proposal (not scheduled)

**Goal:** evaluate a larger evolution after the 3.x series.

**Possible directions:** more intelligent personalization; advanced Islamic
search; a carefully sourced Islamic assistant; deeper Qur'an and learning
experiences; more capable community tools; smarter Modes; wider offline
support; a better mobile experience; possibly native mobile apps.

These are proposals, not commitments. Each must be weighed against
feasibility, safety (especially anything that could produce religious content
— it must only quote and cite verified sources, never generate rulings),
cost, privacy, user feedback and the existing architecture before it is
scheduled.

---

## Changes to the plan

- **3.0.1 added an Admin Panel** (October 2026), not in the original plan:
  an account with a slur in its email signed up and the only way to deal
  with it was SQL. It ships as a patch so 3.1 stays Personalization. Notes:
  [`docs/release-notes/3.0.1.md`](docs/release-notes/3.0.1.md).

- **3.0.0 shipped without paid plans** (October 2026). SalaamStreet AI left
  beta as a free feature for everyone with an account, with verified-text
  answers and ratings. Plus, Pro, Max, payments and document testing are
  deferred until we decide to start billing; nothing free changes.

- **3.0 is the AI update** (SalaamStreet AI), with optional Plus ($4.99),
  Pro ($7.99) and Max ($9.99 a month) plans for the AI features that cost
  money to run, so everything else stays free. Work starts with a private AI
  Testing Lab.
  Personalization and everything after it moved to 3.1–3.9.
- **2.10:** the earlier plan called this release "SalaamStreet Kids". It became
  "Modes", with Kids Mode as one of five modes.
- **MSA + Community** was planned as 2.11.0; it is now **3.3 Community**,
  together with mosque pages, because Mosque Mode (2.10) needs the same
  verified-organization foundation.
- **Ramadan** stays a seasonal experience (3.5), not another mode.
- **2.11.0 became NVHS MSA** (October 2026): the MSA's announcements were
  wanted sooner, so they shipped on their own; mosque pages stay in **3.3**,
  built on the same tables. Personalization moved to **3.1** and everything
  after it moved down one; Islamic Learning now follows mosque pages.
- **2.11.6 NVHS MSA members** was added so members-only details (rooms, times,
  photos) reach only real members.
- **2.11.5 Modes, made useful** was added after feedback that the 2.10 modes
  looked busy and didn't change much (see `docs/06-modes.md` §5).
