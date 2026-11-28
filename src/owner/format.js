// Подписи консоли: месяцы по-русски, склонения, числа и изменения.
// Ключ месяца — 'ГГГГ-ММ' (ответ /api/owner).

const NOM = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const PREP = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
const DAT = ["январю", "февралю", "марту", "апрелю", "маю", "июню", "июлю", "августу", "сентябрю", "октябрю", "ноябрю", "декабрю"];
const SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

const idx = (key) => Number(key.slice(5, 7)) - 1;
const year = (key) => key.slice(0, 4);

export const monthName = (key) => NOM[idx(key)];
/** «в ноябре» без предлога: «ноябре». */
export const monthIn = (key) => PREP[idx(key)];
/** «к ноябрю» без предлога. */
export const monthTo = (key) => DAT[idx(key)];
export const monthShort = (key) => SHORT[idx(key)];
/** Неразрывный пробел: месяц и год (и день с месяцем) не разъезжаются по строкам. */
export const NBSP = " ";

export const monthYear = (key) => `${NOM[idx(key)]}${NBSP}${year(key)}`;
/** «авг 2026», одной строкой. */
export const monthShortYear = (key) => `${SHORT[idx(key)]}${NBSP}${year(key)}`;

/** «дек 2025 — ноя 2026». */
export function spanLabel(keys) {
  if (!keys?.length) return "";
  const a = keys[0];
  const b = keys[keys.length - 1];
  return `${SHORT[idx(a)]} ${year(a)} — ${SHORT[idx(b)]} ${year(b)}`;
}

/** plural(5, ["запись", "записи", "записей"]) → «записей». */
export function plural(n, [one, few, many]) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

export const BOOKINGS = ["запись", "записи", "записей"];
export const CLIENTS = ["клиент", "клиента", "клиентов"];

const NF = new Intl.NumberFormat("ru-RU");
export const num = (n) => NF.format(n);

const NNBSP = " ";

/** Изменение к прошлому месяцу: «+18 %», «−9 %», «без изменений»; null — не с чем сравнить. */
export function deltaLabel(d) {
  if (d === null || d === undefined) return null;
  if (d === 0) return "без изменений";
  return `${d > 0 ? "+" : "−"}${Math.abs(d)}${NNBSP}%`;
}

export const deltaTone = (d) => (d > 0 ? "up" : d < 0 ? "down" : "flat");

const TZ = "Asia/Tbilisi";

/** «27 ноября» (или «27 ноября 2025», если не этот год) по Тбилиси. */
export function dayLabel(iso, nowDay) {
  if (!iso) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value])
  );
  const label = `${Number(parts.day)}${NBSP}${GEN[Number(parts.month) - 1]}`;
  return nowDay && nowDay.slice(0, 4) === parts.year ? label : `${label}${NBSP}${parts.year}`;
}

/** «в марте 2026» — месяц подключения салона. */
export function sinceLabel(iso) {
  if (!iso) return "";
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).format(new Date(iso));
  const [y, m] = d.split("-");
  return `в${NBSP}${PREP[Number(m) - 1]}${NBSP}${y}`;
}

/** «14:05» — время устройства. */
export const timeLabel = (date) =>
  new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(date);
