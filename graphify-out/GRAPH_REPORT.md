# Graph Report - telegram-miniapp  (2026-11-30)

## Corpus Check
- 152 files · ~160,111 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .toml 1)

## Summary
- 1314 nodes · 3632 edges · 69 communities (51 shown, 18 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 51 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `91f71f86`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- support.js
- OwnerApp.jsx
- master-config.mjs
- DayPanel.jsx
- MyBookingsScreen.jsx
- package.json
- MenuScreen.jsx
- bookings.js
- AnalyticsSection.jsx
- AdminApp.jsx
- schema.sql
- telegram.js
- CLAUDE.md project guide
- fixtures.js
- server.ts
- schedule.js
- client-app.spec.js
- public.free_slots
- BookingSheet.jsx
- supabase.js
- Design System: Owner Console
- fake-supabase.js
- reminders.js
- ClientsSection.jsx
- anon
- App.jsx
- content.js
- owner.ts
- public.clients
- store.js
- bot-setup.js
- auth.ts
- reviewer.md
- public.profiles
- qa.md
- owner.ts
- ui.jsx
- backend.md
- booking-status.spec.js
- frontend.md
- cabinet/services-order.spec.js
- fresh-data.spec.js
- .oxlintrc.json
- Asymmetric bookings RLS
- Product principles (Telegram identity, data per master, request not booking, fresh over cached)
- cabinet/analytics.spec.js
- setup-owner-bot.mjs
- List row component (avatar, sparkline, count, chevron)
- .mcp.json
- vercel.json
- BackButton three-effects wiring
- Chart series palette (visits, upcoming, pending)
- Inset group component (12px radius)
- Stat card component
- Favicon (Vite lightning-bolt logo)
- SALON_BOTS secret (bot tokens per salon slug)
- graphify skill (/graphify trigger)
- architect.md
- client-bot.js
- public.salons
- salon-bots.js
- SalonSection.jsx

## God Nodes (most connected - your core abstractions)
1. `BookingSheet()` - 37 edges
2. `public.bookings` - 36 edges
3. `BookingScreen()` - 34 edges
4. `react` - 33 edges
5. `AdminApp()` - 32 edges
6. `api()` - 30 edges
7. `admin()` - 28 edges
8. `Screen()` - 27 edges
9. `@playwright/test` - 27 edges
10. `formatPrice()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Hard rules (break one = the change is wrong)` --references--> `sendToMaster()`  [INFERRED]
  .claude/agents/frontend.md → src/telegram.js
- `Hard rules` --references--> `hoursForDay()`  [INFERRED]
  .claude/agents/backend.md → src/schedule.js
- `Hard rules (break one = the change is wrong)` --references--> `createClient()`  [INFERRED]
  .claude/agents/frontend.md → src/admin/api.js
- `Hard rules (break one = the change is wrong)` --references--> `buildSlots()`  [INFERRED]
  .claude/agents/frontend.md → src/schedule.js
- `Hard rules` --references--> `combineServices()`  [INFERRED]
  .claude/agents/backend.md → src/schedule.js

## Import Cycles
- 3-file cycle: `src/content.js -> src/supabase.js -> src/telegram.js -> src/content.js`

## Hyperedges (group relationships)
- **Client booking request flow** — claude_delivery_model, claude_request_key_idempotency, claude_guard_client_booking, supabase_functions_api_master_notify, src_bookings [EXTRACTED 1.00]
- **Sign-in gate: Telegram initData, consent, salon** — claude_telegram_identity, claude_consent_152fz, claude_one_account_one_salon, supabase_functions_api_auth, supabase_functions_shared_telegram_init_data [EXTRACTED 1.00]
- **Owner console design rules (borrowed palette, two blocks, glyph-not-text, tonal grouping, one face, tabular counts)** — design_borrowed_palette_rule, design_two_blocks_rule, design_glyph_not_text_rule, design_tonal_grouping_rule, design_one_face_rule, design_tabular_count_rule [EXTRACTED 1.00]
- **Rules duplicated between SQL and schedule.js** — claude_hours_for_day_rule, claude_several_services, supabase_schema, src_schedule [INFERRED 0.85]
- **Four Vite HTML entry points (client, cabinet, owner console, privacy)** — index_client_entry, admin_cabinet_entry, owner_owner_entry, privacy_privacy_entry [INFERRED 0.95]

## Communities (69 total, 18 thin omitted)

### Community 0 - "support.js"
Cohesion: 0.05
Nodes (87): is_master() / is_telegram_user() authorization, SALON_BOTS function secret, Salons (multi-tenancy boundary), analytics(), seed(), profileOf(), [DAY_C, DAY_M, DAY_X], botCalls() (+79 more)

### Community 1 - "OwnerApp.jsx"
Cohesion: 0.07
Nodes (74): actionErrorText(), errorCopy(), fetchOverview(), ownerAction(), post(), MonthChart(), niceMax(), partsOf() (+66 more)

### Community 2 - "master-config.mjs"
Cohesion: 0.10
Nodes (25): API_URL, args, botOrFail(), dryRun, env(), Fail, fail(), file (+17 more)

### Community 3 - "DayPanel.jsx"
Cohesion: 0.11
Nodes (30): Master's own bookings and custom price, blockSlot(), BOOKINGS, CHANNELS, CLIENTS, closeDay(), closeDayOnce(), deleteBooking() (+22 more)

### Community 4 - "MyBookingsScreen.jsx"
Cohesion: 0.23
Nodes (14): changesToast(), lower(), CURRENCY, formatPrice(), fPrice, beforeLabel(), MyBookingsScreen(), RemindersRow() (+6 more)

### Community 5 - "package.json"
Cohesion: 0.06
Nodes (38): dependencies, @dnd-kit/core@^6.3.1, @dnd-kit/sortable@^10.0.0, @dnd-kit/utilities@^3.2.2, react@^19.2.8, react-day-picker@^9.14.0, react-dom@^19.2.8, @supabase/supabase-js@^2.116.0 (+30 more)

### Community 6 - "MenuScreen.jsx"
Cohesion: 0.39
Nodes (8): bookingsSnapshot(), subscribeBookings(), useMyBookings(), menuItems(), MenuScreen(), tgUser(), Icon(), NavRow()

### Community 7 - "bookings.js"
Cohesion: 0.11
Nodes (43): Аналитика tab (server-computed), byTime(), cancelMyBooking(), createBooking(), diff(), EMPTY, findSavedRequest(), fingerprint() (+35 more)

### Community 8 - "AnalyticsSection.jsx"
Cohesion: 0.15
Nodes (29): NOV, NOW, addDays(), analyticsFor(), analyticsReport(), byStart(), CHART_MONTHS, inMonth() (+21 more)

### Community 9 - "AdminApp.jsx"
Cohesion: 0.20
Nodes (15): Hard rules, createService(), deleteService(), updateService(), validatePrice(), validateServiceFields(), BottomNav(), TABS (+7 more)

### Community 10 - "schema.sql"
Cohesion: 0.11
Nodes (29): bookings_client_created_idx, bookings_created_by_idx, bookings_guard_client, bookings_link_client, bookings_reminder_due_idx, bookings_reset_reminder, bookings_salon_client_idx, bookings_salon_day_idx (+21 more)

### Community 11 - "telegram.js"
Cohesion: 0.18
Nodes (21): contentSnapshot(), ContactScreen(), atLeast(), cancelMessage(), greetingMessage(), HAS_TG_BACK, init(), masterName() (+13 more)

### Community 12 - "CLAUDE.md project guide"
Cohesion: 0.18
Nodes (7): Master cabinet (admin.html), CLAUDE.md project guide, Client Mini App (index.html), graphify usage rules, Master role grant (profiles_grant_master), Owner console (owner.html), Playwright test projects (mobile-chromium, unit, integration)

### Community 13 - "fixtures.js"
Cohesion: 0.15
Nodes (8): DAY, DAY, ORDER, CLIENT, MASTER, OWNER, test, withTelegram()

### Community 14 - "server.ts"
Cohesion: 0.11
Nodes (30): handleAnalytics(), PageResult, Query, Row, selectAll(), statusOf(), ROUTES, handleInvite() (+22 more)

### Community 15 - "schedule.js"
Cohesion: 0.14
Nodes (30): Every plan must answer, Hard rules (break one = the change is wrong), Checklist (CLAUDE.md is the reference — cite its heading), blockedMinutesForDay(), bookingCountsByDay(), bookingsForDay(), buildDayRows(), commentDate() (+22 more)

### Community 16 - "client-app.spec.js"
Cohesion: 0.14
Nodes (29): currentMonthRange(), deltaLabel(), fDayMonth, fDayMonthYear, firstOfMonth(), fMonthLong, fMonthShort, lastOfMonth() (+21 more)

### Community 18 - "BookingSheet.jsx"
Cohesion: 0.16
Nodes (25): clientFields(), clientResult(), createClient(), createMasterBooking(), fail(), fetchFreeSlotCounts(), fetchFreeSlots(), updateClient() (+17 more)

### Community 19 - "supabase.js"
Cohesion: 0.18
Nodes (21): acceptConsent(), applySession(), authSnapshot(), functionError(), initAuth(), listeners, loadRole(), publish() (+13 more)

### Community 20 - "Design System: Owner Console"
Cohesion: 0.11
Nodes (15): First viewport: «Мастера» title, two summary cards, grouped list, Owner console surface brief (owner-html), admin.html (cabinet entry → src/admin/main.jsx), Design System: Owner Console, Owner console layout (560px column, safe-area, two screens no router), Secondary Ink (--ink-2), index.html (client entry → src/main.jsx), Playfair Display + Onest via Google Fonts (+7 more)

### Community 21 - "fake-supabase.js"
Cohesion: 0.16
Nodes (20): ANON_KEY, authUser(), b64url(), claims(), fakeJwt(), handle(), HOURS, initDataFor() (+12 more)

### Community 22 - "reminders.js"
Cohesion: 0.15
Nodes (16): NOW, NOW, formatPrice(), fPrice, hhmm(), masterNotifyMessage(), pad(), dayLabel() (+8 more)

### Community 23 - "ClientsSection.jsx"
Cohesion: 0.19
Nodes (21): addClientComment(), botInviteLink(), deleteClient(), deleteClientComment(), pluralComments(), appStatus(), channelLabel(), ClientsSection() (+13 more)

### Community 24 - "anon"
Cohesion: 0.15
Nodes (16): client_comments_client_idx, client_comments_salon_client_idx, public.approve_booking(), public.assert_client_slot(), public.attach_client_account(), public.cancel_own_booking(), public.client_comments, public.create_client_invite() (+8 more)

### Community 25 - "App.jsx"
Cohesion: 0.12
Nodes (45): react, react-dom, openPolicy(), App(), BOOKING_STEPS, EMPTY_DRAFT, syncAndNotify(), refreshMyBookings() (+37 more)

### Community 26 - "content.js"
Cohesion: 0.18
Nodes (14): busy_slots view, cached, EMPTY, listeners, publish(), refreshAll(), refreshBusy(), refreshContent() (+6 more)

### Community 27 - "owner.ts"
Cohesion: 0.18
Nodes (13): NOW, COUNTS, delta(), MASTER_NAME_MAX, monthKeys(), monthOf(), OWNER_MONTHS, ownerReport() (+5 more)

### Community 28 - "public.clients"
Cohesion: 0.13
Nodes (15): client_invites_salon_client_idx, client_invites_salon_telegram_idx, clients_account_to_bookings, clients_link_account, clients_salon_user_idx, clients_salon_username_uq, clients_user_id_uq, public.bot_answer_client_invite() (+7 more)

### Community 29 - "store.js"
Cohesion: 0.09
Nodes (36): Status polling and seen-map toasts, AdminApp(), TAB_TITLES, ThemeToggle(), useSyncTheme(), ackCancellation(), approveBooking(), cancelBooking() (+28 more)

### Community 30 - "bot-setup.js"
Cohesion: 0.40
Nodes (8): BOT_TOKEN, botCall(), botSetupCalls(), salonAppUrl(), setupSalonBots(), short(), webhookUrlFor(), BOT_COMMANDS

### Community 31 - "auth.ts"
Cohesion: 0.11
Nodes (26): api Edge Function (single router), 152-ФЗ consent before account, Reminders via pg_cron and send-reminders, Telegram as identity provider, check(), USER, Failure, findOrCreateUser() (+18 more)

### Community 32 - "reviewer.md"
Cohesion: 0.50
Nodes (3): Before you start, Output, Ownership check

### Community 34 - "public.profiles"
Cohesion: 0.10
Nodes (17): info_blocks_salon_sort_idx, profiles_claim_invites, profiles_grant_master, profiles_telegram_id_uq, public.client_app_match(), public.clients_link_account(), public.current_salon_id(), public.days_off (+9 more)

### Community 35 - "qa.md"
Cohesion: 0.25
Nodes (7): Before you start, Boundaries — you must not, Hand-offs, Hard rules, Output, Scope — you may edit, Validate

### Community 36 - "owner.ts"
Cohesion: 0.12
Nodes (34): Action, BOT_TOKEN, botOrFail(), botStatus(), clientBotUsername(), Done, Fail, handleOwner() (+26 more)

### Community 37 - "ui.jsx"
Cohesion: 0.29
Nodes (9): apply(), currentTheme(), fromClient(), initTheme(), listeners, manual, subscribeTheme(), toggleTheme() (+1 more)

### Community 38 - "backend.md"
Cohesion: 0.29
Nodes (6): Before you start, Boundaries — you must not, Hand-offs, Output, Scope — you may edit, Validate

### Community 39 - "booking-status.spec.js"
Cohesion: 0.18
Nodes (8): dayKey(), fromMiniApp(), offsetDate(), DAY, mine(), openMyBookings(), reachMove(), bookingRow()

### Community 40 - "frontend.md"
Cohesion: 0.29
Nodes (6): Before you start, Boundaries — you must not edit, Hand-offs, Output, Scope — you may edit, Validate

### Community 41 - "cabinet/services-order.spec.js"
Cohesion: 0.39
Nodes (5): center(), mouseDrag(), row(), SERVICES, touchDrag()

### Community 43 - "fresh-data.spec.js"
Cohesion: 0.38
Nodes (3): dayKey(), occupy(), toMinutes()

### Community 44 - ".oxlintrc.json"
Cohesion: 0.29
Nodes (6): overrides, plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 45 - "Asymmetric bookings RLS"
Cohesion: 0.40
Nodes (4): Client card to account linking (invites), guard_client_booking() trigger, Days off / one-off open days rule, Several services in one booking

### Community 46 - "Product principles (Telegram identity, data per master, request not booking, fresh over cached)"
Cohesion: 0.40
Nodes (3): States: loading skeleton, stale notice, error, Positioning: Telegram-native and multi-tenant, How it works: booking saved first, then chat with prefilled text

### Community 47 - "cabinet/analytics.spec.js"
Cohesion: 0.20
Nodes (6): dayKey(), monthIndex(), PAST, pickRange(), DAY, clientRow()

### Community 52 - "List row component (avatar, sparkline, count, chevron)"
Cohesion: 0.67
Nodes (3): Categorical avatar hues (--cat-1..8, per salon id), List row component (avatar, sparkline, count, chevron), Signature: Row Sparkline (6 bars)

### Community 65 - "architect.md"
Cohesion: 0.40
Nodes (4): Before you start, Boundaries, Output, Scope

### Community 66 - "client-bot.js"
Cohesion: 0.08
Nodes (41): VIEW, answerInvite(), Bot, call(), handleBot(), InviteIntent, inviteView(), loadBot() (+33 more)

### Community 68 - "public.salons"
Cohesion: 0.14
Nodes (19): master_claims_salon_idx, public.bot_claim_master(), public.claim_due_reminders(), public.master_claims, public.owner_actions, public.owner_bot_setup_result(), public.owner_create_master_claim(), public.owner_create_salon() (+11 more)

### Community 71 - "salon-bots.js"
Cohesion: 0.39
Nodes (6): parse(), isObj(), KEYS, parseSalonBots(), signInTokens(), stringifySalonBots()

### Community 72 - "SalonSection.jsx"
Cohesion: 0.31
Nodes (10): normalizeSettingsFields(), saveSettings(), SLOT_STEPS, validateSettingsFields(), GROUPS, LEAD_STEPS, leadLabel(), leadOptions() (+2 more)

## Knowledge Gaps
- **24 isolated node(s):** `First viewport: «Мастера» title, two summary cards, grouped list`, `Owner console layout (560px column, safe-area, two screens no router)`, `Accessibility: zoom on, fields ≥16px, contrast ≥4.5:1`, `Users: clients, masters, mini-app owners`, `Deployment: HTTPS tunnel, BotFather /newapp, static dist/` (+19 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 347 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@playwright/test` connect `support.js` to `client-bot.js`, `master-config.mjs`, `MyBookingsScreen.jsx`, `package.json`, `salon-bots.js`, `AnalyticsSection.jsx`, `fixtures.js`, `fake-supabase.js`, `reminders.js`, `owner.ts`, `bot-setup.js`, `auth.ts`?**
  _High betweenness centrality (0.228) - this node is a cross-community bridge._
- **What connects `First viewport: «Мастера» title, two summary cards, grouped list`, `Owner console layout (560px column, safe-area, two screens no router)`, `Accessibility: zoom on, fields ≥16px, contrast ≥4.5:1` to the rest of the system?**
  _24 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `support.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05037481259370315 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App.jsx` to `OwnerApp.jsx`, `DayPanel.jsx`, `MyBookingsScreen.jsx`, `package.json`, `bookings.js`, `SalonSection.jsx`, `AdminApp.jsx`, `telegram.js`, `schedule.js`, `client-app.spec.js`, `BookingSheet.jsx`, `supabase.js`, `ClientsSection.jsx`, `content.js`, `store.js`?**
  _High betweenness centrality (0.189) - this node is a cross-community bridge._
- **Should `OwnerApp.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06712564543889846 - nodes in this community are weakly interconnected._
- **Why does `Days off / one-off open days rule` connect `Asymmetric bookings RLS` to `schema.sql`, `bookings.js`?**
  _High betweenness centrality (0.095) - this node is a cross-community bridge._
- **Should `master-config.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.10080645161290322 - nodes in this community are weakly interconnected._