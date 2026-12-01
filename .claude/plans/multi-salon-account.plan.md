# Plan: One Telegram account in several salons

**Source**: conversation 2026-12-02 (`/plan` — "Mira can be client of Vlada and opposite")
**Status**: approved — consent **per salon** (decided)
**Complexity**: Medium

## Summary
Today one Telegram account belongs to one salon (`profiles_telegram_id_uq`, 403 `other_salon`
in `/api/auth`, `bot_answer_client_invite`, `bot_claim_master`). Goal: Mira is `master` in her
salon A and a `user` (client) in Vlada's salon B — and the reverse — without the roles or data
ever crossing. Approach: **one account per (Telegram id, salon)** — signing in through salon B's
bot creates/finds a separate `auth.users` + `profiles` row in salon B. Every auth user still has
exactly one salon, so RLS, `current_salon_id()`, `is_master()`, `bookings.user_id`,
`clients.user_id` (unique), reminders and the owner console keep working unchanged. Consent to
personal-data processing (152-ФЗ) becomes per salon, because each master is a separate operator.

Rejected: one auth user with several salon memberships + "active salon" JWT claim — needs a
custom access-token hook, breaks two concurrent sessions (cabinet A + client B), and rewrites
`current_salon_id()`, which every policy depends on.

## Patterns to Mirror
| Category | Source | Pattern |
|---|---|---|
| Re-runnable schema | `supabase/schema.sql:214-235` | `add column if not exists`, guarded `do $$` blocks, `create unique index if not exists` |
| Definer functions | `supabase/schema.sql:2659-2715` | `security definer`, `set search_path = ''`, explicit `salon_id` filter, text outcomes, revoke from public/anon/authenticated + grant service_role |
| Route errors | `supabase/functions/api/auth.ts:63-68,303-307` | `Failure` + `must()`; logs codes only, never initData/tokens/e-mail |
| Consent | `supabase/functions/api/auth.ts:166-186` | check before any write; upsert `ignoreDuplicates` |
| Tests | `e2e/integration/tenancy.spec.js` | `main`/`beta` salons on local stack, `--workers=1` |

## Files to Change
| File | Action | Why |
|---|---|---|
| `supabase/schema.sql` | UPDATE | profiles unique key, consents per salon, salon-scoped `mark_bot_unreachable`, `bot_answer_client_invite`, `bot_claim_master` |
| `supabase/functions/api/auth.ts` | UPDATE | find/create by (telegram_id, salon), per-salon e-mail, per-salon consent, drop `other_salon` |
| `supabase/functions/send-reminders/index.ts` | UPDATE | pass salon to `mark_bot_unreachable` |
| `supabase/functions/api/invite.ts` | UPDATE | same |
| `supabase/functions/_shared/client-bot.js` | UPDATE | drop `other_salon` replies |
| `src/supabase.js`, `src/screens/AuthScreen.jsx`, `src/admin/components/SignIn.jsx` | UPDATE | drop `other_salon` status/copy |
| `e2e/integration/tenancy.spec.js`, `owner-salons.spec.js`, `client-invites.spec.js` | UPDATE | new cross-salon cases |
| `e2e/unit/client-bot.spec.js`, `e2e/unit/bot-setup.spec.js`, `e2e/support/fake-supabase.js` | UPDATE | drop `other_salon` |
| `scripts/dev-login*` | CHECK | must not assume one profile per `telegram_id` |
| `CLAUDE.md` | UPDATE | rewrite «One account, one salon», consent per salon |

## Tasks

### Task 1: Schema (backend) — `supabase/schema.sql`
- **Action**:
  1. Drop `profiles_telegram_id_uq`; add `profiles_salon_telegram_uq (salon_id, telegram_id)`.
  2. `consents`: add `salon_id smallint` (no FK — must outlive purge, like today). Backfill from
     `profiles` by `telegram_id` (today exactly one profile per Telegram id). Rows without a
     profile (purged salons) keep `salon_id` null as evidence. New key:
     unique `(telegram_id, salon_id, version)` (replace the PK `(telegram_id, version)`).
  3. `mark_bot_unreachable(p_salon smallint, p_telegram_id bigint)` — `where salon_id = p_salon`.
     Keep the old 1-arg overload until the new functions are deployed (dropped in Task 6).
  4. `bot_answer_client_invite`: profile lookup `and p.salon_id = p_salon`; remove the
     `other_salon` outcome. «A master's account can't accept» now applies within the salon only.
  5. `bot_claim_master`: same salon filter; remove `other_salon`.
  6. Verify salon scoping (expected already fine): `profiles_grant_master`,
     `profiles_claim_invites`, `owner_set_master`, `owner_overview.master_joined`,
     `bot_invite_recipient`, `clients_link_account`, `owner_purge_salon` (deleting the salon's
     `auth.users` is now strictly correct — they belong to no other salon).
  7. Update header comments («один аккаунт — один салон»).
