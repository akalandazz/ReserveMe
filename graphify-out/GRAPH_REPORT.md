# Graph Report - telegram-miniapp  (2026-12-02)

## Corpus Check
- 153 files · ~163,900 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 2, .example 1, .toml 1)

## Summary
- 1352 nodes · 3703 edges · 76 communities (59 shown, 17 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 52 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7bd35de3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- support.js
- OwnerApp.jsx
- master-config.mjs
- DayPanel.jsx
- telegram.js
- package.json
- dev-login-url.mjs
- bookings.js
- AnalyticsSection.jsx
- formatPrice
- schema.sql
- client-app.spec.js
- CLAUDE.md project guide
- fixtures.js
- server.ts
- schedule.js
- client-app.spec.js
- public.owner_purge_salon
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
- src/theme.js
- telegram-init-data.js
- public.profiles
- qa.md
- owner.ts
- App.jsx
- backend.md
- booking-status.spec.js
- frontend.md
- cabinet/services-order.spec.js
- dependencies
- fresh-data.spec.js
- .oxlintrc.json
- ServicesSection.jsx
- Product principles (Telegram identity, data per master, request not booking, fresh over cached)
- cabinet/analytics.spec.js
- MyBookingsScreen.jsx
- setup-owner-bot.mjs
- public.profiles_claim_invites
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
- scripts
- public.salons
- @supabase/supabase-js
- vite
- salon-bots.js
- SalonSection.jsx
- Asymmetric bookings RLS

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
10. `ClientsSection()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Hard rules (break one = the change is wrong)` --references--> `dateKey()`  [INFERRED]
  .claude/agents/frontend.md → src/schedule.js
- `Every plan must answer` --references--> `hoursForDay()`  [INFERRED]
  .claude/agents/architect.md → src/schedule.js
- `Hard rules` --references--> `hoursForDay()`  [INFERRED]
  .claude/agents/backend.md → src/schedule.js
- `Hard rules (break one = the change is wrong)` --references--> `hoursForDay()`  [INFERRED]
  .claude/agents/frontend.md → src/schedule.js
- `Hard rules (break one = the change is wrong)` --references--> `createClient()`  [INFERRED]
  .claude/agents/frontend.md → src/admin/api.js

## Import Cycles
- 3-file cycle: `src/content.js -> src/supabase.js -> src/telegram.js -> src/content.js`

## Hyperedges (group relationships)
- **Client booking request flow** — claude_delivery_model, claude_request_key_idempotency, claude_guard_client_booking, supabase_functions_api_master_notify, src_bookings [EXTRACTED 1.00]
- **Sign-in gate: Telegram initData, consent, salon** — claude_telegram_identity, claude_consent_152fz, claude_one_account_one_salon, supabase_functions_api_auth, supabase_functions_shared_telegram_init_data [EXTRACTED 1.00]
- **Owner console design rules (borrowed palette, two blocks, glyph-not-text, tonal grouping, one face, tabular counts)** — design_borrowed_palette_rule, design_two_blocks_rule, design_glyph_not_text_rule, design_tonal_grouping_rule, design_one_face_rule, design_tabular_count_rule [EXTRACTED 1.00]
- **Rules duplicated between SQL and schedule.js** — claude_hours_for_day_rule, claude_several_services, supabase_schema, src_schedule [INFERRED 0.85]
- **Four Vite HTML entry points (client, cabinet, owner console, privacy)** — index_client_entry, admin_cabinet_entry, owner_owner_entry, privacy_privacy_entry [INFERRED 0.95]

## Communities (76 total, 17 thin omitted)

### Community 0 - "support.js"
Cohesion: 0.05
Nodes (84): analytics(), seed(), profileOf(), [DAY_C, DAY_M, DAY_X], botCalls(), calls, chat(), clientCard() (+76 more)

### Community 1 - "OwnerApp.jsx"
Cohesion: 0.06
Nodes (81): actionErrorText(), appBase(), errorCopy(), fetchOverview(), ownerAction(), post(), MonthChart(), niceMax() (+73 more)

### Community 2 - "master-config.mjs"
Cohesion: 0.10
Nodes (25): API_URL, args, botOrFail(), dryRun, env(), Fail, fail(), file (+17 more)

### Community 3 - "DayPanel.jsx"
Cohesion: 0.17
Nodes (21): blockSlot(), closeDay(), closeDayOnce(), openDay(), openDayOnce(), ownSettings(), run(), saveReminderHours() (+13 more)

### Community 4 - "telegram.js"
Cohesion: 0.18
Nodes (22): contentSnapshot(), toggle(), WaitlistScreen(), atLeast(), cancelMessage(), copyText(), haptic(), HAS_TG_BACK (+14 more)

### Community 5 - "package.json"
Cohesion: 0.17
Nodes (14): devDependencies, oxlint@^1.79.0, @playwright/test@^1.63.0, supabase@^2.119.0, @types/react@^19.2.18, @types/react-dom@^19.2.4, name, private (+6 more)

### Community 6 - "dev-login-url.mjs"
Cohesion: 0.11
Nodes (16): APPS, assertLocalFrontend(), dataCheckString, DEV, fields, hash, hashPart, initData (+8 more)

### Community 7 - "bookings.js"
Cohesion: 0.10
Nodes (46): Аналитика tab (server-computed), busy_slots view, byTime(), cancelMyBooking(), createBooking(), diff(), EMPTY, findSavedRequest() (+38 more)

### Community 8 - "AnalyticsSection.jsx"
Cohesion: 0.11
Nodes (35): NOV, NOW, handleAnalytics(), PageResult, Query, Row, selectAll(), statusOf() (+27 more)

### Community 9 - "formatPrice"
Cohesion: 0.27
Nodes (14): ackCancellation(), approveBooking(), Cancellations(), metaLine(), RequestsSection(), card(), clientMessage(), inviteMessage() (+6 more)

### Community 10 - "schema.sql"
Cohesion: 0.11
Nodes (30): bookings_client_created_idx, bookings_created_by_idx, bookings_guard_client, bookings_link_client, bookings_reminder_due_idx, bookings_reset_reminder, bookings_salon_client_idx, bookings_salon_day_idx (+22 more)

### Community 12 - "CLAUDE.md project guide"
Cohesion: 0.18
Nodes (7): Master cabinet (admin.html), CLAUDE.md project guide, Client Mini App (index.html), graphify usage rules, Master role grant (profiles_grant_master), Owner console (owner.html), Playwright test projects (mobile-chromium, unit, integration)

### Community 13 - "fixtures.js"
Cohesion: 0.14
Nodes (8): DAY, DAY, ORDER, CLIENT, MASTER, OWNER, test, withTelegram()

### Community 14 - "server.ts"
Cohesion: 0.11
Nodes (32): api Edge Function (single router), ROUTES, handleInvite(), sendByBot(), handleMasterNotify(), notified, send(), handleOwner() (+24 more)

### Community 15 - "schedule.js"
Cohesion: 0.10
Nodes (36): Before you start, Checklist (CLAUDE.md is the reference — cite its heading), Output, Ownership check, react-day-picker, agoRu(), blockedMinutesForDay(), bookingCountsByDay() (+28 more)

### Community 16 - "client-app.spec.js"
Cohesion: 0.15
Nodes (26): currentMonthRange(), deltaLabel(), fDayMonth, fDayMonthYear, firstOfMonth(), fMonthLong, fMonthShort, lastOfMonth() (+18 more)

### Community 17 - "public.owner_purge_salon"
Cohesion: 0.18
Nodes (9): public.blocked_slots, public.claim_due_reminders(), public.days_off, public.days_open, public.free_slots(), public.hours_for_day(), public.owner_create_salon(), public.owner_purge_salon() (+1 more)

### Community 18 - "BookingSheet.jsx"
Cohesion: 0.10
Nodes (41): Master's own bookings and custom price, AdminApp(), BOOKINGS, cancelBooking(), canMessageClient(), CHANNELS, clientFields(), clientResult() (+33 more)

### Community 19 - "supabase.js"
Cohesion: 0.18
Nodes (21): acceptConsent(), applySession(), authSnapshot(), functionError(), initAuth(), listeners, loadRole(), publish() (+13 more)

### Community 20 - "Design System: Owner Console"
Cohesion: 0.11
Nodes (15): First viewport: «Мастера» title, two summary cards, grouped list, Owner console surface brief (owner-html), admin.html (cabinet entry → src/admin/main.jsx), Design System: Owner Console, Owner console layout (560px column, safe-area, two screens no router), Secondary Ink (--ink-2), index.html (client entry → src/main.jsx), Playfair Display + Onest via Google Fonts (+7 more)

### Community 21 - "fake-supabase.js"
Cohesion: 0.17
Nodes (20): ANON_KEY, authUser(), b64url(), claims(), clientRow(), fakeJwt(), handle(), HOURS (+12 more)

### Community 22 - "reminders.js"
Cohesion: 0.15
Nodes (16): NOW, NOW, formatPrice(), fPrice, hhmm(), masterNotifyMessage(), pad(), dayLabel() (+8 more)

### Community 23 - "ClientsSection.jsx"
Cohesion: 0.27
Nodes (14): addClientComment(), botInviteLink(), deleteClient(), deleteClientComment(), sendClientInvite(), commentDate(), isBookingPast(), shortDate() (+6 more)

### Community 24 - "anon"
Cohesion: 0.15
Nodes (16): client_comments_client_idx, client_comments_salon_client_idx, public.approve_booking(), public.assert_client_slot(), public.attach_client_account(), public.cancel_own_booking(), public.client_comments, public.create_client_invite() (+8 more)

### Community 25 - "App.jsx"
Cohesion: 0.17
Nodes (16): react, openPolicy(), SignIn(), consentParagraphs(), DATA_LIST, MONTHS, OPERATOR, operatorRows() (+8 more)

### Community 26 - "content.js"
Cohesion: 0.16
Nodes (15): Status polling and seen-map toasts, cached, EMPTY, listeners, publish(), refreshAll(), refreshBusy(), refreshContent() (+7 more)

### Community 27 - "owner.ts"
Cohesion: 0.17
Nodes (15): NOW, APP_URL_MAX, COUNTS, delta(), MASTER_NAME_MAX, monthKeys(), monthOf(), OWNER_MONTHS (+7 more)

### Community 28 - "public.clients"
Cohesion: 0.16
Nodes (13): client_invites_salon_client_idx, client_invites_salon_telegram_idx, clients_account_to_bookings, clients_link_account, clients_salon_user_idx, clients_salon_username_uq, clients_user_id_uq, public.bot_answer_client_invite() (+5 more)

### Community 29 - "store.js"
Cohesion: 0.13
Nodes (18): adminSnapshot(), EMPTY, listeners, loadAdminData(), LOADERS, PARSE, PARTS, pollAdminData() (+10 more)

### Community 30 - "bot-setup.js"
Cohesion: 0.40
Nodes (8): BOT_TOKEN, botCall(), botSetupCalls(), salonAppUrl(), setupSalonBots(), short(), webhookUrlFor(), BOT_COMMANDS

### Community 31 - "auth.ts"
Cohesion: 0.29
Nodes (13): 152-ФЗ consent before account, Reminders via pg_cron and send-reminders, Failure, findOrCreateUser(), findSalon(), handleAuth(), hasConsent(), mintSession() (+5 more)

### Community 32 - "src/theme.js"
Cohesion: 0.27
Nodes (10): useSyncTheme(), apply(), currentTheme(), fromClient(), initTheme(), listeners, manual, subscribeTheme() (+2 more)

### Community 33 - "telegram-init-data.js"
Cohesion: 0.20
Nodes (11): Telegram as identity provider, check(), USER, enc, fail(), hexToBytes(), hmac(), MAX_INIT_DATA_LENGTH (+3 more)

### Community 34 - "public.profiles"
Cohesion: 0.15
Nodes (11): profiles_claim_invites, profiles_grant_master, profiles_telegram_id_uq, public.client_app_match(), public.clients_link_account(), public.current_salon_id(), public.guard_client_booking(), public.is_master() (+3 more)

### Community 35 - "qa.md"
Cohesion: 0.25
Nodes (7): Before you start, Boundaries — you must not, Hand-offs, Hard rules, Output, Scope — you may edit, Validate

### Community 36 - "owner.ts"
Cohesion: 0.13
Nodes (33): Action, BOT_TOKEN, botOrFail(), botStatus(), clientBotUsername(), Done, Fail, importEnvBots() (+25 more)

### Community 37 - "App.jsx"
Cohesion: 0.19
Nodes (30): App(), BOOKING_STEPS, EMPTY_DRAFT, useContent(), AuthScreen(), ConsentScreen(), ContactScreen(), InfoScreen() (+22 more)

### Community 38 - "backend.md"
Cohesion: 0.25
Nodes (7): Before you start, Boundaries — you must not, Hand-offs, Hard rules, Output, Scope — you may edit, Validate

### Community 39 - "booking-status.spec.js"
Cohesion: 0.18
Nodes (8): dayKey(), fromMiniApp(), offsetDate(), DAY, mine(), openMyBookings(), reachMove(), bookingRow()

### Community 40 - "frontend.md"
Cohesion: 0.25
Nodes (7): Before you start, Boundaries — you must not edit, Hand-offs, Hard rules (break one = the change is wrong), Output, Scope — you may edit, Validate

### Community 41 - "cabinet/services-order.spec.js"
Cohesion: 0.39
Nodes (5): center(), mouseDrag(), row(), SERVICES, touchDrag()

### Community 42 - "dependencies"
Cohesion: 0.18
Nodes (11): dependencies, @dnd-kit/core@^6.3.1, @dnd-kit/sortable@^10.0.0, @dnd-kit/utilities@^3.2.2, react@^19.2.8, react-day-picker@^9.14.0, react-dom@^19.2.8, @dnd-kit/core (+3 more)

### Community 43 - "fresh-data.spec.js"
Cohesion: 0.38
Nodes (3): dayKey(), occupy(), toMinutes()

### Community 44 - ".oxlintrc.json"
Cohesion: 0.29
Nodes (6): overrides, plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 45 - "ServicesSection.jsx"
Cohesion: 0.17
Nodes (16): TAB_TITLES, ThemeToggle(), createService(), deleteService(), updateService(), validateServiceFields(), BottomNav(), TABS (+8 more)

### Community 46 - "Product principles (Telegram identity, data per master, request not booking, fresh over cached)"
Cohesion: 0.40
Nodes (3): States: loading skeleton, stale notice, error, Positioning: Telegram-native and multi-tenant, How it works: booking saved first, then chat with prefilled text

### Community 47 - "cabinet/analytics.spec.js"
Cohesion: 0.60
Nodes (4): dayKey(), monthIndex(), PAST, pickRange()

### Community 48 - "MyBookingsScreen.jsx"
Cohesion: 0.21
Nodes (16): syncAndNotify(), bookingsSnapshot(), changesToast(), lower(), refreshMyBookings(), subscribeBookings(), useMyBookings(), pickServices() (+8 more)

### Community 50 - "public.profiles_claim_invites"
Cohesion: 0.33
Nodes (4): info_blocks_salon_sort_idx, public.info_blocks, public.profiles_claim_invites(), public.profiles_grant_master()

### Community 52 - "List row component (avatar, sparkline, count, chevron)"
Cohesion: 0.67
Nodes (3): Categorical avatar hues (--cat-1..8, per salon id), List row component (avatar, sparkline, count, chevron), Signature: Row Sparkline (6 bars)

### Community 65 - "architect.md"
Cohesion: 0.33
Nodes (5): Before you start, Boundaries, Every plan must answer, Output, Scope

### Community 66 - "client-bot.js"
Cohesion: 0.09
Nodes (39): VIEW, answerInvite(), Bot, call(), handleBot(), InviteIntent, inviteView(), loadBot() (+31 more)

### Community 67 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, add-master, build, dev, dev:login, e2e, lint, preview

### Community 68 - "public.salons"
Cohesion: 0.16
Nodes (16): master_claims_salon_idx, public.bot_claim_master(), public.master_claims, public.owner_actions, public.owner_bot_setup_result(), public.owner_create_master_claim(), public.owner_set_master(), public.owner_set_salon_bots() (+8 more)

### Community 69 - "@supabase/supabase-js"
Cohesion: 0.40
Nodes (6): @supabase/supabase-js@^2.116.0, @supabase/supabase-js, fail(), setup(), must(), tomlSecret()

### Community 70 - "vite"
Cohesion: 0.33
Nodes (4): vite@^8.2.2, @vitejs/plugin-react@^6.1.0, vite, @vitejs/plugin-react

### Community 71 - "salon-bots.js"
Cohesion: 0.26
Nodes (9): is_master() / is_telegram_user() authorization, SALON_BOTS function secret, Salons (multi-tenancy boundary), parse(), isObj(), KEYS, parseSalonBots(), signInTokens() (+1 more)

### Community 72 - "SalonSection.jsx"
Cohesion: 0.31
Nodes (10): normalizeSettingsFields(), saveSettings(), SLOT_STEPS, validateSettingsFields(), GROUPS, LEAD_STEPS, leadLabel(), leadOptions() (+2 more)

### Community 74 - "Asymmetric bookings RLS"
Cohesion: 0.40
Nodes (4): Client card to account linking (invites), guard_client_booking() trigger, Days off / one-off open days rule, Several services in one booking

## Knowledge Gaps
- **24 isolated node(s):** `Master role grant (profiles_grant_master)`, `graphify usage rules`, `First viewport: «Мастера» title, two summary cards, grouped list`, `Owner console layout (560px column, safe-area, two screens no router)`, `Accessibility: zoom on, fields ≥16px, contrast ≥4.5:1` (+19 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 367 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@playwright/test` connect `support.js` to `telegram-init-data.js`, `client-bot.js`, `master-config.mjs`, `package.json`, `salon-bots.js`, `AnalyticsSection.jsx`, `formatPrice`, `fixtures.js`, `fake-supabase.js`, `reminders.js`, `owner.ts`, `bot-setup.js`?**
  _High betweenness centrality (0.219) - this node is a cross-community bridge._
- **What connects `Master role grant (profiles_grant_master)`, `graphify usage rules`, `First viewport: «Мастера» title, two summary cards, grouped list` to the rest of the system?**
  _24 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `support.js` be split into smaller, more focused modules?**
  _Cohesion score 0.052623261694058156 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App.jsx` to `OwnerApp.jsx`, `DayPanel.jsx`, `telegram.js`, `package.json`, `App.jsx`, `bookings.js`, `SalonSection.jsx`, `formatPrice`, `dependencies`, `ServicesSection.jsx`, `schedule.js`, `client-app.spec.js`, `MyBookingsScreen.jsx`, `BookingSheet.jsx`, `supabase.js`, `ClientsSection.jsx`, `content.js`, `store.js`?**
  _High betweenness centrality (0.164) - this node is a cross-community bridge._
- **Should `OwnerApp.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06202686202686203 - nodes in this community are weakly interconnected._
- **Why does `Salons (multi-tenancy boundary)` connect `salon-bots.js` to `support.js`, `schema.sql`?**
  _High betweenness centrality (0.104) - this node is a cross-community bridge._
- **Should `master-config.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.10080645161290322 - nodes in this community are weakly interconnected._