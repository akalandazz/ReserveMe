# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Clients** of a beauty master (nails and similar) — open the client Mini App from the
  salon's Telegram bot on a phone to see prices and send a booking request, then move or
  cancel their own bookings.
- **Masters** — one per salon; run their schedule, requests, clients, prices and analytics
  from the cabinet Mini App, often from a desktop browser as well as Telegram.
- **Mini-app owners** — the people who run this deployment and connect masters to it. They
  open the owner console from their own Telegram bot on a phone: a quick check (how many
  masters are connected, who is active this month, whose bookings are growing or
  slipping) and the occasional task — connecting a new master and her bots, disabling or
  deleting one. Masters and clients never see the console.

## Product Purpose

A booking request flow for independent beauty masters that lives inside Telegram: the
client asks, the master confirms in her cabinet, nothing is double-booked. The owner
console gives the operators an overview of every connected master's activity by month
and lets them connect a new master without a terminal. Success for the console: an
owner understands the state of the whole platform within one screen, one tap shows a
single master's last twelve months, and a new master is live after pasting two bot
tokens and forwarding one link.

## Positioning

Telegram-native end to end — sign-in is the signed Telegram identity, no forms or
passwords — and multi-tenant: one deployment serves many masters, each fully isolated.

## Operating Context

- Three Telegram Mini Apps in one codebase: client (`index.html`), cabinet (`admin.html`),
  owner console (`owner.html`), each opened from its own bot's menu button.
- Mobile first (375–430px wide), inside Telegram's webview on iOS and Android, light and
  dark themes following Telegram's colour scheme.
- Time is Tbilisi time (Asia/Tbilisi) for every salon.

## Capabilities and Constraints

- UI copy is Russian in all three apps.
- The owner console shows per salon: master name and @username, master accounts with
  last sign-in, client count, and bookings per month for the last 12 months (counted by
  appointment day), split into requests, confirmed, completed visits, cancellations by
  client and by master, and source (client app vs entered by master). "Bookings" in
  headline numbers = all bookings except cancelled ones.
- Its only writes are salon management: connect a master (slug + name), set her client
  and cabinet bot tokens (checked with Telegram, stored server-side, never shown again),
  send her a one-use link that grants the master role, disable/enable a salon, and
  permanently delete a disabled one after retyping its slug.
- Owners asked for the console to look like a distinct operator tool, not like the
  master's cabinet, so the two are never confused.
- Revenue is **not** calculated in the owner console (undecided for later).
- No client personal data (names, contacts, comments) ever reaches the owner console.
- Owners are Telegram ids in a server-only database table (`public.owners`), added by hand
  in the SQL editor — not a role masters or clients could ever be given.

## Evidence on Hand

- Real data only from the live database; no sample customers, testimonials or metrics are
  to be invented for any surface.

## Product Principles

1. Telegram is the identity — never ask for a password, e-mail or form to get in.
2. Each master's data is hers; the only cross-salon view is the owner console, and it shows
   counts, not people.
3. A booking is a request until the master confirms it — never present it as more.
4. Fresh over cached: stale numbers are labelled, never silently shown as current.

## Accessibility & Inclusion

- Zoom stays enabled; form fields ≥ 16px; text contrast ≥ 4.5:1 in both themes.
