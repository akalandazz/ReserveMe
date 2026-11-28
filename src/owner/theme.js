// Тема консоли — всегда тема Telegram (в браузере — системная). Ручного
// переключателя нет: консоль должна выглядеть частью Telegram, а цвета
// приходят из его theme params (--tg-theme-*, см. owner.css).

import { syncChrome, tg } from "./tg.js";

let started = false;

function scheme() {
  const s = tg()?.colorScheme;
  if (s === "light" || s === "dark") return s;
  return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
}

function apply() {
  const next = scheme();
  if (document.documentElement.dataset.theme !== next) document.documentElement.dataset.theme = next;
  syncChrome();
}

/** Один раз при старте; флаг — из-за StrictMode (onEvent не дедуплицируется). */
export function initTheme() {
  apply();
  if (started) return;
  started = true;
  tg()?.onEvent?.("themeChanged", apply);
  window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change", apply);
}
