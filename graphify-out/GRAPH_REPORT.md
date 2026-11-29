# Graph Report - telegram-miniapp  (2026-11-29)

## Corpus Check
- 151 files · ~147,328 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 2, .graphify-bak 1, .example 1)

## Summary
- 1227 nodes · 3388 edges · 65 communities (49 shown, 16 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.84)
- Token cost: 326,593 input · 0 output

## Community Hubs (Navigation)
- Integration Test Suite
- Owner Console UI
- Salon Tenancy and Bots
- Cabinet Booking Writes
- Client Bot Texts
- Package Dependencies
- Client App Shell
- Client Bookings Store
- Analytics Report Engine
- Cabinet App Shell
- Bookings Schema and Triggers
- Client Status Toasts
- Requests and Analytics Tab
- Cabinet UI Specs
- Analytics Route
- Cabinet Calendar Math
- Analytics Period Labels
- Schema Tables and Indexes
- Booking Sheet RPCs
- Sign-in and Consent
- Owner Console Design
- Fake Supabase Harness
- Notify and Reminder Units
- Clients Section and Invites
- Schema Roles and Grants
- Legal Texts
- Client Content and Availability
- Owner Overview Logic
- Client Comments and Invites Schema
- Cabinet Data Store
- Client Bot Webhook
- Telegram initData Validation
- Auth Route
- Client Card Specs
- Profile Triggers
- Owner Route
- Theme Sync
- Three Apps Overview
- Reminders and Consent
- Booking Status Spec
- Client Menu Screen
- Service Reorder Spec
- Cabinet Bot Setup
- Fresh Data Spec
- Oxlint Config
- Booking Rules Concepts
- Product Principles
- Analytics UI Spec
- Owner Bot Setup
- List Row and Avatars
- MCP Config
- Vercel Config
- Client Navigation
- Month Chart
- Inset Group Rule
- Stat Card Rule
- Favicon
- Supabase Setup Docs
- Graphify Skill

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
- `Direction contract: native Telegram screen thesis` --semantically_similar_to--> `Creative North Star: The Native Settings Screen`  [INFERRED] [semantically similar]
  .impeccable/surfaces/owner-html.md → DESIGN.md
- `ownerRows()` --calls--> `monthKeys()`  [EXTRACTED]
  e2e/support/fake-supabase.js → supabase/functions/_shared/owner.js
- `handle()` --calls--> `analyticsReport()`  [EXTRACTED]
  e2e/support/fake-supabase.js → supabase/functions/_shared/analytics.js
- `handle()` --calls--> `parseRange()`  [EXTRACTED]
  e2e/support/fake-supabase.js → supabase/functions/_shared/analytics.js
- `handle()` --calls--> `ownerReport()`  [EXTRACTED]
  e2e/support/fake-supabase.js → supabase/functions/_shared/owner.js

## Import Cycles
- 3-file cycle: `src/content.js -> src/supabase.js -> src/telegram.js -> src/content.js`

## Hyperedges (group relationships)
- **Client booking request flow** — claude_delivery_model, claude_request_key_idempotency, claude_guard_client_booking, supabase_functions_api_master_notify, src_bookings [EXTRACTED 1.00]
- **Sign-in gate: Telegram initData, consent, salon** — claude_telegram_identity, claude_consent_152fz, claude_one_account_one_salon, supabase_functions_api_auth, supabase_functions_shared_telegram_init_data [EXTRACTED 1.00]
- **Rules duplicated between SQL and schedule.js** — claude_hours_for_day_rule, claude_several_services, supabase_schema, src_schedule [INFERRED 0.85]
- **Four Vite HTML entry points (client, cabinet, owner console, privacy)** — index_client_entry, admin_cabinet_entry, owner_owner_entry, privacy_privacy_entry [INFERRED 0.95]
- **Owner console design rules (borrowed palette, two blocks, glyph-not-text, tonal grouping, one face, tabular counts)** — design_borrowed_palette_rule, design_two_blocks_rule, design_glyph_not_text_rule, design_tonal_grouping_rule, design_one_face_rule, design_tabular_count_rule [EXTRACTED 1.00]

## Communities (65 total, 16 thin omitted)

### Community 0 - "Integration Test Suite"
Cohesion: 0.06
Nodes (76): analytics(), seed(), profileOf(), [DAY_C, DAY_M, DAY_X], botCalls(), calls, chat(), clientCard() (+68 more)

### Community 1 - "Owner Console UI"
Cohesion: 0.07
Nodes (70): actionErrorText(), errorCopy(), fetchOverview(), ownerAction(), post(), MonthChart(), niceMax(), partsOf() (+62 more)

