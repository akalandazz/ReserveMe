// Мелочи о салоне для экранов консоли (без React): адреса мини-аппов
// и «всё ли подключено».

/** Адреса мини-аппов салона — рядом с owner.html (их же сервер ставит в кнопки ботов, см. api.js). */
export function appUrls(slug) {
  const at = (path) => new URL(`${path}?salon=${encodeURIComponent(slug)}`, window.location.href).toString();
  return { client: at("./"), cabinet: at("./admin.html") };
}

/**
 * Всё ли подключено: бот клиента, вебхук, настройка в Telegram не сломана,
 * мастер вошла; салон не отключён.
 */
export function setupDone(s) {
  return !s.disabledAt && s.bots.client && s.bots.webhook && s.bots.setupOk !== false && s.masters.length > 0;
}
