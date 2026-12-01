# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Vite dev server with HMR — serves index.html, admin.html, owner.html, privacy.html
npm run build    # production build to dist/ — one bundle per entry, see "Two apps" below
npm run preview  # serve the built dist/
npm run lint     # oxlint (NOT eslint — config is .oxlintrc.json)
npm run e2e -- --workers=1  # all Playwright projects; one worker when SUPABASE_IT_* is set (integration specs share one DB) — PW_CHANNEL=msedge to use an installed browser
npm run add-master -- masters/<name>.json [--dry-run] [--no-legacy-bots]  # salon + bots + settings + services in one go (see «Salons»)
npm run dev:login -- --setup                     # once per local stack: dev salon "sandbox" (master «Ирина Тестова»), its fake bots in the local Vault, services, an owner row
npm run dev:login -- [client|cabinet|owner] [--id N]  # signed "#tgWebAppData=…" link into "sandbox" (never main/beta — those belong to the integration tests); refuses unless VITE_SUPABASE_URL is localhost (.env.local); valid 1 h
npx playwright test --project=unit         # pure modules (_shared/*, money, master-config), plain Node
npx playwright test --project=integration --workers=1  # real Edge Functions + RLS, local Supabase (see below)
```

All tests are Playwright, in three projects (`playwright.config.js`):

- **`mobile-chromium`** (UI, `e2e/cabinet`, `e2e/miniapp`, `e2e/owner`) — runs against its
  **own** Vite server (port 5179) built with a fake `VITE_SUPABASE_URL`, and
  `e2e/support/fake-supabase.js` answers the `api` routes (`auth`, `invite`,
  `master-notify`, `analytics`, `owner`), Auth,
  PostgREST and RPC in the browser, for `admin.html` (`cabinet` fixture), `index.html`
  (`miniapp` fixture) and `owner.html` (`owner` fixture). `withTelegram(page, user)`
  (fixtures.js) stubs `window.Telegram.WebApp` with a fake `initData`
  (`"e2e:<telegram id>"`) — the fake does **not** check signatures. Never point these at
  the real project from `.env`, it would write test clients into the master's base. The
  fake fails the test on any request it doesn't handle; extend it when a new flow reads
  or writes a new table.
- **`unit`** (`e2e/unit`) — the pure modules: `_shared/*.js` (initData, analytics,
  reminders, master-notify, client-bot, bot-setup, owner, salon-bots), `src/money.js`,
  `scripts/master-config.mjs`. The initData spec signs its fixtures with its own
  `node:crypto` code (never with the module under test).
- **`integration`** (`e2e/integration`) — the real Edge Functions (`api`: `/api/auth`, `/api/bot`, `/api/invite`, `/api/master-notify`, `/api/analytics`, `/api/owner`; `send-reminders`), PostgREST and
  the RLS from `schema.sql`, on a **local** Supabase in Docker (`npx supabase start …`,
  then `SUPABASE_IT_URL`/`SUPABASE_IT_ANON_KEY`/`SUPABASE_IT_SERVICE_KEY` from
  `npx supabase status -o env`; exact commands in `e2e/integration/support.js`). Skipped
  without those variables; refuses a non-localhost URL; wipes bookings and clients.
  `supabase/config.toml` exists only for this stack: it seeds from `schema.sql` and holds
  **fake** bot tokens the tests sign with, plus the fake cron secret of `send-reminders` and a
  `TELEGRAM_API_URL` pointing at the Bot API stub that `e2e/integration/reminders.spec.js`
  serves on the host (`host.docker.internal:54399`). Run the integration project with
  `--workers=1`: its files share one database.

## Architecture

Three Telegram Mini Apps in one repo, one React 19 + Vite 8 codebase:

- **The client** (`index.html` → `src/main.jsx` → `src/App.jsx`) — where a customer
  browses services, submits a booking request and moves or cancels their own bookings.
  **The whole app sits behind Telegram sign-in** — no form, no password, no e-mail:
  the signed `initData` goes to the `/api/auth` route on launch
  ([AuthScreen.jsx](src/screens/AuthScreen.jsx) only explains failures). Every account
  it creates has the role `user` (see "Accounts and roles" below). No Supabase writes
  except new bookings and the client's own `cancel_own_booking`/`reschedule_own_booking`.
- **The cabinet** (`admin.html` → `src/admin/main.jsx` → `src/admin/AdminApp.jsx`) —
  where the master signs in to manage her schedule, requests and prices. Completely
  separate bundle, separate CSS (`src/admin/admin.css`, not `src/index.css`), separate
  Telegram Mini App / bot menu button. **Never import client screens into `src/admin/`
  or vice versa** — see "Two apps" below for what's shared and what isn't.
- **The owner console** (`owner.html` → `src/owner/main.jsx` → `src/owner/OwnerApp.jsx`) —
  an overview for the **mini-app owners** (whoever runs this deployment and connects
  masters), never for masters or clients, plus connecting, disabling and deleting a
  master (salon). Its own bot, bundle and CSS; see «The owner console» below.

Supabase holds salon content (services, prices, working hours, address, the «Важная
информация» blocks) so the master can edit it from the cabinet instead of editing code,
**and client bookings** — the server is the client's only record of their bookings,
tied to their account (see "The delivery model" below).

### The delivery model (the thing to understand first)

A booking is a *request*, never a confirmed appointment. When a client submits one:

1. It is inserted into Supabase's `bookings` table via
   [`createBooking`](src/bookings.js) and **awaited** — the server stamps the row with
   the caller's account (`user_id = auth.uid()`, set by `guard_client_booking()`).
   There is no client-side copy: that row *is* the booking, for the cabinet and for
   the client's «Мои записи». If the insert fails or times out, nothing is sent — the
   confirm step shows the error (the trigger's Russian message when it rejects) and
   the button turns into «Повторить». **A retry never makes a second row**: the draft
   carries one `requestKey` (uuid, `newRequestKey()`, reset by `home()`/a new booking),
   sent as `bookings.request_key`, unique per account (`bookings_user_request_uq`). A
   retry first asks `findSavedRequest(key)` (the lost-response case: the row is there,
   and fresh `busy_slots` already show its slot as taken), and an insert that still
   hits 23505 reads the saved row instead. `submit()` is also locked by a ref, not
   only by `sending` state. Without this a 5 s timeout + «Повторить» gave the master
   two identical requests and two notifications.
2. [`notifyMaster(id)`](src/bookings.js) calls the `/api/master-notify` route
   ([supabase/functions/api/master-notify.ts](supabase/functions/api/master-notify.ts))
   with the client's JWT (2 s cap, result ignored), and the app returns home with a
   toast. The route reads the row **as the caller** (RLS — someone else's id is 404),
   writes only about a fresh (`created_at` < 5 min) `status = 'new'`,
   `source = 'client'` row, and the salon's **cabinet bot** (the client bot when the
   salon has no cabinet bot) sends `masterNotifyMessage()`
   ([_shared/master-notify.js](supabase/functions/_shared/master-notify.js), unit-tested)
   to every `role = 'master'` profile of the salon. **No database state**: no
   "notified" column, no retry, no write-access prompt in the cabinet (the master owns
   the bot and has started it) — a failed send (403, network) is only logged, and the
   request is still in «Заявки». Repeats of one id are dropped per function instance.
   The client opens no chat for a **new** booking: no `sendToMaster`, no preview, no
   «Скопировать текст».

Reschedules (`rescheduleMyBooking`), the client's own cancellations and the waitlist
go through the client instead — saved first, then [`sendToMaster`](src/telegram.js) opens
`https://t.me/<логин мастера>?text=…` through `WebApp.openTelegramLink`, and the client
sends the message themselves.

Consequences that constrain every change here:

- **`openTelegramLink` closes the Mini App.** Anything that must be saved is saved
  *before* the call — never after it, never in a `.then()` chained onto it. See
  `submit()` in [src/screens/BookingScreen.jsx](src/screens/BookingScreen.jsx).
- **`?text=` prefill is deep-link behavior, not a documented Mini App API**, and can
  silently fail. Every screen that sends through it (reschedule, cancel, waitlist)
  therefore also renders the exact message in a `.msg-preview` block with a
  «Скопировать текст» fallback. Don't remove that.
- **A decision travels back, but only as a status — there is no push.** The master
  approves (`status` → `'ok'`), moves, or declines/cancels (`'cancelled'`,
  `cancelled_by = 'master'`) in the cabinet. The client reads its own rows directly
  (`bookings_select_own`: `user_id = auth.uid()`) through
  [`refreshMyBookings()`](src/bookings.js) — on launch, on return to the tab
  (`App.jsx`), when «Мои записи» mounts and on each poll while home or «Мои записи» is
  open, concurrent calls joined. Changes since the client last looked are shown as a
  toast — the client's only "notification". "Last looked" is a per-account
  `localStorage` map (`vs_seen_v1:<user id>`, id → status/day/time/duration/price/
  service): **not** a copy of the bookings — losing it only costs one toast, and a
  device that has never seen a booking shows no toast for it. A row that disappears
  (the master deleted the client) is reported as a cancellation.
- **Bookings from the Mini App are never hard-deleted by the cabinet.** «Отклонить»,
  the sheet's «Отменить запись» and the trash icon all go through `cancelBooking()`
  ([src/admin/api.js](src/admin/api.js)): a row with a `user_id` becomes
  `status = 'cancelled'`, one without (the master's own) is deleted as before. A client
  cancelling in «Мои записи» calls `cancel_own_booking(id)` (which also checks
  `user_id = auth.uid()`) **before** `sendToMaster`, and only offers the message when
  it succeeded; the row becomes `cancelled`/`client` with `cancel_seen = false` and
  shows in «Заявки» → «Отмены» until the master taps «Понятно». There's no push toward
  the cabinet either: it polls `bookings` + `clients` every `VITE_ADMIN_POLL_SECONDS`
  (default 20) while visible
  (`pollAdminData()` in [src/admin/store.js](src/admin/store.js), skipped while a poll
  is in flight) and reloads them on return to the tab (`AdminApp.jsx`) — that's how new
  requests and client cancellations appear without a reload. Cancelled rows free
  the slot (`busy_slots`, `free_slots` skip them), can't be approved or edited, and
  `store.js` strips them from `bookings` in one place (`splitBookings`) — no section
  filters them itself.
- The client's slot list hides server-side busyness read from the `busy_slots` view —
  every request (the client's own included), bookings the master entered herself, and
  slots she closed by hand in the cabinet. The client reads only its *own* `bookings`
  rows (see below); `busy_slots` exposes day/start/duration only, no names.
  Two clients racing on the same slot is still possible — there is no reservation, only
  a read — but the window is the seconds between two refreshes. The master resolves
  any collision by hand in the cabinet.
- **Reminders are the one message the server sends by itself.** pg_cron
  (`supabase/reminders-cron.sql`, run once by hand, **not** part of `schema.sql`, so the
  test stack never fires it) POSTs every 10 min to the `send-reminders` Edge Function
  ([supabase/functions/send-reminders/](supabase/functions/send-reminders/index.ts),
  `x-cron-secret` = `REMINDERS_CRON_SECRET`, `--no-verify-jwt`). It calls
  `claim_due_reminders()` (service role only): `status = 'ok'` bookings with a `user_id`,
  starting in `(now + 30 min, now + settings.reminder_hours]` (0 = off, set in the
  cabinet's «Настройки» → «Напоминания»), whose profile has `reminders` and no
  `bot_unreachable_at`. It stamps `reminded_at` **before** sending
  (`for update skip locked`), so overlapping runs never double-send, and then sends
  `sendMessage` from the **client bot** to `profiles.telegram_id`. Telegram's answer
  decides the rest ([_shared/reminders.js](supabase/functions/_shared/reminders.js), unit-tested):
  403 → `mark_bot_unreachable(salon, telegram id)` (that salon's account only — another
  salon's bot may still reach the person), 429/5xx/network → `release_reminder`, other
  4xx → dropped.
  Moving a booking (any path) clears `reminded_at` via the `bookings_reset_reminder`
  trigger. A bot may only write to someone who allowed it: the client's «Напоминать о
  записи» switch in «Мои записи» calls `requestWriteAccess()` (6.9+) before
  `set_reminders(true)`; `/api/auth` clears `bot_unreachable_at` when the signed
  initData carries `allows_write_to_pm`. Reminders are a purpose in the 152-ФЗ policy
  ([src/legal.js](src/legal.js)) — dropping or widening them means bumping `POLICY_VERSION`.
- **The cabinet opens a chat only with a Mini App client who has a Telegram username**
  (`canMessageClient()` in [src/admin/api.js](src/admin/api.js): `user_id` **and**
  `client_username`, which for Mini App requests comes from the verified profile).
  After «Подтвердить»/«Отклонить» in «Заявки», a save in the sheet
  that confirms, moves or changes the service, the sheet's «Отменить запись» and the
  trash icon (upcoming bookings only), it calls `openChatWith(username, text)`
  ([src/telegram.js](src/telegram.js)) with the `clientMessage()` text
  ([src/admin/messages.js](src/admin/messages.js)) — the mirror image of `sendToMaster`.
  `openTelegramLink` usually **closes the cabinet**, so the same rule as the client's
  `submit()` applies: the write goes first, the chat opens only on `res.ok`, never in a
  `.then()` of it. Everyone else — the master's own bookings, clients without a username
  — gets a toast and the sheet's preview + «Скопировать»; the cabinet never calls
  `sendToMaster` itself.

### Two apps: what's shared, what's isolated

| | Client (`src/`, `index.html`) | Cabinet (`src/admin/`, `admin.html`) |
|---|---|---|
| Auth | Telegram `initData` → `/api/auth` → Supabase session, **in memory only**; role `user` | the same, through the cabinet bot; data only for role `master` |
| Reads | `settings`, `services`, `days_off`, `days_open`, `info_blocks`, `busy_slots` (own salon, signed in), own `profiles` row, own `bookings` rows (`user_id = auth.uid()`) | those, plus `bookings`, `blocked_slots`, `client_stats`, `client_comments`, `free_slots()` (master only, own salon) |
| Writes | its own rows into `bookings`, `cancel_own_booking(id)`, `reschedule_own_booking(id, day, start)`, `set_reminders(enabled)` (its own `profiles.reminders` only) — never `profiles` directly; invitations are answered in the bot, not the app | everything, incl. its own confirmed bookings via `create_master_booking()`, invitations via the `/api/invite` function — never `profiles` |
| CSS | `src/index.css` | `src/admin/admin.css` — its own token layer, duplicated on purpose |
| UI primitives | `src/ui.jsx` | `src/admin/components/Icons.jsx` — its own small icon set, duplicated on purpose |

Shared as plain imports (both apps use these as-is, no duplication):
[src/supabase.js](src/supabase.js), [src/theme.js](src/theme.js),
[src/telegram.js](src/telegram.js), [src/money.js](src/money.js), and from [src/schedule.js](src/schedule.js) the
date/time helpers (`dateKey`, `toMinutes`, `toHHMM`, `labelForKey`) and the
"which hours does this date have" rule (`hoursForDay`, `toDaysOpen` — see «Days off
and one-off open days» below) and the several-services helpers (`MAX_SERVICES`,
`pickServices`, `combineServices` — see «Several services in one booking») — but **not**
`buildSlots`/`buildDays`/`serverBusyFor`/`isPast`, which are shaped around the client's
booking flow, not the cabinet's day/week/month calendar
([src/admin/calendar.js](src/admin/calendar.js) has the cabinet's own equivalents).

### Telegram integration

- The WebApp SDK is loaded from a `<script>` tag in [index.html](index.html),
  [admin.html](admin.html) and [owner.html](owner.html) — not as an npm dependency. It is
  reached only through the `window.Telegram.WebApp` global — no import, no types. Keep
  that script **synchronous and above** the module script in each file; that ordering is why
  `window.Telegram` exists at first render.
- `window.Telegram` is `undefined` in a normal browser. Every access is optional-chained
  and must stay that way, otherwise plain-browser development breaks — the cabinet in
  particular is routinely opened from a desktop browser, not just Telegram.
  [src/telegram.js](src/telegram.js) is the single wrapper — add new SDK usage there,
  gated by `atLeast("<version>")`, with a browser fallback.
- `BackButton` is wired in [src/App.jsx](src/App.jsx) as **three separate effects**:
  `onClick`/`offClick` subscription (once, `back` is a dependency-free `useCallback`),
  visibility keyed on `stack.length`, and a `hide()` on unmount. Merging them
  re-subscribes on every navigation and misbehaves under `React.StrictMode`. The cabinet
  has no BackButton wiring — it's a single scrolling page, not a stack.
- `initDataUnsafe` is unverified client data — fine for the greeting and the signature
  line of a message the client sends themselves, nothing else. Identity comes only from
  the **signed** `initData` string (`initData()` in telegram.js), which the client never
  interprets: it goes as-is to the `/api/auth` route, which checks the HMAC
  with the bot token and `auth_date` freshness
  ([supabase/functions/_shared/telegram-init-data.js](supabase/functions/_shared/telegram-init-data.js)).
  A booking's name/username come from `profiles` (written by that function from verified
  data), never from the request body. Bot tokens live in Supabase Vault (see «Salons»
  below) — never in a table, never in the client.

### Salons (tenants) — the boundary above every other rule

One deployment serves several masters. A **salon** is a master, her clients and her
content (`public.salons`: `id`, `slug`). **Every** salon table — `settings`,
`services`, `days_off`, `days_open`, `info_blocks`, `clients`, `client_comments`,
`bookings`, `blocked_slots`, `profiles` — has `salon_id not null`, and every policy,
view and function filters by `current_salon_id()` (the caller's `profiles.salon_id`;
`null` for anon/non-Telegram, which matches nothing). A master and her clients never
see another salon: reads are filtered (200 `[]`), master RPCs on a foreign id behave
as "not found" (`delete_client` → zeros), client RPCs → 403.

- **The bot decides the salon.** Each salon has its own client (and cabinet) bot.
  Their tokens and the client bot's webhook secret live in **Supabase Vault**
  (`vault.secrets`, names `salon_bot:<salon id>:client|cabinet|webhook`), put there by
  the owner console (`set_bots`, see «The owner console») or `add-master` through
  `owner_set_salon_bots()`. `public.salon_bot_secrets` holds only what's safe to show —
  bot ids (unique across **all** bots of all salons: one bot, one salon), usernames,
  the Telegram setup result; it and `master_claims` are service role only (RLS on, no
  policies, revoked). Functions read tokens through `salonBots(slug)` (async) in
  `_shared/server.ts` → `salon_bot_tokens()` (service role only), cached per function
  instance for 60 s — a replaced token reaches other instances within a minute.
  **Legacy fallback:** a salon with no Vault row is read from the Edge Function secret
  `SALON_BOTS` (JSON keyed by slug — `{"main": {"client": "…", "cabinet": "…",
  "webhook_secret": "…"}}`, parsed once per instance by
  [_shared/salon-bots.js](supabase/functions/_shared/salon-bots.js), pure,
  `e2e/unit/salon-bots.spec.js`; a malformed entry drops only that salon). The console's
  «Перенести» (`import_env_bots`) copies those entries into Vault with the same tokens
  and webhook secret; after that the secret can be unset. The tests' `config.toml`
  uses `SALON_BOTS` for `main`/`beta`, so the fallback stays covered.
  The bot's Mini App URL carries `?salon=<slug>` (the console sets the menu buttons
  itself); `salonSlug()` (`src/supabase.js`) sends it to `/api/auth`,
  which validates `initData` **only** against that salon's tokens — the slug is a hint,
  a wrong one is just a failed HMAC (401). No slug → salon 1 (`slug = 'main'`).
- **One account per Telegram id per salon.** Every account (`auth.users` + `profiles`)
  belongs to exactly one salon — the one whose bot signed the `initData`.
  A person in two salons (a master in hers and a client of another master, or a client
  of two masters) has **two accounts**, unique on `(salon_id, telegram_id)`
  (`profiles_salon_telegram_uq`): each with its own `auth.uid()`, role, consent,
  bookings and `bot_unreachable_at`. Nothing is shared but the Telegram id. That's
  why RLS and `current_salon_id()` never deal with "which salon now". Master in A
  is `'user'` in B by construction. Code that looks a person up by `telegram_id`
  must also filter by `salon_id`, or `maybeSingle()` breaks on the second account.
  `/api/auth` writes `profiles.salon_id` on first login to that salon. Never let the
  client or the cabinet write `salon_id`: it comes from the column default
  `current_salon_id()`, the policies' `with check` verify it, and
  `guard_client_booking()` overwrites it for client requests.
- **Cross-row references are composite FKs with `salon_id`**: booking → service,
  client, account (`profiles(salon_id, id)`); client → account; comment → client. That's
  what stops a master from writing another salon's `user_id` into her booking (it would
  appear in that client's «Мои записи»). Keys are per salon:
  `services (salon_id, id)`, `days_off`/`days_open (salon_id, day)`,
  `blocked_slots (salon_id, day, start_min)`, `settings (salon_id)`,
  `clients_salon_username_uq`, `bookings_no_overlap_ok` (two salons can confirm the
  same hour). `clients.user_id` stays globally unique. Advisory locks are keyed
  `bookings:<salon>:<day>`; the client rate cap is per salon.
- `security definer` code bypasses RLS, so it filters by salon **explicitly**
  (`link_booking_client`, `delete_client`, `busy_slots`, `hours_for_day`,
  `assert_client_slot`). Any new definer function or view must do the same.
  The **one deliberate exception** is `owner_overview()` (the owner console, below):
  service role only, counts only.
- Content is **not public**: anon reads nothing, `content.js` loads only after
  sign-in, and its cache key is per salon (`vs_content_v1:<slug>`).
- Reminders: `claim_due_reminders()` returns `salon_id`; `send-reminders` sends each
  salon's rows with that salon's client bot (429 on one bot doesn't stall another).
  `/api/bot` webhooks are `…/api/bot?salon=<slug>` with that salon's secret.
- A new salon — **the owner console, no terminal**: «Подключить мастера» (slug +
  name) → paste the bot tokens the master made in @BotFather («Боты мастера»; the
  server checks them with `getMe`, stores them in Vault and configures Telegram: webhook,
  menu buttons, commands — `_shared/bot-setup.js`) → «Ссылка для мастера» (a one-use
  `t.me/<client bot>?start=m_<code>`; the master opens it, `/api/bot` →
  `bot_claim_master()` stores her Telegram id as `salons.master_telegram_id`, and the
  role is granted on her first cabinet login — nobody looks up numeric ids). Typing the
  Telegram id by hand stays as a fallback. `npm run add-master -- masters/<name>.json`
  (`scripts/add-master.mjs`; config format in `masters/example.json`, parsing in
  `scripts/master-config.mjs`, unit-tested) does the same in one go **plus** settings
  and services, through the same `owner_create_salon()`/`owner_set_salon_bots()` and
  `bot-setup.js`; it's idempotent (`--dry-run` checks the config and writes nothing). It can't read
  `SALON_BOTS` (a function secret), so it
  refuses to write while any other salon has no bots in Vault — «Перенести» first, or
  `--no-legacy-bots` to confirm `SALON_BOTS` doesn't hold them. The Vault helpers
  `salon_bot_secret_get/put/_drop` accept only `salon_bot:<id>:…` names and are revoked
  even from `service_role` (called only from the definer functions). Disabling/deleting a salon — the console only. Real
  configs hold bot tokens and are gitignored. A bot can't belong to two salons:
  `owner_set_salon_bots` refuses one already used by any salon in Vault (409
  `bot_taken`), `api/owner` also checks the legacy `SALON_BOTS`, and the owner bot is
  refused everywhere (409 `owner_bot`).
- Service-role inserts (tests, SQL editor) must pass `salon_id` explicitly — the
  default is `null` there.
- `e2e/integration/tenancy.spec.js` is the proof: add a case there for every new table,
  view or RPC.

### The owner console

The only view across salons, for the people who run the deployment («владельцы»).
Masters and clients never reach it, and nothing they or `add-master` can do grants it.

- **Its own bot, no session.** The owner bot's menu button opens `owner.html`
  (`node scripts/setup-owner-bot.mjs` with `TELEGRAM_OWNER_BOT_TOKEN` and
  `OWNER_APP_URL`). Every request is `POST /api/owner { initData }`
  ([api/owner.ts](supabase/functions/api/owner.ts)): the signature is checked with
  `OWNER_BOT_TOKEN` only, then `user.id` must have a row in **`public.owners`**
  (`telegram_id`, `note`; global, not per salon — **not** a role in `profiles`).
  `owners` is service-role only like `consents` (RLS on, no policies, everything revoked
  from `anon`/`authenticated`); owners are added and removed only in the SQL editor
  (`insert into public.owners (telegram_id, note) values (…)`), and an empty table lets
  nobody in. A salon bot's `initData` is 401, a non-owner 403. An `OWNER_BOT_TOKEN`
  equal to any salon bot is refused (`not_configured`), so one bot's `initData` never
  opens two doors. No Supabase session and no `profiles`/consent row for the owner.
- **Data**: `owner_overview(p_months)` in `schema.sql` — `security definer`, granted to
  `service_role` only — returns per salon the master name/@username, master profiles
  (name, @username, last login), client count, last booking time and per-month counts
  (by appointment `day`, Tbilisi): `total`, `pending`, `confirmed`, `visits` (ok and
  started), `cancelled_client`/`cancelled_master`, `from_client`/`from_master`.
  **Never** add client names, contacts or comments to it — that is a new 152-ФЗ
  purpose. [_shared/owner.js](supabase/functions/_shared/owner.js) (pure, unit-tested)
  parses the allowlist and fills the 12 months; «записи» in headline numbers = all
  but cancelled; disabled salons are listed but left out of `totals`. No revenue (not
  decided yet). It also exposes `disabled_at` and two booleans `master_expected`/
  `master_joined` — never the Telegram ids themselves.
- **Actions** — the same route with `action` (`parseOwnerAction` in `_shared/owner.js`),
  checked **after** the HMAC and `owners` gate; each is a `security definer`
  `owner_*` function in `schema.sql` (service role only) that writes its own
  `public.owner_actions` row (service-role only, no FK — it outlives a purge), and the
  answer is the fresh overview plus `result`:
  - `create { slug, masterName, masterTelegramId? }` → `owner_create_salon()`: salon +
    default `settings` in one transaction (the defaults live **only** there —
    `add-salon.sql` and `add-master` call it too). 409 `slug_taken`.
  - `set_master { salonId, masterTelegramId|null }` → `owner_set_master()`: stores
    `salons.master_telegram_id`; the `profiles_grant_master` trigger (before insert/
    update of `salon_id`) makes that id `'master'` on its first sign-in **to that
    salon**, and an account already there gets the role at once. The only automatic
    role grant; `/api/auth` itself never writes `role`.
  - `disable` / `enable { salonId }` → `owner_set_salon_disabled()`: `salons.disabled_at`.
    `current_salon_id()` returns `null` for a disabled salon (through the definer
    `salon_enabled()` — reading `salons` directly would recurse into its RLS), so every
    policy/RPC goes dark at once, live sessions included; `/api/auth` answers 403
    `salon_disabled` (after the HMAC), `/api/bot` answers everything with
    `disabledReplies()` (`_shared/client-bot.js`), `claim_due_reminders()` skips it.
    Nothing is deleted.
  - `purge { salonId, slug }` → `owner_purge_salon()`: only a **disabled** salon (409
    `not_disabled`), the slug typed again (400 `slug_mismatch`), never salon 1 (403
    `protected` — `schema.sql` would reseed it). Deletes every row of the salon in every
    salon table, `client_invites`, the `auth.users` of its profiles (profiles cascade)
    and the salon; `consents` stay (keyed by Telegram id + salon, no FK, like
    `delete_client`). The same person's accounts in other salons are untouched.
  - `set_bots { salonId, client, cabinet? }` → `getMe` for each token (400
    `bad_token` + `field`, 502 `telegram_unreachable`) → `owner_set_salon_bots()`
    (Vault; keeps the webhook secret when the client bot is unchanged; also writes
    `settings.client_bot_username`; `owner_actions 'set_bots'` with usernames only) →
    `deleteWebhook` on a replaced client bot → Telegram setup, its result stored by
    `owner_bot_setup_result()`; the answer's `result.setup` is `ok` or `partial`.
  - `sync_bots { salonId }` — rerun the Telegram setup («Повторить»/«Настроить»).
  - **The app's address comes from the console.** `set_bots`/`sync_bots` carry
    `appUrl` — the folder `owner.html` was opened from (`src/owner/api.js`, https
    only; `parseAppUrl` in `_shared/owner.js` normalizes it). `api/owner` stores it
    in `public.app_config` (one row, service role only, no `owner_actions` row);
    `appBaseUrl()` in `_shared/server.ts` (cached 60 s) is what `api/bot`,
    `send-reminders` and the setup's menu buttons use. The `CLIENT_APP_URL` secret,
    when set, wins. No address at all → the setup is reported as not done
    (`setupOk = false`), because without it the bots have no «Записаться» menu
    button and no «Открыть запись»/«Мои записи» buttons.
  - `master_link { salonId }` → `owner_create_master_claim()` (32-hex code, 7 days, a
    new one voids the unclaimed old one; 409 `no_bots` without a client bot).
  - `import_env_bots` — every salon still in `SALON_BOTS` and not in Vault is copied
    there with the same tokens and webhook secret (so nothing has to be re-set).
  - **Tokens never leave the server**: no response, log or `owner_actions` row carries
    one. The overview reports per salon `bots: { client, cabinet, webhook, source
    ("vault" | "env" | null), clientUsername, cabinetUsername, setupOk (null = never
    run), setupError }`, `masterLink: { url, expiresAt } | null`, plus `envSalons`
    (salons still on `SALON_BOTS` — the list shows «Перенести») and `orphanBots`
    (`SALON_BOTS` slugs without a salon — a new salon with that slug would inherit
    them, so the console asks to remove them). Purge deletes the salon's Vault
    secrets (`salon_bot_secrets_drop`) and `deleteWebhook`s its client bot.
- **UI** (`src/owner/`): Russian, list of masters sorted by this month (disabled ones
  last, dimmed) → master card (stats, 12-month stacked chart, month table, master
  accounts), «Подключить мастера» → «Новый мастер» form. `manage.jsx` holds the form,
  «Подключение» (bot usernames, the «Боты мастера» token form — `type="password"`,
  cleared after a save —, «Настройка в Telegram» with «Повторить», the master link
  with «Переслать»/«Скопировать», the Telegram-id fallback, the mini-app URLs with
  «Скопировать» and «Открыть бота» (`botFor()` in `salon.js`: the cabinet bot, else the
  client bot; hidden while the username is unknown) — at the
  top of the card until everything is connected, including `setupOk !== false`), the
  list's «Перенести» banner for `envSalons`, and «Управление» (disable with an inline
  confirm, enable, purge only when disabled, behind retyping the slug). Calls the route with a
  plain `fetch` (`api.js`) — it does **not** import `src/supabase.js`, `src/telegram.js`
  or `src/theme.js` (those pull in salon content); `tg.js`/`theme.js` there are its own.
  BackButton wiring is the same three effects as `App.jsx`.
- **Looks like Telegram, on purpose** (the owners asked for it to never be mistaken for
  the cabinet): `owner.css` takes surfaces, text and accent from `--tg-theme-*` with
  Telegram-iOS fallbacks — the one exception to «the palette is the app's own» below.
  Secondary text and chart colours stay its own (`hint_color` is under 4.5:1; the chart
  series are validated).
- Tests: `e2e/unit/owner.spec.js`, `e2e/integration/owner.spec.js` (route + RLS on the
  local stack; fake `OWNER_BOT_TOKEN` in `config.toml`, the owner row inserted by the
  test), `e2e/integration/owner-salons.spec.js` (the actions: create, role on first
  login, disable/enable against live sessions, purge), `e2e/owner/console.spec.js`
  (UI, `owner` fixture, `/api/owner` in `fake-supabase.js`).

### Content, bookings and RLS

Salon content lives in five Supabase tables (`settings` — one row per salon, `services`,
`days_off`, `days_open`, `info_blocks`), plus two tables that exist only for the cabinet
(`bookings`, `blocked_slots`) and a view (`busy_slots`) that exposes availability
without personal data — the client reads that view, never `bookings` itself.
[supabase/schema.sql](supabase/schema.sql) is the schema and seed — the only record
of the database shape in the repo (salon content itself lives only in the database).

- **Days off and one-off open days.** A date's hours come from one rule, written
  twice: `hours_for_day(day)` in `schema.sql` (used by `assert_client_slot` and
  `free_slots`) and `hoursForDay(settings, daysOff, daysOpen, key)` in `schedule.js`
  (client's `buildDays`/`buildSlots`, the cabinet's month/week/day views and the
  sheet). In `days_off` → closed; in `days_open` (`day`, `hours` `{from,to}`) → those
  hours; otherwise `settings.working_hours[dow]`. They change together. In the day
  panel a weekday that is off by schedule offers «Открыть только этот день»
  (`openDayOnce` → `days_open`, ± for its hours, «Закрыть день» deletes the row) and,
  secondary, «Сделать рабочими все <четверги>» (the weekly schedule, opens every such
  weekday) — keep them as two buttons.

- The anon key ships **inside the bundle** — that is expected. The security boundary is
  RLS.
- **Accounts and roles — Telegram is the identity provider.** One account per
  **Telegram user id per salon** (`profiles (salon_id, telegram_id)`, unique — see
  «Salons») — never per device, session or username. The `/api/auth` route
  ([supabase/functions/api/auth.ts](supabase/functions/api/auth.ts))
  takes **only** `initData` from the request body, validates it, finds the profile by
  `salon_id` + `telegram_id` or creates an `auth.users` row (synthetic e-mail
  `tg<id>.s<salon id>@…`; accounts from before multi-salon keep `tg<id>@…`; **no
  password**, `app_metadata.telegram_id`) plus a `profiles` row with the default role
  `'user'`, refreshes name/username, and mints an ordinary Supabase session (admin
  `generateLink` magic link + server-side `verifyOtp` — no hand-made JWTs). It never
  writes `role`. The app keeps that session **in memory only** (`persistSession: false`)
  and signs in again from fresh `initData` on every launch; logout is
  `signOut({ scope: "local" })` — this device's refresh token only.
  - **Consent to personal-data processing (152-ФЗ) comes before the account.**
    Without a `public.consents` row (`telegram_id`, `salon_id`, `version`) for this
    salon and the current
    `POLICY_VERSION` ([supabase/functions/_shared/consent.js](supabase/functions/_shared/consent.js)),
    `/api/auth` returns **403 `consent_required`** and writes nothing; the app
    shows the consent screen (session status `"consent"`, `AuthScreen` / cabinet
    `SignIn`) and `acceptConsent()` signs in again with `{ initData, consent }`.
    Applies to the master too. **Consent is per salon**: the operator is the salon's
    master, so agreeing with master A permits nothing for master B — the first sign-in
    to each salon shows the consent screen. `consents` is service-role only, keyed by
    Telegram id + salon (unique `nulls not distinct`; `salon_id` null = rows from
    before per-salon consent whose account is gone), no FK, so it outlives
    `delete_client` and `owner_purge_salon`. ⚠️ The operator in `src/legal.js` is still
    one for the whole deployment, not per salon — open 152-ФЗ follow-up. All legal text and the operator's
    details live in [src/legal.js](src/legal.js) (shared, no React; **placeholders
    until the master's details arrive**) — rendered by the consent screens,
    «Об исполнителе» in «Важная информация», the `privacy` screen and the
    standalone `privacy.html` (third Vite entry, the URL for @BotFather). A
    substantive change to the policy text means bumping `POLICY_VERSION`.
  - **Authentication in SQL:** `is_telegram_user()` — `authenticated`, not anonymous,
    and `profiles.telegram_id` equals the JWT's `app_metadata.telegram_id` (writable
    only by the service role). Every client write checks it, so an e-mail/password or
    anonymous account — even one with a `'master'` profile row — can do nothing.
  - **Authorization in SQL:** `is_master()` = `is_telegram_user()` and `role = 'master'`,
    read from `profiles` on every request (revoking the role works immediately). It
    says nothing about **which** salon: every policy and function pairs it with
    `salon_id = current_salon_id()` (see «Salons» above) — never use it alone.
    `authenticated` has **no** write privilege on `profiles` at all (revoked; select own
    only) — nobody can promote themselves, and the client never writes `profiles`.
  - **The master's role**: once `salons.master_telegram_id` is set (she opened the
    console's «Ссылка для мастера», or the owner typed her id in the console or
    `add-master`), the `profiles_grant_master` trigger grants it on her first sign-in
    to that salon. Otherwise **by hand**: she opens the cabinet once
    from Telegram (gets her row as `'user'`, sees «Нет доступа»), then
    `update profiles set role = 'master' where telegram_id = <id> and salon_id = <salon>`
    in the SQL editor (snippet above `is_master()` in `schema.sql`, or `npm run
    add-master`, which checks the same). **Always** with `salon_id`, salon 1 included:
    she may also have a client account in another salon (she books with another
    master), and without it that account would become master of *that* salon, with
    all its clients. No Telegram id is in the code.
  - Bookings belong to the account (`bookings.user_id`), not the device: signing out
    clears the client's in-memory store (`resetMyBookings()`), and the same Telegram
    account on another device shows the same «Мои записи».
  - `schema.sql` refuses to run while a `profiles` row lacks `telegram_id` (an old
    e-mail account) or while the retired `public.salon_bots` table still has rows
    (`supabase/export-salon-bots.sql` exports them) — clean those up first.
  - **Deploying**, in order:
    1. `schema.sql` in the SQL editor (re-runnable; creates `supabase_vault` if missing).
    2. Secrets: `REMINDERS_CRON_SECRET`, `OWNER_BOT_TOKEN` (+ optional
       `CLIENT_APP_URL` — without it the bots use the address the owner console
       saved in `public.app_config`, see «The owner console»; `CLIENT_PRIVACY_URL`,
       `CLIENT_BOT_WEBHOOK_URL` — default `<SUPABASE_URL>/functions/v1/api/bot`);
       owners as rows in `public.owners`. Full list in `_shared/server.ts`.
    3. **Two functions**: `supabase functions deploy api --no-verify-jwt` (sign-in,
       client bot, invitations, master notifications, analytics, owner console) and
       `supabase functions deploy send-reminders --no-verify-jwt` (separate: only
       pg_cron calls it).
    4. Dashboard: turn off sign-ups, the Email provider and Anonymous sign-ins; raise
       *Authentication → Rate Limits → token verifications* — every login is one OTP
       verification, all **from the function's IP** (default 30 per 5 min).
    5. Reminders: the two `vault.create_secret` calls from the header of
       `supabase/reminders-cron.sql`, then that file.
    6. Frontend: production `VITE_*` values in `.env.production` (it outranks a local
       `.env.local` in a build), `npm run build`, `dist/` to static HTTPS hosting
       (`vercel.json`).
    7. Each salon from the owner console: «Подключить мастера» → «Боты мастера» (the
       Telegram setup — webhook, commands, description, menu buttons — runs on save)
       → «Ссылка для мастера». After editing texts in `_shared/client-bot.js`, deploy
       `api` and press «Повторить» per salon.
    A salon still on `SALON_BOTS`: press «Перенести» in the console, check sign-in and
    the webhook, then unset the secret.
    **Set project secrets in the dashboard** (*Edge Functions → Secrets*), never with
    `supabase secrets set` from this repo: the CLI (seen on v2.119, even with
    `--workdir`) also pushes every `[edge_runtime.secrets]` entry from
    `supabase/config.toml` — the fake `SALON_BOTS` (every salon would stop signing
    in), `TELEGRAM_API_URL` (the test stub) and `CLIENT_APP_URL` — overwriting the
    real ones. `secrets unset` is safe.
- **`bookings` RLS is asymmetric, unlike every other table**: a signed-in client may
  `insert` a row (`bookings_insert_client`: `status = 'new'`, `source = 'client'`,
  `user_id = auth.uid()`, `day` no earlier than yesterday **in Tbilisi** — the database
  clock is UTC, and a client west of Tbilisi builds its day list from a device clock
  that's still on the Tbilisi "yesterday" — enforced by the insert policy's
  `with check`), `select` **only its own rows** (`bookings_select_own`:
  `user_id = auth.uid()`), cancel one of them through `cancel_own_booking(id)` — a
  `security definer` function that changes exactly `status`/`cancelled_by`/
  `cancel_seen` and checks `user_id = auth.uid()` itself (no update policy: it would
  open every column) — and move one through `reschedule_own_booking(id, day, start)`,
  same shape: own row only, the new start checked by `assert_client_slot()` (the same
  rule as a new request), duration re-read from `services` but the row's agreed
  **price kept** (the services don't change, so neither does the deal — it may be the
  master's own price, see «The master's own bookings»), and the booking goes
  **back to `'new'`** («Заявки») for the master to confirm again. Someone else's or a
  missing id is the same `42501` → **403** in both, so ids can't be probed. All three
  require `is_telegram_user()`. `user_id` (owner) is written by
  `guard_client_booking()` from `auth.uid()` and `created_by` (creator) by the
  `bookings_set_created_by` trigger for every insert — neither is ever taken from the
  request: a master-created booking for a Mini App client has `user_id` = the client,
  `created_by` = the master. `anon` can do none of this (401). Only the
  master (`is_master()`) reads or changes every booking. Availability comes from the
  `busy_slots` view (day/start/duration only, no names), which bypasses RLS in one
  small place with a fixed column list. The client row's contents are not trusted: the `guard_client_booking()` trigger takes only the ids from `services` (or the
  lone `service_id` of an older bundle), overwrites `services`/`service_id`/`duration`/`price`/
  `service_name` from `services_total()`, bounds `day` to the booking window, rejects a start
  that isn't a real slot (day off, outside working hours, off the grid — the grid
  must stay in step with `buildSlots` in `schedule.js`), caps client requests at
  `max_per_hour` salon-wide (anyone can sign up, so an account is no per-person
  limit) and truncates the text
  fields — don't move those values back to "whatever the client sent". A rejection
  reaches the client: `createBooking` shows the trigger's message and nothing is sent.
  Every write policy (and every read on `bookings`/`clients`/`client_comments`) checks
  `public.is_master()`, not just the `authenticated` role, because every client is
  `authenticated` (and Supabase's Anonymous Sign-ins hand it out too). Every master
  function (`free_slots`, `create_master_booking`, `update_master_booking`,
  `approve_booking`, `delete_client`) also starts with an explicit
  `if not is_master() then raise … errcode '42501'` → a clean **403**, instead of
  relying on each table it touches being closed by RLS. Reads are different: RLS
  *filters* rows, so a client asking for someone else's booking gets **200 `[]`**, not
  403 — the integration tests assert exactly that. If you
  ever need more booking data on the client, add columns to the `select` in
  `bookings.js` (own rows only) or widen `busy_slots` (everyone's, no personal data);
  **never** grant `anon` — or `authenticated` without `is_master()` or
  `user_id = auth.uid()` — a `select` policy on `bookings`: anyone can sign up, so it
  would hand every client's name, username and comment to anyone.
- **Clients.** `clients` rows come from the `link_booking_client()` trigger (client
  requests, matched **only** by the account — `clients.user_id`, unique. Never by
  Telegram username: even a verified one can be changed and then taken by someone
  else, and claiming a client by it would hand the claimer every booking the master
  later adds for that client via `bookings_select_own`, plus `cancel_own_booking`/
  `reschedule_own_booking` on them. A new account whose username is taken gets a
  client without it; name and username come from the verified profile) and from the cabinet («Новый клиент», «Новая
  запись»). Bookings link to clients by `client_id`, **never by name**: `store.js`
  (`withClientNames`) overwrites each booking's `client_name`/`client_username` from
  its client, so a rename in «Клиенты» shows everywhere. The trigger never overwrites
  a non-empty client name, so a later request can't undo the master's rename.
  Comments live in `client_comments`.
- **A card the master creates is invisible to the client until it has an account**
  (`clients.user_id` → every booking's `user_id`; `client_stats.in_app`). All in
  `schema.sql` («Карточка клиента и его аккаунт мини-аппа»), tested end to end in
  `e2e/integration/client-invites.spec.js`:
  1. **The account exists and has no card** — the `clients_link_account` trigger links
     a card the **master** saves (insert or username change) with a `@username` that
     exactly one account of her salon has. The one place a username links anything,
     and only on the master's save, never on the client's side (the takeover above).
  2. **Otherwise the client agrees in the bot** — «Пригласить в приложение» →
     `/api/invite` (master's JWT → `create_client_invite`; a new code voids
     the old). Client already in the app (`client_stats.app_match`,
     `bot_invite_recipient`) → the **client bot sends the invitation itself**
     (`inviteOffer`: «✅ Принять» / «✖️ Отклонить», callback `inv:a|d:<code>`).
     Otherwise `sent: false` → the cabinet opens the master's chat with
     `t.me/<client_bot_username>?start=c_<code>` (a bot can't write first, nor by
     username); «Запустить» → `/api/bot` gets `/start c_<code>` and sends the same
     invitation. Buttons → `bot_answer_client_invite` (service role only, salon of the
     bot that got the update, `from.id`): `linked` (account exists — merged via
     `attach_client_account`), `pending` (no account yet — stored as
     `client_invites.telegram_id`; the card becomes theirs on the first sign-in, after
     the consent screen, via the `profiles_claim_invites` trigger), `declined`,
     `invalid`. The account is looked up **in the bot's salon only**: an account of the
     same person in another salon doesn't count (→ `pending`, a new account here).
     Card statuses (`invite_status`): `pending` «ждёт
     подтверждения клиента», `accepted` «принял — ждём входа», `declined`, `expired`.
     Bookings stay normal `ok` bookings throughout. Codes: single-use, per salon,
     30 days; a master's account can't accept one.
  `settings.client_bot_username` is filled when the bots are set (owner console
  `set_bots` or `npm run add-master`, both via `getMe`) and editable in «Настройки» →
  профиль. Pure texts/parsing live in
  `_shared/client-bot.js` (`inviteUpdate`, `inviteOffer`, …, unit-tested).
  `client_stats` derives `visit_count`/`last_visit_at` from **past confirmed**
  bookings and `favorite_service_id` from all confirmed ones (`status = 'ok'` — an
  unhandled request is neither a visit nor a choice); it must stay
  `security_invoker = on`.
- **The master's own bookings** go through `create_master_booking()` (a new client
  plus a booking in one transaction, `status = 'ok'`, `source = 'master'` — never in
  «Заявки»). It copies the client's `user_id` onto the booking (and
  `update_master_booking` does when it switches the client) — that is what makes a
  booking the master adds for a Mini App client show up in their «Мои записи», and
  what makes cancelling it a soft `cancelled`, not a delete. **The price can be the
  master's own** (a discount, an extra): «Стоимость» on the sheet's check step is a
  field, prefilled with the list total (an edit with the same services: the agreed
  price). A different value goes as `p_price` to `create_master_booking`/
  `update_master_booking` (0–99 999, checked there and by `validatePrice()` in
  `api.js`); an untouched one goes as `null` and the server computes it.
  Changing the services resets it (`st.p`). Only `bookings.price` carries it — the
  `services` snapshot keeps list prices. Start times come from `free_slots(day, service_ids, exclude_id)` on the
  server (the date's hours via `hours_for_day`, overlaps with bookings and blocked slots, not in
  the past, on the `slot_step_minutes` grid), and the per-day counts in the sheet's
  «Выберите день» step come from `free_slot_counts()`, which wraps the same function.
  `create_master_booking` re-checks under an advisory lock. The cabinet must never
  compute bookable times itself.
- **Editing any booking** (the day view's «Изменить», a request's «Изменить», a client's
  «Изменить» when they have an upcoming booking) goes through `update_master_booking()`:
  client data, a switch to another or a new client, service, day/time and comment in
  one transaction, and saving **always confirms** (`status → 'ok'`). Time is re-checked
  only when day, start or the set of services changed, via `free_slots(…, p_id)` so the booking
  doesn't collide with itself. The same set of services (any order) keeps the row's
  agreed `price`/`duration`/`services`; `p_price`, when sent, overrides the price either
  way.
  «Подтвердить» in «Заявки» goes through `approve_booking()`, never a bare
  `update status = 'ok'`: two client requests for one slot are normal, two confirmed
  bookings are not. The `bookings_no_overlap_ok` exclusion constraint (`btree_gist`)
  backs that up at the table level for `status = 'ok'` rows only.
  The cabinet store reads `bookings`, `client_stats` and `client_comments` page by page
  (`selectAll` in `store.js`) — a plain select stops silently at PostgREST's
  `max_rows` (1000 on Supabase). It pages up to the server's `count`, not "until a
  short page", so a lower `max_rows` can't truncate it again.
  The day view has no separate approve/move/cancel UI — that all lives in the sheet, next to the message the master copies for the client
  ([src/admin/messages.js](src/admin/messages.js)). The one exception is the trash
  icon (day view card, and each «Предстоящие записи»/«Прошлые записи» row in
  «Клиенты»): it reminds nobody
  to message the client — unlike the sheet's «Отменить запись», which does — except
  that an upcoming Mini App booking with a username opens the chat (see above), and,
  like every cabinet cancel, it only hard-deletes rows without a `user_id`
  (see «Bookings from the Mini App are never hard-deleted» above). Its inline confirm, like the
  client-delete one, is gated by `confirmDel` in `AdminApp.jsx`: one open confirm
  across the whole cabinet.
- **Deleting a client** goes only through `delete_client(id)` (`security definer`,
  `authenticated` only): the client, **all** their bookings (past, upcoming, pending
  requests) and comments in one transaction, returning the deleted counts. `clients`
  has no delete policy on purpose, and `bookings.client_id` stays `on delete set null`
  — don't switch it to `cascade` to "simplify" this, and don't add a direct delete
  on `clients`: either would let a client vanish while leaving (or silently taking)
  bookings through some other path. A missing client returns zeros, not an error.
- `clients.channel` (`wa`/`ig`/`call`/`live`/`tg`, or `''`) records where a client the
  master registered herself writes from. It picks the contact link in «Клиенты» and the
  «Отправьте в …» hint; clients from Mini App requests leave it empty.
- [src/content.js](src/content.js) is the client's read-only store — fetch,
  `localStorage` cache, `useContent()`. It has **no mutation functions**; all
  writes to salon content happen through [src/admin/api.js](src/admin/api.js) instead.
  It caches to `localStorage` (`vs_content_v1`, `vs_content_v1:<slug>` for salons other
  than 1), read **synchronously at module load**,
  so a returning client never sees the boot screen.
- Availability (`refreshBusy()`, the `busy` field) loads **separately** from the four
  content tables and is deliberately **not cached**: stale busyness is worse than none,
  since it would show an already-taken slot as free, and its failure must not blank a
  screen that only needs the price list.
- **The client always works on fresh data.** The `vs_content_v1` cache is for the first
  frame only. `refreshAll()` (content + availability, concurrent calls joined into one
  request) runs on launch, on **every screen change** (booking steps are screens) and
  whenever the tab becomes visible again (`App.jsx`) — a Mini App can sit open for hours
  while the master edits the schedule. `App.jsx` also polls every `VITE_CLIENT_POLL_SECONDS` (default 20; see
  `.env.example`) while visible:
  `refreshAll()` on every screen, `refreshMyBookings()` only on home and «Мои записи» —
  the status toast lives on home, and a refresh mid-booking would mark the new status
  as seen silently. `submit()` in `BookingScreen` re-reads both
  (2 s cap) **before** saving and before `sendToMaster`; if price, duration, the service
  itself, the day or the slot differs from what's on screen, it doesn't send and shows
  the fresh data instead — a warning the client already saw doesn't block. A timeout of
  that check proceeds to the insert; the insert itself must succeed (see "The delivery
  model"). When a refresh fails, `stale` is
  set and `<Screen>` shows the «данные могли устареть» note on every screen. Supabase
  requests from both apps bypass the HTTP cache (`cache: "no-store"` in `supabase.js`).
- `App.jsx` gates the whole client tree on `content.settings` — without it there is
  nothing to render, not even the crumb. The cabinet is a different bundle at a
  different URL, so a broken
  client database can't lock the master out of the screen that fixes it.
- `createClient` (in `src/supabase.js`, shared by both apps) must keep
  `detectSessionInUrl: false` — Telegram opens the Mini App with a `#tgWebAppData=…`
  fragment that supabase-js would otherwise parse as an OAuth callback.

### Navigation

**Client**: screens are a stack in `useState` — no router. The booking steps
(`book:service` → `book:date` → `book:time` → `book:confirm`) are entries in that
stack, which is what makes BackButton walk the flow backwards for free. Going back
preserves the draft; only `home()` clears it. `book:service` toggles services
(`draft.services`, kept in price-list order by `pickServices`) and moves on with the
footer «Далее»; picking one in «Услуги и цены» opens that step with it already ticked.
Changing the services resets `draft.time`, because a slot valid for a 90-minute
service may not exist for a 120-minute one. «Перенести» in «Мои записи» reuses the same
steps from `book:date` with the booking's services and
`draft.reschedule = { id, day, time, duration }` (`startReschedule` in `App.jsx`);
`BookingScreen` then hides the booking's own window from `busy` (`withoutOwn`), calls
`rescheduleMyBooking` instead of `createBooking` — still **before** `sendToMaster` — and
sends `rescheduleMessage`. Starting a new booking clears `draft.reschedule`.

**Cabinet**: no stack, no router — five tabs in a bottom bar
([src/admin/AdminApp.jsx](src/admin/AdminApp.jsx), `BottomNav.jsx`): Расписание, Заявки,
Клиенты, Аналитика, Настройки. Five labels fit 375px only with the bar's tight padding
(`.bottom-nav`); `e2e/cabinet/analytics.spec.js` checks 375/393/430px. The only internal navigation state
is `tab` plus what's inside [CalendarSection.jsx](src/admin/components/CalendarSection.jsx) (which
month/week/day is showing) and each section's own edit-in-place state.

### Module boundaries

| File | Role |
|---|---|
| [src/content.js](src/content.js) | Client's read-only salon content: fetch, `localStorage` cache, plus uncached availability from the `busy_slots` view (`refreshBusy()`). Exposed through `useContent()` — a `useSyncExternalStore` store, the same idiom as `theme.js`. **`getSnapshot` must return a cached object**; building a fresh one per call is an infinite render loop. No mutations — those live in `src/admin/api.js`. Imports `dateKey` from `schedule.js`; the dependency only ever runs that way, never back. |
| [src/supabase.js](src/supabase.js) | Shared by both apps. Client (`persistSession: false` — the session never touches `localStorage`) + the session store (`useSession` → `{ status: "unknown" \| "signed" \| "no-telegram" \| "consent" \| "guest" \| "error", error, name, role, reminders }`, `signInWithTelegram`, `acceptConsent`, `signOut`, `retryRole`, `setReminders`; used by both apps), `salonSlug()` + `currentUserId()` and `withTimeout()` for `src/bookings.js`. `initAuth()` signs in from `initData` on every launch. Every export must survive `supabase === null` (env vars unset). |
| [supabase/functions/api/](supabase/functions/api/index.ts) | **The app's server — one Edge Function `api`**, routed by the last path segment (`index.ts`): `/api/auth`, `/api/bot`, `/api/invite`, `/api/master-notify`, `/api/analytics`, `/api/owner`, one file each; env/clients/CORS/`sameSecret`/`clientBotToken` live in `_shared/server.ts` (Deno-only, shared with `send-reminders`). Deployed with `--no-verify-jwt` because sign-in and Telegram arrive without a JWT — **every route guards itself** (initData signature, the salon's webhook secret, or the caller's JWT checked by the database); a new route must too. Secrets are listed in `_shared/server.ts`. |
| [api/auth.ts](supabase/functions/api/auth.ts) | The only way in: `POST { initData }` → validate (`_shared/telegram-init-data.js`, also used by `e2e/unit`) → find/create the account by `telegram_id` → Supabase session. Checks against the salon's `client` + `cabinet` tokens (`salonBots(slug)`); optional secrets `INITDATA_MAX_AGE_SECONDS` (3600), `AUTH_EMAIL_DOMAIN`. Logs no initData, tokens or e-mails. |
| [api/bot.ts](supabase/functions/api/bot.ts) | Webhook of the **client bot** (`…/api/bot?salon=<slug>`) — Russian info menu: `/start`/`/help` → greeting + inline buttons («Как записаться», «Перенос и отмена», «Напоминания», «Адрес и контакты», «Ваши данные», «Открыть запись» as `web_app`); a button edits the same message, «← Назад» returns. Any other text gets "this bot isn't read, write to @master". Texts, commands and the bot description live in `_shared/client-bot.js` (pure, `e2e/unit/client-bot.spec.js`); `_shared/bot-setup.js` (owner console, `add-master`) pushes the description/commands/webhook to Telegram. Also answers master invitations (`/start c_<code>`, «Принять»/«Отклонить» → `bot_client_invite`/`bot_answer_client_invite`); stores nothing else, checks `X-Telegram-Bot-Api-Secret-Token` = the salon's webhook secret (`salonBots(slug)`; mismatch → 401), otherwise always answers 200. Also handles `/start m_<code>` (master link → `bot_claim_master`) and answers a disabled salon with `disabledReplies()`. |
| [api/invite.ts](supabase/functions/api/invite.ts) | «Пригласить в приложение» from the cabinet: `POST { client_id }` with the master's JWT → `create_client_invite` as her (all checks there) → if the card's client is already in the app, `sendMessage` of `inviteOffer` from the salon's client bot (403 → `mark_bot_unreachable`) → `{ code, sent }`. The JWT is checked by the database (the RPC runs as the caller), not by the platform. The answers arrive at `/api/bot`. Logs no token, chat id or code. |
| [api/master-notify.ts](supabase/functions/api/master-notify.ts) | New-request notification: `POST { booking_id }` with the **client's** JWT (`notifyMaster` in `src/bookings.js`, right after `createBooking`) → the row read as the caller (someone else's → 404) → only if fresh `new`/`client` → `sendMessage` of `masterNotifyMessage` (`_shared/master-notify.js`) from the salon's cabinet bot (`cabinetBotToken`) to each master of that salon → `{ sent }`. Stores nothing, retries nothing. Logs no token or chat id. |
| [supabase/functions/send-reminders/](supabase/functions/send-reminders/index.ts) | **A separate function** (only pg_cron calls it; deploying `api` doesn't touch it), `--no-verify-jwt`, shares `_shared/server.ts` with `api`. Reminder sender, called only by pg_cron (`x-cron-secret`). `claim_due_reminders()` → `sendMessage` from the client bot → `release_reminder`/`mark_bot_unreachable`. Text and outcome rules live in `_shared/reminders.js` (also used by `e2e/unit`). Secrets `REMINDERS_CRON_SECRET`, optional `CLIENT_APP_URL` (button «Мои записи»), `TELEGRAM_API_URL` (tests). Logs counts only. |
| [src/bookings.js](src/bookings.js) | Client-only store of the client's own bookings — the server rows, nothing on the device. Same `useSyncExternalStore` idiom as `content.js` (`useMyBookings()` → `{ status, error, stale, list }`, list sorted by time, client-cancelled and past master-cancelled rows filtered out in one place). `refreshMyBookings()` (joined by an in-flight promise, returns `{ ok, changes }`), `createBooking()` (awaited insert with `.select().single()`, the row goes straight into the store; sends no name/username/owner — the server sets them), `rescheduleMyBooking({ id, day, time })` (same, through the RPC), `cancelMyBooking(id)`, `resetMyBookings()` on sign-out, and `changesToast()`. The "seen" map in `localStorage` exists only to decide toasts. |
| [src/schedule.js](src/schedule.js) | Pure date/slot functions, no React, no Telegram, no content import — settings arrive as a parameter (`buildDays(settings, daysOff)`, `buildSlots(day, service, busy, settings)`, `serverBusyFor(busy, key, settings)`, `isPast({ day, time })`) and every function must survive `settings == null`. `serverBusyFor` turns the `busy_slots` rows (the client's own requests included) into intervals for `buildSlots`, and a `busy_slots` row with `duration === 0` is a blocked slot one grid step long. **Never use `toISOString()`** to build a date key — it converts to UTC and shifts the day in Tbilisi (UTC+4). Client-only beyond the plain date helpers (see "Two apps"). |
| [src/telegram.js](src/telegram.js) | SDK wrapper + the Russian message templates, shared by both apps. Reads the master's name and username from `contentSnapshot()` **inside each function**, never at module load. `sendToMaster`/`rescheduleMessage`/etc. are used by the client only (a new booking's message is written by the server — `_shared/master-notify.js`) — the cabinet must never call `sendToMaster`. |
| [src/theme.js](src/theme.js) | Light/dark resolution and the manual override, shared by both apps. No React. |
| [src/ui.jsx](src/ui.jsx) | Client-only presentational primitives. `<Screen>` owns the whole chrome — sticky crumb bar, toast slot, sticky footer. The footer is `position: sticky` inside a `100dvh` flex column, which is what keeps the last list row from hiding under the button without a padding hack. |
| [src/admin/store.js](src/admin/store.js) | Cabinet's data store — same `useSyncExternalStore` idiom as `content.js`, but reads `bookings`/`blocked_slots` too, and only after `useSession()` is `"signed"` (RLS blocks `anon` from `bookings` entirely). `resetAdminData()` clears it on sign-out. `loadAdminData(parts)` reloads only the named parts (keys of `LOADERS`; all of them by default, and always all while the snapshot isn't `"ready"`), each with its own stale-response counter. `pollAdminData()` re-reads `bookings`/`clients` on a timer while the tab is visible — the cabinet's only channel for client-side changes. |
| [src/admin/api.js](src/admin/api.js) | Every write the cabinet makes — services, `settings` (`saveWorkingHours`, `saveReminderHours`, and `saveSettings(patch)` for the profile/address/booking-rule columns: writes **only the keys passed**, validated by `validateSettingsFields()` against the same CHECKs as `schema.sql`; `map_url` must be `https://`), `days_off`, `blocked_slots`, `bookings`. Every call returns `{ ok, error }` and never throws, and every mutation reloads, on success, the store parts it may have changed (`run(query, parts)`). A new write must name everything it touches — e.g. a booking change also touches `clients`, because `client_stats` counts visits. |
| [src/admin/calendar.js](src/admin/calendar.js) | Cabinet's pure calendar math — month/week/day derivations from `bookings`/`blocked_slots`/`working_hours`. No React. Parallel to `schedule.js` but shaped for browsing any date, not just the client's next N bookable days. |
| [src/admin/analytics.js](src/admin/analytics.js) + [_shared/analytics.js](supabase/functions/_shared/analytics.js) | The «Аналитика» tab. The numbers are computed **on the server**: `AnalyticsSection.jsx` → `fetchAnalytics({ from, to })` (`api.js`) → `/api/analytics` ([api/analytics.ts](supabase/functions/api/analytics.ts)), which reads `bookings` (non-cancelled) and `client_stats` **as the master** (RLS = her salon only; non-master → 403), pages past `max_rows`, and runs `analyticsReport()` from `_shared/analytics.js` (pure, Node + Deno; also used by `e2e/unit` and by the fake in UI tests). "Now" there is **Tbilisi wall-clock time** (`wallClock(…, "Asia/Tbilisi")` → `{ day, min }`), not the device clock; date math uses `Date.UTC`. The response exposes only `id/name/telegram_username/phone/channel` of a client card. `src/admin/analytics.js` keeps only device-side bits: `currentMonthRange`, `rangeLabel`, `monthLabel`, `monthTitle`, `deltaLabel`. The tab refetches on a period change and when a content fingerprint of the store's `bookings`/`clients` changes (`dataStamp`) — not on every unchanged poll; the last answer stays dimmed (`data-stale`) while a new one loads, and a failure shows «Повторить». Only `status = 'ok'` rows count: already started → «Заработано» (visits), not yet → «Ожидается»; requests never count. Money is the row's own `price` (several services, in «Популярные услуги»: the row's price split in proportion to the `services` snapshot prices — `servicesOf()` — so a custom price adds up). The period is `{ from, to }` (both days inclusive, default and «Сбросить» = this calendar month, `currentMonthRange`), chosen only in `RangePicker.jsx` — no quick picks — a `react-day-picker` grid, **not** `<input type="date">` (broken in Telegram iOS); «к прошлому периоду» compares totals with `previousRange()` (same whole months, else same days). Services and clients rank by visits only. The default period and the labels use the device clock (`dateKey`/`parseKey`); whether a booking is a visit or still ahead is decided by the server's Tbilisi clock (above). «Постоянные клиенты» open the card through `clientFocus` (cleared on every tab switch, so `ClientsSection` expands it also on mount); «Редко приходят» share `contactLink()` with «Клиенты» ([src/admin/contact.js](src/admin/contact.js)). Unit-tested in `e2e/unit/analytics.spec.js`; the route in `e2e/integration/analytics.spec.js` and `tenancy.spec.js`. Deploy `api` **before** a frontend that calls it — an old `api` answers 404 and the tab shows the error. |
| [src/admin/components/](src/admin/components/) | One component per section of the cabinet page, plus `SignIn.jsx` and `Icons.jsx`. `CalendarSection.jsx` owns the month/week/day toggle and the selected date; `MonthGrid.jsx` wraps `react-day-picker` (custom `DayButton`, no default stylesheet — see `admin.css`); `WeekGrid.jsx` and `DayPanel.jsx` are hand-built, not calendar-library shaped. `SalonSection.jsx` («Настройки») edits the rest of `settings` in three groups — profile, address, booking rules — each with its own draft and «Сохранить» (like `ServicesSection`), while `ScheduleSection.jsx` saves working hours and reminders on every click. In `ServicesSection.jsx` the draft's array order **is** the service order: the drag handle — the only reorder control, there are no arrows — (`@dnd-kit/sortable`, one `PointerSensor` for mouse and finger — native HTML5 drag never fires on touch; the handle has `touch-action: none`, so only it starts a drag) reorder the draft, and «Сохранить» writes `services.sort = index + 1`, which both apps already `order by sort, id`. `time_of_day` and `info_blocks` are still SQL-only. `BookingSheet.jsx` is the one bottom sheet for bookings and clients, in three modes: `new` (the 4-step «Записать» wizard — client → service → day → time → check, from the Расписание header or a client card), `edit` (an existing booking or request, opened on the check step) and `client` («Новый клиент», or «Изменить» on a client with no upcoming booking). It shows errors inline, because the cabinet's toast sits in page flow under the backdrop, and reports back through `onDone({ toast, day?, view?, clientId? })`. |

A client booking in the store is `{ id, serviceId, serviceName, services, day, time,
duration, price, comment, status, cancelledBy }` — camelCase, normalized from the row in
`bookings.js` (`toBooking`). `duration` and `price` are denormalized on the row on
purpose: the master edits prices in the cabinet, and an old booking must keep showing
what was agreed (`duration`, `price`, `service_name` columns), plus `service_id` can go
`null` (`on delete set null`) if the service is deleted — the cabinet's service editor
deletes for real.

### Several services in one booking

A booking is **one row however many services it has** (1–`MAX_SERVICES` = 4), done
back to back in one window. `bookings.services` is the server-written snapshot
`[{ id, name, duration, price }]` in price-list order (`services.sort`, not tap order);
the scalar columns are its totals — `duration`/`price` the sums, `service_name` the
names joined by « + », `service_id` the first service. Everything that reads one row
(`busy_slots`, `bookings_no_overlap_ok`, reminders, toasts, «Заявки», the calendar,
`client_stats`) therefore works unchanged. One rule, written twice and changed
together: `services_total(ids)` in `schema.sql` (used by `assert_client_slot`,
`create_master_booking`, `update_master_booking`; `free_slots` sums the same way) and
`combineServices(pickServices(services, ids))` in `schedule.js` (client steps, the
cabinet sheet). The client sends only `services: [{ id }]` — the guard rewrites the
rest. Rejections: a duplicate id, more than 4, a missing/foreign id («Услуга не
найдена»), a total over 600 min or 99 999 ₽. `toBooking` falls back to the single
`service_id` shape when `services` is empty. In the
cabinet sheet `st.s` is the ids joined by commas (`"manicure,pedicure"`, `""` = none),
so comparisons and request keys stay plain strings; the service step ticks into
`st.sp` and «Дальше» commits it. Changing RPC arguments means the cabinet and
`schema.sql` must ship together: deploy `schema.sql` first.

## Conventions

- UI copy is Russian (`<html lang="ru">`); prices are whole Russian rubles (`₽`).
  Keep new strings in Russian, in both apps. Every price on screen and in a message
  goes through `formatPrice()` ([src/money.js](src/money.js) → `"2 500 ₽"`, with
  non-breaking spaces), and the bare symbol through `CURRENCY` — never type `₽` by hand.
  The price limit (0–99 999) lives in places that must agree:
  `services_price_check`, `bookings_price_check` and the `p_price` check of
  `create_master_booking`/`update_master_booking` (`schema.sql`), and
  `validatePrice()` (used by `validateServiceFields()` and the booking sheet) in
  `src/admin/api.js`. The same goes for a service's
  comment (`services.note`, ≤ 120 chars, shown to the client as «… · 90 мин»):
  `services_note_check`, `validateServiceFields()` and `scripts/master-config.mjs`.
- Both [src/index.css](src/index.css) and [src/admin/admin.css](src/admin/admin.css)
  define **their own** token layer at the top of the file: warm neutral surfaces plus a
  single `--accent`, written out **twice** — once for light, once for dark
  (`html[data-theme="dark"]` and a `prefers-color-scheme` copy covering the first
  frame). The two files' tokens currently have the same values, but they are not the
  same file — a change to one's palette does not require changing the other's, and
  vice versa. Within each file, both copies must list the same tokens, and **below
  those blocks there must be no literal color** (`#ddd`, `white`, `#fff`) — that rule is
  what keeps dark theme working in that file. `--accent` is for accent fills, borders,
  icons, the focus ring and the primary button; never for page or card surfaces.
  **Text** in the accent color uses `--accent-ink` (plain `--accent` is 3.9:1 on the
  light card), and text on an `--accent` fill uses `--on-accent` (near-black in both
  themes — light text can't reach 4.5:1 on that magenta). Form fields stay ≥ 16px:
  zoom is allowed (no `user-scalable=no`), and iOS zooms the page on focus below that.
- The palette is the app's own, not Telegram's: only safe-area comes from `--tg-*`
  (in the client and the cabinet; the owner console is the exception, see above).
  [src/theme.js](src/theme.js) sets `data-theme` on `<html>` from the client's
  `colorScheme` (system `prefers-color-scheme` in a browser), the header button
  overrides it into `localStorage`, and `syncChrome()` in `telegram.js` repaints the
  Telegram header/background to match — otherwise the seam around the Mini App is
  obvious. `initTheme()` guards against a second `onEvent("themeChanged")` subscription
  under `React.StrictMode`. Both apps call `initTheme()` independently and share the
  same `localStorage` key, so a manual theme choice made in one carries to the other.
- Fonts are Playfair Display (headings, prices) and Onest (everything else), loaded from
  Google Fonts in **both** [index.html](index.html) and [admin.html](admin.html), and
  reached through `--serif` / `--sans`, which carry system fallbacks for when the CDN
  is blocked.
- `viewport-fit=cover` in every HTML entry point is required, otherwise
  `env(safe-area-inset-*)` is 0 and a sticky footer sits under the home indicator.
- Neither app has an input primitive: forms use a raw `<input>`/`<textarea>` with
  `className="field"` and a `<label className="eyebrow" htmlFor>`. Native controls
  (`type="number"`, `time`, `date`) theme themselves via `color-scheme` on `:root` — do
  not add `-webkit-appearance` hacks.
- `react-day-picker` (month grid in the cabinet) is themed with a fully custom
  `classNames`/`components` map in `MonthGrid.jsx` — **do not** import
  `react-day-picker/style.css`; it would bring in literal colors that don't track
  `data-theme`. All layout for its table markup lives in `admin.css` under the
  `.rdp-*` classes.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
