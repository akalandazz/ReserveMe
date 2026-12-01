// Мелочи о салоне для экранов консоли (без React): адреса мини-аппов
// и «всё ли подключено».

/** Адреса мини-аппов салона — рядом с owner.html (их же сервер ставит в кнопки ботов, см. api.js). */
export function appUrls(slug) {
  const at = (path) => new URL(`${path}?salon=${encodeURIComponent(slug)}`, window.location.href).toString();
  return { client: at("./"), cabinet: at("./admin.html") };
}

/**
 * Логин бота, которым открывается мини-апп: "client" — бот клиента,
 * "cabinet" — бот кабинета, а без отдельного — тот же бот клиента.
 * null, пока логин неизвестен (ботов нет или они ещё в SALON_BOTS).
 */
export function botFor(bots, which) {
  const client = bots?.client ? bots.clientUsername || null : null;
  if (which === "client") return client;
  return bots?.cabinet ? bots.cabinetUsername || null : client;
}

/**
 * Всё ли подключено: бот клиента, вебхук, настройка в Telegram не сломана,
 * мастер вошла; салон не отключён.
 */
export function setupDone(s) {
  return !s.disabledAt && s.bots.client && s.bots.webhook && s.bots.setupOk !== false && s.masters.length > 0;
}