### Community 2 - "Salon Tenancy and Bots"
Cohesion: 0.07
Nodes (37): is_master() / is_telegram_user() authorization, SALON_BOTS function secret, Salons (multi-tenancy boundary), parse(), API_URL, args, botsFileAt, botUsername() (+29 more)

### Community 3 - "Cabinet Booking Writes"
Cohesion: 0.09
Nodes (40): Master's own bookings and custom price, blockSlot(), BOOKINGS, CHANNELS, CLIENTS, closeDay(), closeDayOnce(), deleteBooking() (+32 more)

### Community 4 - "Client Bot Texts"
Cohesion: 0.08
Nodes (30): VIEW, BASE_URL, SALON, SECRET, TOKEN, webhook, WEBHOOK_URL, appButton() (+22 more)

### Community 5 - "Package Dependencies"
Cohesion: 0.06
Nodes (38): dependencies, @dnd-kit/core@^6.3.1, @dnd-kit/sortable@^10.0.0, @dnd-kit/utilities@^3.2.2, react@^19.2.8, react-day-picker@^9.14.0, react-dom@^19.2.8, @supabase/supabase-js@^2.116.0 (+30 more)

### Community 6 - "Client App Shell"
Cohesion: 0.19
Nodes (31): App(), BOOKING_STEPS, EMPTY_DRAFT, useContent(), AuthScreen(), ConsentScreen(), ContactScreen(), InfoScreen() (+23 more)

### Community 7 - "Client Bookings Store"
Cohesion: 0.14
Nodes (37): byTime(), cancelMyBooking(), createBooking(), diff(), EMPTY, findSavedRequest(), fingerprint(), listeners (+29 more)

### Community 8 - "Analytics Report Engine"
Cohesion: 0.15
Nodes (29): NOV, NOW, addDays(), analyticsFor(), analyticsReport(), byStart(), CHART_MONTHS, inMonth() (+21 more)

### Community 9 - "Cabinet App Shell"
Cohesion: 0.13
Nodes (26): AdminApp(), TAB_TITLES, ThemeToggle(), useSyncTheme(), cancelBooking(), canMessageClient(), clientSeesStatus(), createService() (+18 more)

### Community 10 - "Bookings Schema and Triggers"
Cohesion: 0.12
Nodes (28): bookings_client_created_idx, bookings_created_by_idx, bookings_guard_client, bookings_link_client, bookings_reminder_due_idx, bookings_reset_reminder, bookings_salon_client_idx, bookings_salon_day_idx (+20 more)

### Community 11 - "Client Status Toasts"
Cohesion: 0.14
Nodes (27): syncAndNotify(), changesToast(), lower(), refreshMyBookings(), contentSnapshot(), beforeLabel(), MyBookingsScreen(), RemindersRow() (+19 more)

### Community 12 - "Requests and Analytics Tab"
Cohesion: 0.15
Nodes (24): Аналитика tab (server-computed), ackCancellation(), approveBooking(), Cancellations(), metaLine(), RequestsSection(), card(), clientMessage() (+16 more)

### Community 13 - "Cabinet UI Specs"
Cohesion: 0.15
Nodes (8): DAY, DAY, ORDER, CLIENT, MASTER, OWNER, test, withTelegram()

### Community 14 - "Analytics Route"
Cohesion: 0.16
Nodes (22): handleAnalytics(), PageResult, Query, Row, selectAll(), statusOf(), ROUTES, handleInvite() (+14 more)

### Community 15 - "Cabinet Calendar Math"
Cohesion: 0.15
Nodes (25): agoRu(), blockedMinutesForDay(), bookingCountsByDay(), bookingsForDay(), buildDayRows(), eventGeometry(), fShortDate, hourLabels() (+17 more)

### Community 16 - "Analytics Period Labels"
Cohesion: 0.17
Nodes (25): currentMonthRange(), deltaLabel(), fDayMonth, fDayMonthYear, firstOfMonth(), fMonthLong, fMonthShort, lastOfMonth() (+17 more)

### Community 17 - "Schema Tables and Indexes"
Cohesion: 0.11
Nodes (19): info_blocks_salon_sort_idx, public.blocked_slots, public.claim_due_reminders(), public.days_off, public.days_open, public.free_slots(), public.hours_for_day(), public.info_blocks (+11 more)

### Community 18 - "Booking Sheet RPCs"
Cohesion: 0.15
Nodes (26): clientFields(), clientResult(), createClient(), createMasterBooking(), fail(), fetchFreeSlotCounts(), fetchFreeSlots(), updateClient() (+18 more)

