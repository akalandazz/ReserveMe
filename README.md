# Salon booking — Telegram Mini Apps

Booking for beauty masters, inside Telegram. One React 19 + Vite codebase, Supabase
backend, sign-in only through Telegram (no passwords). One deployment serves many
masters ("salons").

| App | Entry | Who uses it |
|---|---|---|
| **Client** | `index.html` → `src/` | customers: browse services, request a booking, move/cancel their own |
| **Cabinet** | `admin.html` → `src/admin/` | the master: schedule, requests, clients, prices, analytics |
| **Owner console** | `owner.html` → `src/owner/` | whoever runs the deployment: connect, disable, delete masters |

The UI is in Russian; code and docs are in English. **[CLAUDE.md](CLAUDE.md) is the full
architecture reference** — read it before changing anything non-trivial.

## Prerequisites

- Node.js `^20.19.0` or `>=22.12.0` (Vite 8's requirement)
- Docker (for the local Supabase stack)

## Quick start (local, no real Telegram)

1. Install and start a local Supabase (seeds from `supabase/schema.sql`, serves the Edge Functions):

```bash
npm install
npx supabase start -x studio,imgproxy,logflare,vector,realtime,storage-api,mailpit,postgres-meta,supavisor
npx supabase status -o env        # copy API_URL and ANON_KEY
```

2. Create `.env.local`:

```ini
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<ANON_KEY from above>
```

3. Seed a dev salon and run the app:

```bash
npm run dev:login -- --setup      # once: salon "sandbox", fake bots, services, owner
npm run dev                       # http://localhost:5173 — keeps running
```

In a second terminal:

```bash
npm run dev:login                 # prints a signed link → open it as the client
npm run dev:login -- cabinet      # …as the master
npm run dev:login -- owner        # …as the owner
```

Links are valid for 1 hour. `dev:login` refuses to run against anything but localhost.
Opened without Telegram data, the apps load in a plain browser but stay signed out.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server for all three apps |
| `npm run build` | production build to `dist/` (separate bundle per app) |
| `npm run preview` | serve `dist/` |
| `npm run lint` | oxlint (not ESLint) |
| `npm run e2e -- --workers=1` | all Playwright tests; one worker, because integration specs share and wipe one database (`PW_CHANNEL=msedge` to use an installed browser) |
| `npm run add-master -- masters/<name>.json` | create a salon from a config (see `masters/example.json`) |

## Tests

All tests are Playwright, in three projects:

```bash
npx playwright install chromium                          # once per machine (or PW_CHANNEL=msedge)
npx playwright test --project=mobile-chromium            # UI, against an in-browser fake Supabase
npx playwright test --project=unit                       # pure modules from supabase/functions/_shared
npx playwright test --project=integration --workers=1    # real functions + RLS on the local stack
```

Integration tests need `SUPABASE_IT_URL`, `SUPABASE_IT_ANON_KEY`, `SUPABASE_IT_SERVICE_KEY`
(from `npx supabase status -o env`), are skipped without them, and **wipe bookings and
clients** in the local database. UI tests never touch a real project.

## Project layout

```
src/                 client app + modules shared by all apps
  App.jsx            screen stack, BackButton, polling
  screens/           one file per client screen
  supabase.js        Supabase client + session (shared)
  telegram.js        the only wrapper around window.Telegram.WebApp (shared)
  content.js         salon content store (read-only)
  bookings.js        the client's own bookings
  schedule.js        pure date/slot helpers
  admin/             cabinet: store.js (reads), api.js (all writes), components/
  owner/             owner console (talks only to /api/owner)
supabase/
  schema.sql         tables, RLS, functions, seed — re-runnable, the source of truth
  functions/api/     one Edge Function: /api/auth, bot, invite, master-notify, analytics, owner
  functions/send-reminders/   reminder sender, called by pg_cron
  functions/_shared/ pure logic shared with the unit tests
scripts/             add-master, dev-login, owner bot setup
e2e/                 Playwright: miniapp, cabinet, owner, unit, integration, support (fakes)
```

## Five things to know first

1. **Telegram is the only login.** The app sends the signed `initData` to `/api/auth`,
   which verifies it and returns a Supabase session kept in memory only.
   `window.Telegram` is `undefined` in a browser — always optional-chain it.
2. **Security is RLS, not the client.** The anon key ships in the bundle on purpose.
   Every rule lives in `schema.sql`; every table and function is scoped to a salon.
3. **A booking is a request, not a reservation.** The client inserts a `new` row; the
   master confirms it in the cabinet. There is no push — both apps poll.
4. **The client and cabinet are separate bundles.** Never import `src/screens` into
   `src/admin` or vice versa; each has its own CSS tokens (`index.css` / `admin.css`).
5. **Bot tokens stay on the server.** The owner console posts them once to `/api/owner`;
   they are stored in Supabase Vault and never returned, logged or put in the bundle.

## Deploying (short version)

1. Run `supabase/schema.sql` in the project's SQL Editor.
2. Set secrets in the dashboard (**Edge Functions → Secrets**) — **never** with
   `supabase secrets set` from this repo: it would push the fake test values from
   `supabase/config.toml`.
3. `npx supabase functions deploy api --no-verify-jwt` and
   `npx supabase functions deploy send-reminders --no-verify-jwt`.
4. Put the production `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in
   `.env.production` — it outranks the local `.env.local` in a build — run
   `npm run build`, and host `dist/` on any static HTTPS host (`vercel.json` is included).
5. Connect masters and their bots from the owner console.

Full checklist (auth settings, rate limits, reminders cron, migrations): the
**Deploying** item in [CLAUDE.md](CLAUDE.md).

To try a real bot on a phone, Telegram needs HTTPS: tunnel `npm run dev` (ngrok,
localtunnel), add the host to `server.allowedHosts` in `vite.config.js`, and set the URL
in @BotFather.
