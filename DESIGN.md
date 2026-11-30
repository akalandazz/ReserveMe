---
name: Owner Console
description: The operator console (owner.html) — overview plus salon management, built as a native Telegram grouped-list screen.
colors:
  grouped-ground: "#efeff4"
  section-surface: "#ffffff"
  pressed-fill: "#e5e5ea"
  primary-ink: "#000000"
  secondary-ink: "#6d6d72"
  quiet-glyph: "#8e8e93"
  hairline: "rgba(60, 60, 67, 0.18)"
  telegram-link: "#1f6fbf"
  telegram-button: "#2481cc"
  on-button: "#ffffff"
  growth-green: "#006c10"
  slip-red: "#c4281c"
  series-visits: "#257de0"
  series-upcoming: "#00b894"
  series-pending: "#f47230"
  grouped-ground-dark: "#000000"
  section-surface-dark: "#1c1c1e"
  pressed-fill-dark: "#2c2c2e"
  primary-ink-dark: "#ffffff"
  secondary-ink-dark: "#98989f"
  quiet-glyph-dark: "#8d8d93"
  hairline-dark: "rgba(84, 84, 88, 0.65)"
  telegram-link-dark: "#3e88f7"
  telegram-button-dark: "#3e88f7"
  growth-green-dark: "#53c556"
  slip-red-dark: "#ff6961"
  series-visits-dark: "#338ced"
  series-upcoming-dark: "#00a888"
  series-pending-dark: "#e76624"
typography:
  large-title:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  stat-figure:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.02em"
    fontFeature: "\"tnum\""
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.35
  subtitle:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.35
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.35
  section-header:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "0.02em"
  micro:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.35
    fontFeature: "\"tnum\""
rounded:
  bar-cap: "4px"
  swatch: "3px"
  chart-column: "6px"
  group: "12px"
  avatar: "50%"
spacing:
  hairline: "0.5px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  gutter: "16px"
  section: "24px"
  separator-inset: "66px"
components:
  inset-group:
    backgroundColor: "{colors.section-surface}"
    rounded: "{rounded.group}"
  list-row:
    backgroundColor: "{colors.section-surface}"
    textColor: "{colors.primary-ink}"
    typography: "{typography.title}"
    padding: "9px 14px"
    height: "62px"
  list-row-pressed:
    backgroundColor: "{colors.pressed-fill}"
  list-row-static:
    padding: "9px 14px 9px 16px"
    height: "56px"
  section-header:
    textColor: "{colors.secondary-ink}"
    typography: "{typography.section-header}"
    padding: "24px 16px 7px"
  stat-card:
    backgroundColor: "{colors.section-surface}"
    textColor: "{colors.primary-ink}"
    typography: "{typography.stat-figure}"
    rounded: "{rounded.group}"
    padding: "12px 14px 13px"
    height: "104px"
  avatar:
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.avatar}"
    size: "40px"
  avatar-large:
    rounded: "{rounded.avatar}"
    size: "64px"
  button-primary:
    backgroundColor: "{colors.telegram-button}"
    textColor: "{colors.on-button}"
    rounded: "{rounded.group}"
    height: "50px"
    width: "100%"
  button-text:
    textColor: "{colors.telegram-link}"
    typography: "{typography.body}"
    padding: "0 4px"
    height: "44px"
  notice:
    backgroundColor: "{colors.section-surface}"
    rounded: "{rounded.group}"
    padding: "8px 8px 8px 14px"
---

# Design System: Owner Console

**Scope.** This file governs **only the owner console**: `owner.html` → `src/owner/` (`OwnerApp.jsx`, `charts.jsx`, `manage.jsx`, tokens at the top of `src/owner/owner.css`). The repository holds three Mini Apps with three separate visual systems. The client app (`src/index.css`) and the master's cabinet (`src/admin/admin.css`) share an older system of their own (warm neutral surfaces, one magenta accent, Playfair Display with Onest) that is **not documented here**, and nothing below applies to them. Never import the owner tokens into those apps or the reverse: owners asked for the console to look nothing like the cabinet, so the two are never confused.

## Overview

**Creative North Star: "The Native Settings Screen"**

The console is a Telegram screen, not a dashboard product. An owner opens it on a phone — mostly to check the month, sometimes to connect or switch off a master — and should know where everything is before noticing any styling: a large title, two summary cards, then grouped inset lists exactly where Telegram's own settings put them. Management lives in the same grammar: action rows, inset forms and inline confirms inside groups, never modals. The user chose the category standard on purpose. The bar is Telegram's own UI, met at full craft rather than approximated.

