# Graph Report - telegram-miniapp  (2026-11-30)

## Corpus Check
- 154 files · ~159,966 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .cmd 1)

## Summary
- 1327 nodes · 3641 edges · 75 communities (56 shown, 19 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 51 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f4da6230`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- support.js
- OwnerApp.jsx
- master-config.mjs
- DayPanel.jsx
- client-bot.spec.js
- package.json
- ui.jsx
- bookings.js
- _shared/analytics.js
- ServicesSection.jsx
- schema.sql
- telegram.js
- AdminApp.jsx
- fixtures.js
- server.ts
- schedule.js
- AnalyticsSection.jsx
- public.owner_purge_salon
- BookingSheet.jsx
- supabase.js
- Design System: Owner Console
- fake-supabase.js
- reminders.js
- schedule.js
- anon
- react
- content.js
- owner.ts
- public.clients
- store.js
- add-master.mjs
- telegram-init-data.js
- auth.ts
- public.profiles
- qa.md
- owner.ts
- CLAUDE.md project guide
- backend.md
- booking-status.spec.js
- frontend.md
- cabinet/services-order.spec.js
- setup-admin-bot.mjs
- fresh-data.spec.js
- .oxlintrc.json
- Asymmetric bookings RLS
- Product principles (Telegram identity, data per master, request not booking, fresh over cached)
- cabinet/analytics.spec.js
- setup-owner-bot.mjs
- client-app.spec.js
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
- bot.ts
- BookingScreen.jsx
- public.salons
- server.ts
- client-bot.js
- salon-bots.js
- SalonSection.jsx
- public.profiles_claim_invites
- botStatus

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
- `Every plan must answer` --references--> `combineServices()`  [INFERRED]
  .claude/agents/architect.md → src/schedule.js
- `Every plan must answer` --references--> `hoursForDay()`  [INFERRED]
  .claude/agents/architect.md → src/schedule.js
- `Hard rules` --references--> `combineServices()`  [INFERRED]
  .claude/agents/backend.md → src/schedule.js
- `Hard rules` --references--> `hoursForDay()`  [INFERRED]
  .claude/agents/backend.md → src/schedule.js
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

## Communities (75 total, 19 thin omitted)

### Community 0 - "support.js"
Cohesion: 0.05
Nodes (83): analytics(), seed(), profileOf(), [DAY_C, DAY_M, DAY_X], botCalls(), calls, chat(), clientCard() (+75 more)

### Community 1 - "OwnerApp.jsx"
Cohesion: 0.07
Nodes (74): actionErrorText(), errorCopy(), fetchOverview(), ownerAction(), post(), MonthChart(), niceMax(), partsOf() (+66 more)

### Community 2 - "master-config.mjs"
Cohesion: 0.16
Nodes (11): DAYS, DEFAULT_TIME_OF_DAY, DEFAULT_WORKING_HOURS, isInt(), isObj(), parseMasterConfig(), parseWorkingHours(), SLOT_STEPS (+3 more)

### Community 3 - "DayPanel.jsx"
Cohesion: 0.17
Nodes (21): blockSlot(), closeDay(), closeDayOnce(), openDay(), openDayOnce(), ownSettings(), run(), saveReminderHours() (+13 more)

### Community 4 - "client-bot.spec.js"
Cohesion: 0.11
Nodes (10): VIEW, BASE_URL, SALON, SECRET, TOKEN, webhook, WEBHOOK_URL, BOT_DESCRIPTION (+2 more)

### Community 5 - "package.json"
Cohesion: 0.06
Nodes (39): dependencies, @dnd-kit/core@^6.3.1, @dnd-kit/sortable@^10.0.0, @dnd-kit/utilities@^3.2.2, react@^19.2.8, react-day-picker@^9.14.0, react-dom@^19.2.8, @supabase/supabase-js@^2.116.0 (+31 more)

### Community 6 - "ui.jsx"
Cohesion: 0.17
Nodes (34): react, App(), BOOKING_STEPS, EMPTY_DRAFT, useContent(), AuthScreen(), ConsentScreen(), ContactScreen() (+26 more)

### Community 7 - "bookings.js"
Cohesion: 0.12
Nodes (40): syncAndNotify(), bookingsSnapshot(), byTime(), cancelMyBooking(), changesToast(), createBooking(), diff(), EMPTY (+32 more)

### Community 8 - "_shared/analytics.js"
Cohesion: 0.15
Nodes (29): NOV, NOW, addDays(), analyticsFor(), analyticsReport(), byStart(), CHART_MONTHS, inMonth() (+21 more)

### Community 9 - "ServicesSection.jsx"
Cohesion: 0.27
Nodes (10): createService(), deleteService(), updateService(), nameOf(), position(), ServiceRow(), ServicesSection(), vertical() (+2 more)

### Community 10 - "schema.sql"
Cohesion: 0.10
Nodes (30): bookings_client_created_idx, bookings_created_by_idx, bookings_guard_client, bookings_link_client, bookings_reminder_due_idx, bookings_reset_reminder, bookings_salon_client_idx, bookings_salon_day_idx (+22 more)

### Community 11 - "telegram.js"
Cohesion: 0.13
Nodes (24): toggle(), WaitlistScreen(), atLeast(), cancelMessage(), haptic(), HAS_TG_BACK, init(), requestWriteAccess() (+16 more)

### Community 12 - "AdminApp.jsx"
Cohesion: 0.17
Nodes (22): AdminApp(), TAB_TITLES, ThemeToggle(), useSyncTheme(), ackCancellation(), approveBooking(), cancelBooking(), canMessageClient() (+14 more)

### Community 13 - "fixtures.js"
Cohesion: 0.14
Nodes (8): DAY, DAY, ORDER, CLIENT, MASTER, OWNER, test, withTelegram()

### Community 14 - "server.ts"
Cohesion: 0.15
Nodes (21): api Edge Function (single router), handleAnalytics(), PageResult, Query, Row, selectAll(), statusOf(), ROUTES (+13 more)

### Community 15 - "schedule.js"
Cohesion: 0.13
Nodes (31): agoRu(), blockedMinutesForDay(), bookingCountsByDay(), bookingsForDay(), buildDayRows(), eventGeometry(), fShortDate, hourLabels() (+23 more)

### Community 16 - "AnalyticsSection.jsx"
Cohesion: 0.16
Nodes (26): currentMonthRange(), deltaLabel(), fDayMonth, fDayMonthYear, firstOfMonth(), fMonthLong, fMonthShort, lastOfMonth() (+18 more)

### Community 17 - "public.owner_purge_salon"
Cohesion: 0.15
Nodes (10): public.assert_client_slot(), public.blocked_slots, public.claim_due_reminders(), public.days_off, public.days_open, public.free_slots(), public.hours_for_day(), public.owner_overview() (+2 more)

### Community 18 - "BookingSheet.jsx"
Cohesion: 0.10
Nodes (37): Hard rules, Master's own bookings and custom price, BOOKINGS, CHANNELS, clientFields(), clientResult(), CLIENTS, createClient() (+29 more)

### Community 19 - "supabase.js"
Cohesion: 0.15
Nodes (24): openPolicy(), SignIn(), consentParagraphs(), acceptConsent(), applySession(), authSnapshot(), functionError(), initAuth() (+16 more)

### Community 20 - "Design System: Owner Console"
Cohesion: 0.11
Nodes (15): First viewport: «Мастера» title, two summary cards, grouped list, Owner console surface brief (owner-html), admin.html (cabinet entry → src/admin/main.jsx), Design System: Owner Console, Owner console layout (560px column, safe-area, two screens no router), Secondary Ink (--ink-2), index.html (client entry → src/main.jsx), Playfair Display + Onest via Google Fonts (+7 more)

### Community 21 - "fake-supabase.js"
Cohesion: 0.17
Nodes (20): ANON_KEY, authUser(), b64url(), claims(), clientRow(), fakeJwt(), handle(), HOURS (+12 more)

### Community 22 - "reminders.js"
Cohesion: 0.15
Nodes (16): NOW, NOW, formatPrice(), fPrice, hhmm(), masterNotifyMessage(), pad(), dayLabel() (+8 more)

### Community 23 - "schedule.js"
Cohesion: 0.12
Nodes (30): Аналитика tab (server-computed), Days off / one-off open days rule, Several services in one booking, addClientComment(), botInviteLink(), deleteClient(), deleteClientComment(), commentDate() (+22 more)

### Community 24 - "anon"
Cohesion: 0.19
Nodes (13): client_comments_client_idx, client_comments_salon_client_idx, public.approve_booking(), public.attach_client_account(), public.cancel_own_booking(), public.client_comments, public.create_master_booking(), public.delete_client() (+5 more)

### Community 25 - "react"
Cohesion: 0.23
Nodes (10): DATA_LIST, MONTHS, OPERATOR, operatorRows(), POLICY_DATE, policySections(), RETENTION, STORAGE (+2 more)

### Community 26 - "content.js"
Cohesion: 0.15
Nodes (15): busy_slots view, Status polling and seen-map toasts, cached, EMPTY, listeners, publish(), refreshBusy(), refreshContent() (+7 more)

### Community 27 - "owner.ts"
Cohesion: 0.18
Nodes (14): NOW, COUNTS, delta(), MASTER_NAME_MAX, monthKeys(), monthOf(), OWNER_MONTHS, ownerActionError() (+6 more)

### Community 28 - "public.clients"
Cohesion: 0.16
Nodes (14): client_invites_salon_client_idx, client_invites_salon_telegram_idx, clients_account_to_bookings, clients_link_account, clients_salon_user_idx, clients_salon_username_uq, clients_user_id_uq, public.bot_answer_client_invite() (+6 more)

### Community 29 - "store.js"
Cohesion: 0.13
Nodes (18): adminSnapshot(), EMPTY, listeners, loadAdminData(), LOADERS, PARSE, PARTS, pollAdminData() (+10 more)

### Community 30 - "add-master.mjs"
Cohesion: 0.17
Nodes (23): API_URL, args, botOrFail(), dryRun, env(), Fail, fail(), file (+15 more)

### Community 31 - "telegram-init-data.js"
Cohesion: 0.20
Nodes (11): Telegram as identity provider, check(), USER, enc, fail(), hexToBytes(), hmac(), MAX_INIT_DATA_LENGTH (+3 more)

### Community 32 - "auth.ts"
Cohesion: 0.29
Nodes (13): 152-ФЗ consent before account, Reminders via pg_cron and send-reminders, Failure, findOrCreateUser(), findSalon(), handleAuth(), hasConsent(), mintSession() (+5 more)

### Community 34 - "public.profiles"
Cohesion: 0.14
Nodes (12): profiles_claim_invites, profiles_grant_master, profiles_telegram_id_uq, public.client_app_match(), public.clients_link_account(), public.current_salon_id(), public.guard_client_booking(), public.is_master() (+4 more)

### Community 35 - "qa.md"
Cohesion: 0.25
Nodes (7): Before you start, Boundaries — you must not, Hand-offs, Hard rules, Output, Scope — you may edit, Validate

### Community 36 - "owner.ts"
Cohesion: 0.18
Nodes (24): Action, BOT_TOKEN, botOrFail(), Done, Fail, importEnvBots(), isFail(), loadSalon() (+16 more)

### Community 37 - "CLAUDE.md project guide"
Cohesion: 0.18
Nodes (7): Master cabinet (admin.html), CLAUDE.md project guide, Client Mini App (index.html), graphify usage rules, Master role grant (profiles_grant_master), Owner console (owner.html), Playwright test projects (mobile-chromium, unit, integration)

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

### Community 42 - "setup-admin-bot.mjs"
Cohesion: 0.25
Nodes (5): BASE, BYPASS, CHAT_ID, RESET, TOKEN

### Community 43 - "fresh-data.spec.js"
Cohesion: 0.38
Nodes (3): dayKey(), occupy(), toMinutes()

### Community 44 - ".oxlintrc.json"
Cohesion: 0.29
Nodes (6): overrides, plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 46 - "Product principles (Telegram identity, data per master, request not booking, fresh over cached)"
Cohesion: 0.40
Nodes (3): States: loading skeleton, stale notice, error, Positioning: Telegram-native and multi-tenant, How it works: booking saved first, then chat with prefilled text

### Community 47 - "cabinet/analytics.spec.js"
Cohesion: 0.60
Nodes (4): dayKey(), monthIndex(), PAST, pickRange()

### Community 52 - "List row component (avatar, sparkline, count, chevron)"
Cohesion: 0.67
Nodes (3): Categorical avatar hues (--cat-1..8, per salon id), List row component (avatar, sparkline, count, chevron), Signature: Row Sparkline (6 bars)

### Community 65 - "architect.md"
Cohesion: 0.16
Nodes (9): Before you start, Boundaries, Every plan must answer, Output, Scope, Before you start, Checklist (CLAUDE.md is the reference — cite its heading), Output (+1 more)

### Community 66 - "bot.ts"
Cohesion: 0.17
Nodes (20): answerInvite(), Bot, call(), handleBot(), InviteIntent, inviteView(), loadBot(), loadSalon() (+12 more)

### Community 67 - "BookingScreen.jsx"
Cohesion: 0.20
Nodes (19): Hard rules (break one = the change is wrong), newRequestKey(), notifyMaster(), contentSnapshot(), refreshAll(), buildSlots(), combineServices(), dayLabel() (+11 more)

### Community 68 - "public.salons"
Cohesion: 0.18
Nodes (15): master_claims_salon_idx, public.bot_claim_master(), public.master_claims, public.owner_actions, public.owner_bot_setup_result(), public.owner_create_master_claim(), public.owner_create_salon(), public.owner_set_master() (+7 more)

### Community 69 - "server.ts"
Cohesion: 0.14
Nodes (15): CRON_SECRET, loadSalons(), Salon, admin, APP_URL, botCache, clientBotToken(), DEFAULT_SALON (+7 more)

### Community 70 - "client-bot.js"
Cohesion: 0.20
Nodes (17): appButton(), BACK, botReplies(), btn(), clean(), COMMAND_SECTIONS, inviteOffer(), isHttps() (+9 more)

### Community 71 - "salon-bots.js"
Cohesion: 0.26
Nodes (9): is_master() / is_telegram_user() authorization, SALON_BOTS function secret, Salons (multi-tenancy boundary), parse(), isObj(), KEYS, parseSalonBots(), signInTokens() (+1 more)

### Community 72 - "SalonSection.jsx"
Cohesion: 0.31
Nodes (10): normalizeSettingsFields(), saveSettings(), SLOT_STEPS, validateSettingsFields(), GROUPS, LEAD_STEPS, leadLabel(), leadOptions() (+2 more)

### Community 73 - "public.profiles_claim_invites"
Cohesion: 0.33
Nodes (4): info_blocks_salon_sort_idx, public.info_blocks, public.profiles_claim_invites(), public.profiles_grant_master()

## Knowledge Gaps
- **24 isolated node(s):** `Аналитика tab (server-computed)`, `is_master() / is_telegram_user() authorization`, `First viewport: «Мастера» title, two summary cards, grouped list`, `Owner console layout (560px column, safe-area, two screens no router)`, `Accessibility: zoom on, fields ≥16px, contrast ≥4.5:1` (+19 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 360 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@playwright/test` connect `support.js` to `master-config.mjs`, `client-bot.spec.js`, `package.json`, `salon-bots.js`, `_shared/analytics.js`, `ServicesSection.jsx`, `fixtures.js`, `fake-supabase.js`, `reminders.js`, `owner.ts`, `add-master.mjs`, `telegram-init-data.js`?**
  _High betweenness centrality (0.233) - this node is a cross-community bridge._
- **What connects `Аналитика tab (server-computed)`, `is_master() / is_telegram_user() authorization`, `First viewport: «Мастера» title, two summary cards, grouped list` to the rest of the system?**
  _24 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `support.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05341055341055341 - nodes in this community are weakly interconnected._
- **Why does `react` connect `ui.jsx` to `OwnerApp.jsx`, `DayPanel.jsx`, `BookingScreen.jsx`, `package.json`, `bookings.js`, `SalonSection.jsx`, `ServicesSection.jsx`, `telegram.js`, `AdminApp.jsx`, `schedule.js`, `AnalyticsSection.jsx`, `BookingSheet.jsx`, `supabase.js`, `schedule.js`, `react`, `content.js`, `store.js`?**
  _High betweenness centrality (0.143) - this node is a cross-community bridge._
- **Should `OwnerApp.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06712564543889846 - nodes in this community are weakly interconnected._
- **Why does `POLICY_VERSION` connect `fake-supabase.js` to `support.js`, `react`, `auth.ts`, `supabase.js`?**
  _High betweenness centrality (0.100) - this node is a cross-community bridge._
- **Should `client-bot.spec.js` be split into smaller, more focused modules?**
  _Cohesion score 0.10526315789473684 - nodes in this community are weakly interconnected._