- **Validate**: run `schema.sql` twice on the local stack (re-runnable); `npx playwright test --project=integration --workers=1`

### Task 2: Edge Functions (backend)
- **Action**:
  - `api/auth.ts`: remove the `other_salon` pre-check and `OtherSalon`; `findOrCreateUser`
    selects by `telegram_id` **and** `salon_id`; new accounts get e-mail
    `tg<id>.s<salonId>@<AUTH_EMAIL_DOMAIN>` (existing accounts keep `tg<id>@…`); in the
    `email_exists` fallback keep the `app_metadata.telegram_id` check, and the winner re-select
    filters by salon. `hasConsent(telegramId, salonId)` / `recordConsent(telegramId, salonId)`
    with `onConflict: "telegram_id,salon_id,version"`.
  - `send-reminders` and `api/invite.ts`: `mark_bot_unreachable({ p_salon, p_telegram_id })`.
  - `_shared/client-bot.js`: remove `other_salon` reply texts.
- **Validate**: `npx playwright test --project=unit`; integration project

### Task 3: Frontend (frontend)
- **Action**: remove the `other_salon` status/error mapping in `src/supabase.js` and its copy in
  `AuthScreen.jsx` / cabinet `SignIn.jsx`. Nothing else: `vs_seen_v1:<user id>` is already per
  account, the content cache per slug, and the apps open in separate Telegram webviews.
- **Validate**: `npm run lint`, `npm run build`, `npx playwright test --project=mobile-chromium`

### Task 4: Tests (qa)
- **Action**:
  - `tenancy.spec.js` — replace the 403 `other_salon` case: same Telegram id in `main` and
    `beta` → two different `auth.uid()`; master in `main` is not master in `beta`
    (`free_slots` → 403); `beta` bookings absent from `main`'s «Мои записи» and `client_stats`;
    consent asked separately per salon (`consent_required` in `beta` after consenting in
    `main`); `mark_bot_unreachable` for `main` leaves `beta` reminders untouched.
  - `owner-salons.spec.js` — a master link claimed by an existing client of another salon → `claimed`, role in the right salon only.
  - `client-invites.spec.js` — master of `main` accepts a `beta` invitation → `linked`/`pending`.
  - `fake-supabase.js`, `client-bot.spec.js`, `bot-setup.spec.js` — drop `other_salon`.
  - Check `scripts/dev-login` for a one-profile-per-`telegram_id` assumption.
- **Validate**: `npm run e2e -- --workers=1`

### Task 5: Docs
- **Action**: `CLAUDE.md` — rewrite «One account, one salon» (now: one account per Telegram id
  **per salon**, chosen by the bot), the consent bullet (per salon), `bot_answer_client_invite`
  outcomes. `POLICY_VERSION` bump only if the policy text changes.
- **Validate**: `graphify update .`

### Task 6: Cleanup (after deploy)
- **Action**: drop the 1-arg `mark_bot_unreachable(bigint)` overload in `schema.sql`.

## Deploy order
1. `schema.sql` (Task 1) → 2. `functions deploy api` + `send-reminders` **immediately after** →
3. frontend → 4. `schema.sql` again with Task 6.
Window between 1 and 2: the old `api` can't record a *first* consent (its upsert targets the old
key) — minutes, new users only. No second profile can appear until the new `api` is live, so the
old `maybeSingle()` by `telegram_id` stays safe.

## Validation
```bash
npm run lint
npm run build
npx playwright test --project=unit
npx playwright test --project=integration --workers=1
npx playwright test --project=mobile-chromium
```

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Operator in `src/legal.js` is global — Mira in Vlada's salon sees a consent naming the wrong operator (pre-existing, now actually hit) | High (legal) | **Separate task**: operator details per salon (`settings`). Per-salon consent is the minimum now. |
| Master role leaks between salons | Low (high impact) | Role is per profile row; tenancy tests |
| Old `api` + new schema: two profiles for one `telegram_id` | Medium | Only the new `api` creates second rows; deploy it right after the schema |
| Reminders silenced in all salons after one bot's 403 | Medium | `mark_bot_unreachable` scoped to the salon |
| Owner stats count one person several times | Low | Counts are per salon — correct |

## Acceptance
- [ ] Same Telegram id signs into two salons and gets two independent accounts
- [ ] Master in A has no master rights in B; client data never crosses
- [ ] Consent screen shown on first entry to each salon
- [ ] Invitations and master links work for a person already in another salon
- [ ] All Playwright projects pass; `CLAUDE.md` updated