### Community 19 - "Sign-in and Consent"
Cohesion: 0.15
Nodes (25): openPolicy(), SignIn(), consentParagraphs(), acceptConsent(), applySession(), authSnapshot(), functionError(), initAuth() (+17 more)

### Community 20 - "Owner Console Design"
Cohesion: 0.11
Nodes (15): First viewport: «Мастера» title, two summary cards, grouped list, Owner console surface brief (owner-html), admin.html (cabinet entry → src/admin/main.jsx), Design System: Owner Console, Owner console layout (560px column, safe-area, two screens no router), Secondary Ink (--ink-2), index.html (client entry → src/main.jsx), Playfair Display + Onest via Google Fonts (+7 more)

### Community 21 - "Fake Supabase Harness"
Cohesion: 0.16
Nodes (19): ANON_KEY, authUser(), b64url(), claims(), clientRow(), fakeJwt(), handle(), HOURS (+11 more)

### Community 22 - "Notify and Reminder Units"
Cohesion: 0.15
Nodes (16): NOW, NOW, formatPrice(), fPrice, hhmm(), masterNotifyMessage(), pad(), dayLabel() (+8 more)

### Community 23 - "Clients Section and Invites"
Cohesion: 0.19
Nodes (20): addClientComment(), botInviteLink(), deleteClient(), deleteClientComment(), sendClientInvite(), commentDate(), isBookingPast(), pluralBookings() (+12 more)

### Community 24 - "Schema Roles and Grants"
Cohesion: 0.19
Nodes (12): public.approve_booking(), public.assert_client_slot(), public.attach_client_account(), public.cancel_own_booking(), public.create_client_invite(), public.create_master_booking(), public.free_slot_counts(), public.owner_overview() (+4 more)

### Community 25 - "Legal Texts"
Cohesion: 0.18
Nodes (14): react, react-dom, DATA_LIST, MONTHS, OPERATOR, operatorRows(), POLICY_DATE, policySections() (+6 more)

### Community 26 - "Client Content and Availability"
Cohesion: 0.15
Nodes (16): busy_slots view, Status polling and seen-map toasts, cached, EMPTY, listeners, publish(), refreshAll(), refreshBusy() (+8 more)

### Community 27 - "Owner Overview Logic"
Cohesion: 0.16
Nodes (15): NOW, call(), COUNTS, delta(), MASTER_NAME_MAX, monthKeys(), monthOf(), OWNER_MONTHS (+7 more)

### Community 28 - "Client Comments and Invites Schema"
Cohesion: 0.13
Nodes (17): client_comments_client_idx, client_comments_salon_client_idx, client_invites_salon_client_idx, client_invites_salon_telegram_idx, clients_account_to_bookings, clients_link_account, clients_salon_user_idx, clients_salon_username_uq (+9 more)

### Community 29 - "Cabinet Data Store"
Cohesion: 0.13
Nodes (14): adminSnapshot(), EMPTY, listeners, LOADERS, PARSE, PARTS, rawBookings, seq (+6 more)

### Community 30 - "Client Bot Webhook"
Cohesion: 0.20
Nodes (16): answerInvite(), Bot, call(), handleBot(), InviteIntent, inviteView(), loadBot(), loadSalon() (+8 more)

### Community 31 - "Telegram initData Validation"
Cohesion: 0.20
Nodes (11): Telegram as identity provider, check(), USER, enc, fail(), hexToBytes(), hmac(), MAX_INIT_DATA_LENGTH (+3 more)

### Community 32 - "Auth Route"
Cohesion: 0.33
Nodes (12): Failure, findOrCreateUser(), findSalon(), handleAuth(), hasConsent(), mintSession(), must(), OtherSalon (+4 more)

### Community 33 - "Client Card Specs"
Cohesion: 0.18
Nodes (5): DAY, dayKey(), fromMiniApp(), offsetDate(), bookingRow()

### Community 34 - "Profile Triggers"
Cohesion: 0.15
Nodes (11): profiles_claim_invites, profiles_grant_master, profiles_telegram_id_uq, public.client_app_match(), public.clients_link_account(), public.current_salon_id(), public.guard_client_booking(), public.is_master() (+3 more)

### Community 35 - "Owner Route"
Cohesion: 0.22
Nodes (12): api Edge Function (single router), Action, BOT_TOKEN, Done, handleOwner(), misconfigured(), runAction(), env() (+4 more)

### Community 36 - "Theme Sync"
Cohesion: 0.27
Nodes (10): syncChrome(), apply(), currentTheme(), fromClient(), initTheme(), listeners, manual, subscribeTheme() (+2 more)