Colour comes from Telegram itself. Every ground, surface, ink, link and button colour reads a `--tg-theme-*` theme param first, and falls back to Telegram iOS light and dark values in a plain browser. The console adds its own colours in only two places, where the platform's are not good enough: a secondary ink (Telegram's hint colour falls below 4.5:1) and a validated three-series chart palette. Density is calm and list-shaped. The only motion is a short push when a master's card opens, plus a spinner on refresh.

**Key Characteristics:**
- Platform-borrowed palette through `--tg-theme-*`, with Telegram iOS fallbacks in both themes.
- System UI font stack, tabular numerals for every count.
- 12px-radius inset groups on a grey grouped ground, with 0.5px hairlines inset past the avatar.
- Uppercase secondary-ink section headers above each group.
- Round initial avatars tinted per salon from an 8-hue categorical set.
- Hand-built HTML charts: stacked bars from one baseline, 4px caps, 2px gaps.

## Colors

The palette is Telegram's, read live from theme params. The console owns only its secondary ink, status tones and chart series.

### Primary
- **Telegram Link** (`--accent`, from `--tg-theme-link-color`): text buttons («Обновить», «Повторить», «Мастера» back), @username links, the back chevron and the focus ring. The light fallback is deliberately deeper than the button blue so link text passes 4.5:1 on white.
- **Telegram Button** (`--accent-fill`, from `--tg-theme-button-color`): the single filled button on the error screen, and the current-month bar in each row's sparkline.
- **On Button** (`--on-accent`, from `--tg-theme-button-text-color`): text on the button fill.

### Secondary (chart series)
- **Visits Blue** (`--s-visits`): confirmed bookings whose day has passed.
- **Upcoming Teal** (`--s-upcoming`): confirmed bookings still ahead.
- **Pending Orange** (`--s-pending`): requests waiting for the master.

The three series were checked with a palette validator in both themes. Dark mode uses its own tuned values, not the light hexes.

### Tertiary (avatar hues)
- **Categorical set** (`--cat-1` … `--cat-8`): avatar tints only, mixed at 22% into the section surface (`color-mix(in srgb, var(--hue) 22%, var(--surface))`). Each salon's hue comes from its id, not its place in the list, so re-sorting never recolours anyone.

### Neutral
- **Grouped Ground** (`--bg`, from `--tg-theme-secondary-bg-color`): the page behind every group. `syncChrome()` paints Telegram's header and background with it, so the Mini App has no visible seam.
- **Section Surface** (`--surface`, from `--tg-theme-section-bg-color`, then `--tg-theme-bg-color`): groups, stat cards, notices.
- **Pressed Fill** (`--surface-2`): row press state, the selected chart column, skeleton bars, text selection.
- **Primary Ink** (`--text`, from `--tg-theme-text-color`): titles, counts, row titles.
- **Secondary Ink** (`--ink-2`): subtitles, labels, section headers, axis and column labels, footnotes. The console's own value, because Telegram's hint colour fails contrast.
- **Quiet Glyph** (`--ink-3`): non-text marks only, meaning row chevrons, past sparkline bars and the chart baseline.
- **Hairline** (`--line`): 0.5px separators, chart gridlines, the notice border.
- **Growth Green / Slip Red** (`--good`, `--bad`): the month-over-month delta, up or down. Slip Red also carries destructive actions («Отключить», «Удалить»), form errors, the «Отключён» badge and an unmet setup step; Growth Green a met one (`.mark.ok`/`.mark.todo`).

### Named Rules
**The Borrowed Palette Rule.** Every ground, surface, ink and accent reads `var(--tg-theme-…, <iOS fallback>)`. A new colour role takes a theme param first and invents a value only when the param fails a measured test (contrast, series separation).

**The Two Blocks Rule.** Literal colours live only in the light and dark token blocks at the top of `owner.css` (the dark block is written twice: `html[data-theme="dark"]` and the `prefers-color-scheme` first-frame copy). Below them, no literal colour appears, and all three blocks list the same tokens.

**The Glyph-Not-Text Rule.** Quiet Glyph (`#8e8e93`, about 3.3:1 on white) never carries text. Any text that has to read as secondary uses Secondary Ink.

## Typography

