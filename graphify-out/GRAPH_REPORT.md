# Graph Report - telegram-miniapp  (2026-11-29)

## Corpus Check
- 151 files · ~150,048 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .cmd 1)

## Summary
- 1262 nodes · 3432 edges · 66 communities (49 shown, 17 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 52 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c9c428ee`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- support.js
- OwnerApp.jsx
- add-master.mjs
- admin/api.js
- client-bot.js
- package.json
- ui.jsx
- bookings.js
- _shared/analytics.js
- Icon
- schema.sql
- telegram.js
- formatPrice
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
- ClientsSection.jsx
- anon
- react
- content.js
- owner.ts
- public.clients
- store.js
- App.jsx
- telegram-init-data.js
- auth.ts
- public.profiles
- qa.md
- AdminApp.jsx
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

## God Nodes (most connected - your core abstractions)
1. `BookingSheet()` - 37 edges
2. `public.bookings` - 36 edges
3. `BookingScreen()` - 34 edges
4. `react` - 33 edges
5. `AdminApp()` - 32 edges
6. `api()` - 27 edges
7. `Screen()` - 27 edges
8. `admin()` - 26 edges
9. `test` - 26 edges
10. `run()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Hard rules (break one = the change is wrong)` --references--> `createClient()`  [INFERRED]
  .claude/agents/frontend.md → src/admin/api.js
- `Every plan must answer` --references--> `hoursForDay()`  [INFERRED]
  .claude/agents/architect.md → src/schedule.js
- `Hard rules` --references--> `hoursForDay()`  [INFERRED]
  .claude/agents/backend.md → src/schedule.js
- `Every plan must answer` --references--> `combineServices()`  [INFERRED]
  .claude/agents/architect.md → src/schedule.js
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

## Communities (66 total, 17 thin omitted)

### Community 0 - "support.js"
Cohesion: 0.06
Nodes (75): analytics(), seed(), profileOf(), [DAY_C, DAY_M, DAY_X], botCalls(), calls, chat(), clientCard() (+67 more)

### Community 1 - "OwnerApp.jsx"
Cohesion: 0.07
Nodes (70): actionErrorText(), errorCopy(), fetchOverview(), ownerAction(), post(), MonthChart(), niceMax(), partsOf() (+62 more)

### Community 2 - "add-master.mjs"
Cohesion: 0.07
Nodes (37): is_master() / is_telegram_user() authorization, SALON_BOTS function secret, Salons (multi-tenancy boundary), parse(), API_URL, args, botsFileAt, botUsername() (+29 more)

### Community 3 - "admin/api.js"
Cohesion: 0.09
Nodes (40): Master's own bookings and custom price, blockSlot(), BOOKINGS, CHANNELS, CLIENTS, closeDay(), closeDayOnce(), deleteBooking() (+32 more)

### Community 4 - "client-bot.js"
Cohesion: 0.07
Nodes (41): VIEW, BASE_URL, SALON, SECRET, TOKEN, webhook, WEBHOOK_URL, answerInvite() (+33 more)

### Community 5 - "package.json"
Cohesion: 0.07
Nodes (36): dependencies, @dnd-kit/core@^6.3.1, @dnd-kit/sortable@^10.0.0, @dnd-kit/utilities@^3.2.2, react@^19.2.8, react-dom@^19.2.8, @supabase/supabase-js@^2.116.0, devDependencies (+28 more)

### Community 6 - "ui.jsx"
Cohesion: 0.21
Nodes (23): openPolicy(), useContent(), InfoScreen(), LocationScreen(), Section(), menuItems(), MenuScreen(), OperatorDetails() (+15 more)

### Community 7 - "bookings.js"
Cohesion: 0.13
Nodes (38): bookingsSnapshot(), byTime(), cancelMyBooking(), createBooking(), diff(), EMPTY, findSavedRequest(), fingerprint() (+30 more)

### Community 8 - "_shared/analytics.js"
Cohesion: 0.16
Nodes (27): NOV, NOW, addDays(), analyticsFor(), analyticsReport(), byStart(), CHART_MONTHS, inMonth() (+19 more)

### Community 9 - "Icon"
Cohesion: 0.20
Nodes (15): Hard rules, createService(), deleteService(), updateService(), validatePrice(), validateServiceFields(), BottomNav(), TABS (+7 more)

### Community 10 - "schema.sql"
Cohesion: 0.12
Nodes (28): bookings_client_created_idx, bookings_created_by_idx, bookings_guard_client, bookings_link_client, bookings_reminder_due_idx, bookings_reset_reminder, bookings_salon_client_idx, bookings_salon_day_idx (+20 more)

### Community 11 - "telegram.js"
Cohesion: 0.15
Nodes (27): contentSnapshot(), ContactScreen(), toggle(), WaitlistScreen(), atLeast(), cancelMessage(), greetingMessage(), haptic() (+19 more)

### Community 12 - "formatPrice"
Cohesion: 0.23
Nodes (18): ackCancellation(), approveBooking(), cancelBooking(), canMessageClient(), clientSeesStatus(), Cancellations(), metaLine(), RequestsSection() (+10 more)

### Community 13 - "fixtures.js"
Cohesion: 0.15
Nodes (8): DAY, DAY, ORDER, CLIENT, MASTER, OWNER, test, withTelegram()

### Community 14 - "server.ts"
Cohesion: 0.09
Nodes (36): handleAnalytics(), PageResult, Query, Row, selectAll(), statusOf(), ROUTES, handleInvite() (+28 more)

### Community 15 - "schedule.js"
Cohesion: 0.10
Nodes (40): Hard rules (break one = the change is wrong), Before you start, Checklist (CLAUDE.md is the reference — cite its heading), Output, Ownership check, Аналитика tab (server-computed), blockedMinutesForDay(), bookingCountsByDay() (+32 more)

### Community 16 - "AnalyticsSection.jsx"
Cohesion: 0.12
Nodes (29): react-day-picker@^9.14.0, react-day-picker, currentMonthRange(), deltaLabel(), fDayMonth, fDayMonthYear, firstOfMonth(), fMonthLong (+21 more)

### Community 17 - "public.owner_purge_salon"
Cohesion: 0.11
Nodes (19): info_blocks_salon_sort_idx, public.blocked_slots, public.claim_due_reminders(), public.days_off, public.days_open, public.free_slots(), public.hours_for_day(), public.info_blocks (+11 more)

### Community 18 - "BookingSheet.jsx"
Cohesion: 0.16
Nodes (25): clientFields(), clientResult(), createClient(), createMasterBooking(), fail(), fetchFreeSlotCounts(), fetchFreeSlots(), updateClient() (+17 more)

### Community 19 - "supabase.js"
Cohesion: 0.23
Nodes (16): acceptConsent(), applySession(), functionError(), initAuth(), listeners, loadRole(), publish(), retryRole() (+8 more)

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
Cohesion: 0.22
Nodes (17): addClientComment(), botInviteLink(), deleteClient(), deleteClientComment(), sendClientInvite(), commentDate(), isBookingPast(), pluralComments() (+9 more)

### Community 24 - "anon"
Cohesion: 0.19
Nodes (12): public.approve_booking(), public.assert_client_slot(), public.attach_client_account(), public.cancel_own_booking(), public.create_client_invite(), public.create_master_booking(), public.free_slot_counts(), public.owner_overview() (+4 more)

### Community 25 - "react"
Cohesion: 0.18
Nodes (16): react, react-dom, consentParagraphs(), DATA_LIST, MONTHS, operatorRows(), POLICY_DATE, policySections() (+8 more)

### Community 26 - "content.js"
Cohesion: 0.15
Nodes (16): busy_slots view, Status polling and seen-map toasts, cached, EMPTY, listeners, publish(), refreshAll(), refreshBusy() (+8 more)

### Community 27 - "owner.ts"
Cohesion: 0.12
Nodes (25): api Edge Function (single router), NOW, Action, BOT_TOKEN, Done, handleOwner(), misconfigured(), runAction() (+17 more)

### Community 28 - "public.clients"
Cohesion: 0.13
Nodes (17): client_comments_client_idx, client_comments_salon_client_idx, client_invites_salon_client_idx, client_invites_salon_telegram_idx, clients_account_to_bookings, clients_link_account, clients_salon_user_idx, clients_salon_username_uq (+9 more)

### Community 29 - "store.js"
Cohesion: 0.13
Nodes (14): adminSnapshot(), EMPTY, listeners, LOADERS, PARSE, PARTS, rawBookings, seq (+6 more)

### Community 30 - "App.jsx"
Cohesion: 0.17
Nodes (21): App(), BOOKING_STEPS, EMPTY_DRAFT, syncAndNotify(), changesToast(), lower(), refreshMyBookings(), resetMyBookings() (+13 more)

### Community 31 - "telegram-init-data.js"
Cohesion: 0.20
Nodes (11): Telegram as identity provider, check(), USER, enc, fail(), hexToBytes(), hmac(), MAX_INIT_DATA_LENGTH (+3 more)

### Community 32 - "auth.ts"
Cohesion: 0.27
Nodes (14): 152-ФЗ consent before account, Reminders via pg_cron and send-reminders, Failure, findOrCreateUser(), findSalon(), handleAuth(), hasConsent(), mintSession() (+6 more)

### Community 34 - "public.profiles"
Cohesion: 0.15
Nodes (11): profiles_claim_invites, profiles_grant_master, profiles_telegram_id_uq, public.client_app_match(), public.clients_link_account(), public.current_salon_id(), public.guard_client_booking(), public.is_master() (+3 more)

### Community 35 - "qa.md"
Cohesion: 0.25
Nodes (7): Before you start, Boundaries — you must not, Hand-offs, Hard rules, Output, Scope — you may edit, Validate

### Community 36 - "AdminApp.jsx"
Cohesion: 0.15
Nodes (20): AdminApp(), TAB_TITLES, ThemeToggle(), useSyncTheme(), SignIn(), StatsRow(), dropKind(), loadAdminData() (+12 more)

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
Cohesion: 0.33
Nodes (5): Before you start, Boundaries, Every plan must answer, Output, Scope

## Knowledge Gaps
- **24 isolated node(s):** `Аналитика tab (server-computed)`, `is_master() / is_telegram_user() authorization`, `First viewport: «Мастера» title, two summary cards, grouped list`, `Owner console layout (560px column, safe-area, two screens no router)`, `Accessibility: zoom on, fields ≥16px, contrast ≥4.5:1` (+19 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 344 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@playwright/test` connect `support.js` to `add-master.mjs`, `client-bot.js`, `package.json`, `_shared/analytics.js`, `formatPrice`, `fixtures.js`, `fake-supabase.js`, `reminders.js`, `owner.ts`, `telegram-init-data.js`?**
  _High betweenness centrality (0.191) - this node is a cross-community bridge._
- **What connects `Аналитика tab (server-computed)`, `is_master() / is_telegram_user() authorization`, `First viewport: «Мастера» title, two summary cards, grouped list` to the rest of the system?**
  _24 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `support.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06204906204906205 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `OwnerApp.jsx`, `admin/api.js`, `AdminApp.jsx`, `package.json`, `ui.jsx`, `bookings.js`, `Icon`, `telegram.js`, `formatPrice`, `schedule.js`, `AnalyticsSection.jsx`, `BookingSheet.jsx`, `supabase.js`, `ClientsSection.jsx`, `content.js`, `store.js`, `App.jsx`?**
  _High betweenness centrality (0.171) - this node is a cross-community bridge._
- **Should `OwnerApp.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.0680379746835443 - nodes in this community are weakly interconnected._
- **Why does `POLICY_VERSION` connect `fake-supabase.js` to `support.js`, `react`, `auth.ts`, `supabase.js`?**
  _High betweenness centrality (0.090) - this node is a cross-community bridge._
- **Should `add-master.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.07400555041628122 - nodes in this community are weakly interconnected._