### Community 37 - "Three Apps Overview"
Cohesion: 0.18
Nodes (7): Master cabinet (admin.html), CLAUDE.md project guide, Client Mini App (index.html), graphify usage rules, Master role grant (profiles_grant_master), Owner console (owner.html), Playwright test projects (mobile-chromium, unit, integration)

### Community 38 - "Reminders and Consent"
Cohesion: 0.22
Nodes (7): 152-ФЗ consent before account, Reminders via pg_cron and send-reminders, sendByBot(), CRON_SECRET, loadSalons(), Salon, clientBotToken()

### Community 39 - "Booking Status Spec"
Cohesion: 0.25
Nodes (4): DAY, mine(), openMyBookings(), reachMove()

### Community 40 - "Client Menu Screen"
Cohesion: 0.39
Nodes (8): bookingsSnapshot(), subscribeBookings(), useMyBookings(), menuItems(), MenuScreen(), tgUser(), Icon(), NavRow()

### Community 41 - "Service Reorder Spec"
Cohesion: 0.39
Nodes (5): center(), mouseDrag(), row(), SERVICES, touchDrag()

### Community 42 - "Cabinet Bot Setup"
Cohesion: 0.25
Nodes (5): BASE, BYPASS, CHAT_ID, RESET, TOKEN

### Community 43 - "Fresh Data Spec"
Cohesion: 0.38
Nodes (3): dayKey(), occupy(), toMinutes()

### Community 44 - "Oxlint Config"
Cohesion: 0.29
Nodes (6): overrides, plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 45 - "Booking Rules Concepts"
Cohesion: 0.40
Nodes (4): Client card to account linking (invites), guard_client_booking() trigger, Days off / one-off open days rule, Several services in one booking

### Community 46 - "Product Principles"
Cohesion: 0.40
Nodes (3): States: loading skeleton, stale notice, error, Positioning: Telegram-native and multi-tenant, How it works: booking saved first, then chat with prefilled text

### Community 47 - "Analytics UI Spec"
Cohesion: 0.60
Nodes (4): dayKey(), monthIndex(), PAST, pickRange()

### Community 52 - "List Row and Avatars"
Cohesion: 0.67
Nodes (3): Categorical avatar hues (--cat-1..8, per salon id), List row component (avatar, sparkline, count, chevron), Signature: Row Sparkline (6 bars)

## Knowledge Gaps
- **24 isolated node(s):** `is_master() / is_telegram_user() authorization`, `Master role grant (profiles_grant_master)`, `Client card to account linking (invites)`, `Screen stack navigation (no router)`, `Аналитика tab (server-computed)` (+19 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 318 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@playwright/test` connect `Integration Test Suite` to `Salon Tenancy and Bots`, `Client Bot Texts`, `Package Dependencies`, `Analytics Report Engine`, `Requests and Analytics Tab`, `Cabinet UI Specs`, `Fake Supabase Harness`, `Notify and Reminder Units`, `Owner Overview Logic`, `Telegram initData Validation`?**
  _High betweenness centrality (0.204) - this node is a cross-community bridge._
- **What connects `is_master() / is_telegram_user() authorization`, `Master role grant (profiles_grant_master)`, `Client card to account linking (invites)` to the rest of the system?**
  _24 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Integration Test Suite` be split into smaller, more focused modules?**
  _Cohesion score 0.060396039603960394 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Legal Texts` to `Owner Console UI`, `Cabinet Booking Writes`, `Package Dependencies`, `Client App Shell`, `Client Bookings Store`, `Cabinet App Shell`, `Client Status Toasts`, `Requests and Analytics Tab`, `Cabinet Calendar Math`, `Analytics Period Labels`, `Booking Sheet RPCs`, `Sign-in and Consent`, `Clients Section and Invites`, `Client Content and Availability`, `Cabinet Data Store`?**
  _High betweenness centrality (0.174) - this node is a cross-community bridge._
- **Should `Owner Console UI` be split into smaller, more focused modules?**
  _Cohesion score 0.07059607059607059 - nodes in this community are weakly interconnected._
- **Why does `POLICY_VERSION` connect `Integration Test Suite` to `Auth Route`, `Cabinet UI Specs`, `Sign-in and Consent`, `Fake Supabase Harness`, `Legal Texts`?**
  _High betweenness centrality (0.094) - this node is a cross-community bridge._
- **Should `Salon Tenancy and Bots` be split into smaller, more focused modules?**
  _Cohesion score 0.07400555041628122 - nodes in this community are weakly interconnected._