**Display Font:** system UI stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`)
**Body Font:** the same stack
**Label/Mono Font:** the same stack, with `font-variant-numeric: tabular-nums` for numbers

**Character:** one native face at every level, so the console reads as part of the Telegram client on each platform. Hierarchy comes from size and weight, never from a second family.

### Hierarchy
- **Large Title** (700, 30px, 1.1, -0.02em): «Мастера» on the list. A master's name on the card uses 26px, and the error title uses 22px.
- **Stat Figure** (700, 34px, 1.05, -0.02em, tabular): the headline count in each summary card. 26px in the three-up row on a master's card.
- **Headline** (600, 22px): counts in the four-cell cancellations and source grid.
- **Title** (600, 16px): row titles. The row's right-hand count is 600 at 17px.
- **Body** (400, 16px, 1.35): base text, text buttons. The filled button is 600 at 17px.
- **Subtitle** (400, 14px): row subtitles, the line under the large title, notices.
- **Label** (400, 13px): stat labels and meta, the legend, footnotes, row deltas (500).
- **Section Header** (400, 13px, 0.02em, uppercase, Secondary Ink): the label over every group.
- **Micro** (400, 11px, tabular): chart axis values, month labels under columns, table column headers.

### Named Rules
**The Tabular Count Rule.** Every number that sits in a column or changes on refresh (row counts, table cells, legend values, pair values, axis labels) uses tabular numerals.

**The One Face Rule.** No webfont is loaded for the console. The system stack is the world's native material, not a fallback.

## Layout

A single column of at most 560px, centred, with a 16px side gutter. Top and bottom padding add `env(safe-area-inset-*)` to 12px and 28px, which is why `viewport-fit=cover` is required in `owner.html`. The order matches Telegram settings: large title bar (title and subtitle on the left, a text button on the right), a summary row, then section header and group pairs separated by 24px. A 13px secondary-ink footnote closes the page, set 16px in from the edge.

- **Summary row:** a 2-up grid with 10px gaps on the list, and a 3-up grid with 8px gaps on a master's card. Every cell uses `minmax(0, 1fr)` so long Russian labels wrap instead of pushing.
- **Rows:** at least 62px tall (56px for static rows without an avatar), with a 12px gap between avatar, text, sparkline, count and chevron. Titles and subtitles truncate with an ellipsis. Delta labels wrap only as whole phrases (`.nw`).
- **Month table:** six right-aligned tabular columns that fit 343px. The month column sits flush left at 16px, a year is its own row on the grouped ground, and the current month is set in 600.
- **Navigation:** two screens held in state, no router. Telegram's BackButton returns to the list, and a text back button appears only where the SDK has none. The list keeps its scroll position, and the card opens at the top.

## Elevation & Depth

Flat. There are no shadows anywhere. Depth comes from tone alone: section surfaces sit on the grey (light) or black (dark) grouped ground, the way iOS grouped tables do. A press darkens a row to Pressed Fill, and the selected chart column takes the same fill.

### Named Rules
**The Tonal Grouping Rule.** A group's edge is its surface colour against the ground. Never a shadow, and never a border, except on the stale-data notice, which carries one 1px hairline so it reads as a status rather than another group.

## Shapes

Rounding is limited to a few fixed radii. Groups, stat cards, the notice and the filled button use 12px, the single container radius. Avatars are full circles (40px in rows, 64px on the card). Chart shapes are smaller and functional: 4px caps on the top segment of each stacked bar, 1.5px caps on sparkline bars, 3px legend swatches, 6px selected-column wells and focus rings, and 5px skeleton bars. Separators are 0.5px hairlines. In a group with avatars they start 66px in (14px padding + 40px avatar + 12px gap). In a group of static rows they start 16px in.

## Components

### Buttons
- **Shape:** the filled button uses the container radius (12px).
- **Primary:** full-width, at least 50px tall, Telegram Button fill with On Button text, 600 at 17px. Used for «Повторить» on the error screen and to submit a form («Создать», «Подключить ботов»). At 0.6 opacity while busy.
- **Small button** (`.btn-small`): 44px tall, 10px radius, Pressed Fill with Telegram Link text, 600 at 16px; `.danger` turns the text Slip Red. Used inside inline confirms and next to inline fields («Переслать», «Скопировать», «Сохранить»).
- **Text button:** Telegram Link text at 16px with an optional 16px stroke icon, 44px minimum tap height, no fill. Used for «Обновить» (its icon spins while loading), «Повторить» in the notice, and the browser-only back button; `.inline` (15px, 36px) for secondary actions inside a row. At 0.55 opacity when disabled.
- **Focus:** a 2px Telegram Link outline at 2px offset. Inside a group or chart it moves to -2px offset so it isn't clipped.

### Cards / Containers
- **Inset group:** Section Surface, 12px radius, `overflow: hidden`, no shadow. `.pad` (14px 14px 10px) is for groups holding a chart rather than rows.
- **Stat card:** Section Surface, 12px radius, 12px 14px 13px padding, at least 104px tall (96px three-up). Stacks a 13px label, a 34px figure and a 13px meta line holding the coloured delta («+22 (+23 %) к октябрю»).
- **Pairs grid:** a `<dl>` group of 2×2 cells with the figure above its label (`column-reverse`), split by 0.5px hairlines.

### Navigation
- **List row:** a full-width button with avatar, title/subtitle, 6-month sparkline, right-aligned count over delta, and a Quiet Glyph chevron. A press fills it with Pressed Fill and fires a selection haptic. There is no hover state, because this is a touch surface.
- **Section header:** the uppercase 13px Secondary Ink label over each group, set 16px in to line up with row text. This is Telegram's own grouped-list header. It names the group below it and is never used as decoration over a heading.

### Management
- **Action row** (`.row.action`): a 50px row without an avatar, Telegram Link text at 16px, 16px inset; `.danger` for destructive actions. «Подключить мастера» on the list, «Отключить»/«Включить»/«Удалить» in «Управление» on a master's card.
- **Form** (`.group.form`): fields stacked in one inset group, split by hairlines. Each `.field-row` holds a 13px Secondary Ink label, the field, and an optional 13px hint. Fields are 16px text, at least 44px tall, 10px radius, Grouped Ground fill with a 1px hairline border. Errors (`.form-error`) are 14px Slip Red under the group.
- **Inline form** (`.inline-form`): a field and a small button on one wrapping line inside a row (the Telegram-id fallback).
- **Inline confirm** (`.confirm`): replaces the action row in place with a 15px sentence and a row of small buttons; deleting also asks to retype the slug in a field. One confirm at a time.
- **Setup checklist** (`.row.check`): a 22px round mark (✓ Growth Green, ! Slip Red, … Secondary Ink) beside a wrapping title and subtitle — bots, Telegram setup, master link.
- **Copyable values** (`.code`, `.link-url`, `.url dd`): 14px, wrap anywhere, `user-select: all` so one tap selects the whole link.
- **Disabled salon**: its list row is dimmed to 0.5 (title, avatar, count, sparkline) and sorted last; its card shows a Slip Red «Отключён» badge on Pressed Fill.

### Signature: Month Chart
Twelve tappable columns of stacked bars (visits, upcoming, pending, from the bottom) on one baseline. Bars are at most 14px wide, with 2px gaps between segments and a 4px cap on the top segment. The left axis shows rounded values (0, half, top) in 11px Secondary Ink over hairline gridlines, and the baseline is Quiet Glyph. A tapped column takes a 6px Pressed Fill well and a bold label. Above the chart, the readout (month on the left, total on the right) and legend (swatch, label, tabular value, plus cancellations) describe the selected month. The month table below is the chart's text version.

### Signature: Row Sparkline
34 × 22px, six bars on a hairline base. Past months are Quiet Glyph and the current month is Telegram Button. A zero month has no bar, so only the base shows. It is `aria-hidden` because the count sits next to it.

### States
- **Loading:** the real title and subtitle «Загружаем…», with skeleton stat cards and rows built from Pressed Fill circles and bars.
- **Stale:** a notice (surface, 1px hairline, 12px radius) that says when the data is from, with a «Повторить» text button. The last good data stays on screen under it.
- **Error / outside Telegram:** a centred group with a 22px title, a subtitle and, when retrying makes sense, the primary button.

## Do's and Don'ts

### Do:
- **Do** read every colour role through `var(--tg-theme-…, <Telegram iOS fallback>)`, and list each token in all three theme blocks of `owner.css`.
- **Do** keep text secondary with Secondary Ink (`--ink-2`). Quiet Glyph is for chevrons, spark bars and baselines only.
- **Do** build new content as a section header plus an inset group of 12px radius on the grouped ground, with 0.5px hairlines inset to the row text.
- **Do** set every count, table cell and axis value in tabular numerals.
- **Do** colour chart data only with the validated series tokens (`--s-visits`, `--s-upcoming`, `--s-pending`), using their dark-mode values in dark mode.
- **Do** keep tap targets at least 44px and rows at least 56px, and respect `prefers-reduced-motion` (it turns off the push and the spinner).

### Don't:
- **Don't** carry the client or cabinet system into the console: no magenta accent, no warm neutrals, no Playfair Display or Onest. The console must never resemble the master's cabinet.
- **Don't** add shadows or card borders. Groups separate from the ground by tone alone.
- **Don't** load a webfont or a second family. The system UI stack is the console's typeface.
- **Don't** write a literal colour below the token blocks of `owner.css`.
- **Don't** use Growth Green or Slip Red outside their roles: the month-over-month delta, destructive actions, errors and setup status.
- **Don't** open a modal or a new screen for a management step. Forms and confirms sit inline in their group.
- **Don't** add a manual theme toggle. The console always follows Telegram's colour scheme, or the system's in a browser.
