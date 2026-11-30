---
version: 1
slug: "owner-html"
primary_target: "owner.html"
related_targets: ["src/owner"]
---

Scope: owner console (owner.html → src/owner/), mode Operate. Audience: mini-app owners, quick monthly check on a phone inside Telegram. Task: see the platform's month at a glance, then one master's last 12 months; occasionally connect, disable or delete a master. Russian copy. Must not resemble the master's cabinet. Quality bar: Telegram's own UI.

## Direction contract

THESIS: The console is a native Telegram screen, not a dashboard product: grouped inset lists and two summary cards, so an owner knows where everything is before noticing any styling. It refuses a bespoke brand world; it embraces the platform canon at full craft.

OWN-WORLD: Telegram's palette through its theme params (secondary grouped ground, section surfaces, hint text, link/button accent, destructive red), fallbacks matching Telegram iOS light and dark. System UI font stack, tabular numerals. Inset sections with 12px radius, hairline separators inset past the leading avatar, uppercase hint-coloured section headers, round initial avatars tinted per salon.

STORY: The owner sees how many bookings the platform had this month and the change vs last month, how many masters are connected and active, then scans masters sorted by this month. A tap opens a master: identity, this month vs last, a 12-month bar chart and a month table with the status split. Telegram's BackButton returns.

FIRST VIEWPORT: Large title «Мастера» with the month span under it; a two-card row: «Записей в <месяце>» with the count and the change, «Мастеров» with connected and active counts; section header «Все мастера»; grouped list rows: avatar, name, @username or slug, right-aligned count with change and a 6-month sparkline. Primary action: tapping a row.

FORM: the category standard (standing exit, chosen by the user; not on the ordered list) · seed:09d0f056f6336821

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
