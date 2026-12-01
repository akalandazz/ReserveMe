// Обёртка над window.Telegram.WebApp для консоли владельцев.
//
// Своя, а не src/telegram.js: тот читает контент салона (content.js →
// supabase-js), а консоли не нужно ни то, ни другое. В обычном браузере
// window.Telegram === undefined — поэтому всё через ?.

export const tg = () => window.Telegram?.WebApp;

/** Подписанная Telegram строка initData — как есть, для /api/owner; "" вне мини-аппа. */
export const initData = () => {
  const v = window.Telegram?.WebApp?.initData;
  return typeof v === "string" ? v : "";
};

/** Версия клиента не ниже v. */
export function atLeast(v) {
  return window.Telegram?.WebApp?.isVersionAtLeast?.(v) === true;
}

/** Нативная кнопка «назад» есть — свою в шапке не рисуем. */
export const HAS_TG_BACK = Boolean(window.Telegram?.WebApp?.BackButton) && atLeast("6.1");

export function initTelegram() {
  const w = tg();
  if (!w) return;
  w.ready?.();
  w.expand?.();
}

/** Шапка и фон Telegram — цвета страницы (токен --bg уже применён). */
export function syncChrome() {
  const w = tg();
  if (!w) return;
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if (!/^#[0-9a-f]{6}$/i.test(bg)) return;
  if (atLeast("6.1")) w.setBackgroundColor?.(bg);
  if (atLeast("6.9")) w.setHeaderColor?.(bg);
}

/** Чат с мастером: в Telegram — внутри клиента, в браузере — вкладкой. */
export function openChat(username) {
  const url = `https://t.me/${encodeURIComponent(username)}`;
  const w = tg();
  if (w?.openTelegramLink && atLeast("6.1")) w.openTelegramLink(url);
  else window.open(url, "_blank", "noopener");
}

/** «Переслать» ссылку в Telegram (выбор чата); вне Telegram — вкладкой. */
export function shareLink(url, text) {
  const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const w = tg();
  if (w?.openTelegramLink && atLeast("6.1")) w.openTelegramLink(share);
  else window.open(share, "_blank", "noopener");
}

/** Отклик «получилось» (скопировано); вне Telegram — ничего. */
export function hapticSuccess() {
  const h = window.Telegram?.WebApp?.HapticFeedback;
  if (h && atLeast("6.1")) h.notificationOccurred?.("success");
}

export function haptic() {
  const h = window.Telegram?.WebApp?.HapticFeedback;
  if (h && atLeast("6.1")) h.selectionChanged?.();
}
