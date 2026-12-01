// Консоль владельцев мини-аппа (owner.html → /api/owner): что показать
// владельцу. Без сети и без зависимостей — его исполняют Deno
// (api/owner.ts) и Node (e2e/unit/owner.spec.js, подделка UI-тестов).
// Кто владелец — решает таблица public.owners (schema.sql), не этот модуль.
//
// Отчёт строится из строк owner_overview() (schema.sql): там месяцы только
// с записями, здесь — ровно OWNER_MONTHS подряд, пустые нулями.

import { BOT_TOKEN } from "./bot-setup.js";
import { SLUG } from "./salon-bots.js";

/** Сколько месяцев показывает консоль, включая текущий. */
export const OWNER_MONTHS = 12;

/** Имя мастера: как settings.master_name и scripts/master-config.mjs. */
export const MASTER_NAME_MAX = 40;

const SALON_ID_MAX = 32767; // smallint

/** id салона из тела запроса или null. */
function salonId(v) {
  const n = typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v;
  return Number.isSafeInteger(n) && n > 0 && n <= SALON_ID_MAX ? n : null;
}

/** Telegram id: undefined/null/"" — нет (null), иначе положительное целое; NaN — ошибка. */
function telegramId(v) {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v.trim()) : v;
  return Number.isSafeInteger(n) && n > 0 ? n : NaN;
}

/** Длина адреса мини-аппа: как app_config.client_app_url (schema.sql). */
export const APP_URL_MAX = 300;

/**
 * Адрес мини-аппа от консоли → каталог https://хост/путь/ (там index.html
 * и admin.html), без логина, ?query и #hash. undefined/"" — "" (не прислан);
 * не https или кривой — null (ошибка).
 */
export function parseAppUrl(v) {
  if (v === undefined || v === null || v === "") return "";
  if (typeof v !== "string" || v.length > APP_URL_MAX) return null;
  let u;
  try {
    u = new URL(v.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname) return null;
  const dir = u.pathname.replace(/[^/]*$/, "");
  const out = `${u.origin}${dir}`;
  return out.length <= APP_URL_MAX && /^https:\/\/[^\s?#]+\/$/.test(out) ? out : null;
}

/**
 * Тело POST /api/owner → действие владельца.
 *   { ok: true, action: "overview" }                          — без action;
 *   { ok: true, action: "create", slug, masterName, masterTelegramId };
 *   { ok: true, action: "set_master", salonId, masterTelegramId };
 *   { ok: true, action: "disable" | "enable", salonId };
 *   { ok: true, action: "purge", salonId, slug };
 *   { ok: true, action: "set_bots", salonId, client, cabinet, appUrl } — токены
 *     ботов (cabinet "" — кабинет открывает бот клиента);
 *   { ok: true, action: "sync_bots", salonId, appUrl };
 *   { ok: true, action: "master_link", salonId };
 *   appUrl — каталог мини-аппа по адресу консоли (parseAppUrl), "" — нет;
 *   { ok: true, action: "import_env_bots" } — перенести SALON_BOTS в Vault;
 *   { ok: false, field } — что не так (ответ 400 bad_request).
 * Проверки — те же, что в owner_* (schema.sql); база проверит ещё раз.
 * В field — только имя поля, никогда не значение (там может быть токен).
 */
export function parseOwnerAction(body) {
  const action = body?.action ?? "overview";
  const bad = (field) => ({ ok: false, field });
  const id = () => salonId(body?.salonId);

  switch (action) {
    case "overview":
    case "import_env_bots":
      return { ok: true, action };
    case "set_bots": {
      if (!id()) return bad("salonId");
      const client = typeof body?.client === "string" ? body.client.trim() : "";
      if (!BOT_TOKEN.test(client)) return bad("client");
      const cabinet = typeof body?.cabinet === "string" ? body.cabinet.trim() : "";
      if (cabinet && !BOT_TOKEN.test(cabinet)) return bad("cabinet");
      const appUrl = parseAppUrl(body?.appUrl);
      if (appUrl === null) return bad("appUrl");
      return { ok: true, action, salonId: id(), client, cabinet: cabinet === client ? "" : cabinet, appUrl };
    }
    case "sync_bots": {
      if (!id()) return bad("salonId");
      const appUrl = parseAppUrl(body?.appUrl);
      if (appUrl === null) return bad("appUrl");
      return { ok: true, action, salonId: id(), appUrl };
    }
    case "master_link":
      return id() ? { ok: true, action, salonId: id() } : bad("salonId");
    case "create": {
      const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
      if (!SLUG.test(slug)) return bad("slug");
      const masterName = typeof body?.masterName === "string" ? body.masterName.trim() : "";
      if (masterName.length < 1 || masterName.length > MASTER_NAME_MAX) return bad("masterName");
      const tg = telegramId(body?.masterTelegramId);
      if (Number.isNaN(tg)) return bad("masterTelegramId");
      return { ok: true, action, slug, masterName, masterTelegramId: tg };
    }
    case "set_master": {
      if (!id()) return bad("salonId");
      const tg = telegramId(body?.masterTelegramId);
      if (Number.isNaN(tg)) return bad("masterTelegramId");
      return { ok: true, action, salonId: id(), masterTelegramId: tg };
    }
    case "disable":
    case "enable":
      return id() ? { ok: true, action, salonId: id() } : bad("salonId");
    case "purge": {
      if (!id()) return bad("salonId");
      const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
      if (!SLUG.test(slug)) return bad("slug");
      return { ok: true, action, salonId: id(), slug };
    }
    default:
      return bad("action");
  }
}

/**
 * Ошибка owner_* из базы (код Postgres) → ответ маршрута.
 * Коды — в комментарии owner_purge_salon (schema.sql).
 */
export function ownerActionError(code) {
  switch (code) {
    case "23505":
      return { status: 409, error: "slug_taken" };
    case "55000":
      return { status: 409, error: "not_disabled" };
    case "P0002":
      return { status: 404, error: "not_found" };
    case "22000":
      return { status: 400, error: "slug_mismatch" };
    case "22023":
      return { status: 400, error: "bad_request" };
    case "42501":
      return { status: 403, error: "protected" };
    default:
      return { status: 500, error: "server_error" };
  }
}

const pad = (n) => String(n).padStart(2, "0");

/** n ключей месяцев 'ГГГГ-ММ' по возрастанию, последний — месяц дня day ('ГГГГ-ММ-ДД'). */
export function monthKeys(day, n = OWNER_MONTHS) {
  const [y, m] = day.split("-").map(Number);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const t = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`);
  }
  return out;
}

const COUNTS = [
  ["total", "total"],
  ["pending", "pending"],
  ["confirmed", "confirmed"],
  ["visits", "visits"],
  ["cancelled_client", "cancelledClient"],
  ["cancelled_master", "cancelledMaster"],
  ["from_client", "fromClient"],
  ["from_master", "fromMaster"],
];

const int = (v) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : 0);
const str = (v) => (typeof v === "string" ? v : "");

/** Строка месяца из базы (или ничего) → счётчики; bookings — без отмен. */
function monthOf(month, raw) {
  const out = { month };
  for (const [from, to] of COUNTS) out[to] = int(raw?.[from]);
  out.cancelled = out.cancelledClient + out.cancelledMaster;
  out.bookings = Math.max(0, out.total - out.cancelled);
  return out;
}

/** Изменение к прошлому месяцу в процентах, целым; null — сравнивать не с чем. */
export function delta(cur, prev) {
  if (!prev) return null;
  // Симметрично: −37,5 % → −38, как +37,5 % → +38 (Math.round дал бы −37).
  const p = ((cur - prev) / prev) * 100;
  return Math.sign(p) * Math.round(Math.abs(p));
}

/**
 * Строки owner_overview() → ответ /api/owner.
 *   now — { day: 'ГГГГ-ММ-ДД', min } по Тбилиси (wallClock в analytics.js);
 *   months — сколько месяцев (по умолчанию OWNER_MONTHS);
 *   bots — (slug, id) → что о ботах салона известно, без токенов, или
 *     undefined — ботов нет: { client, cabinet, webhook } (да/нет) и, если
 *     боты в Vault, source: "vault", clientUsername, cabinetUsername,
 *     setupOk (null — настройка не проводилась), setupError; из старого
 *     секрета SALON_BOTS — source: "env" (или source нет);
 *   links — id → открытая ссылка для мастера { url, expiresAt } или undefined;
 *   botSlugs — все slug из SALON_BOTS: те, у кого нет салона, — orphanBots
 *     (остались после удаления салона; убрать из секрета руками); салоны,
 *     что ещё читают ботов оттуда, — envSalons (перенести в Vault).
 * «Записи» месяца (bookings) — все, кроме отменённых: заявки, которые ещё
 * ждут мастера, в счёт идут, отмены — нет. Порядок салонов — как пришёл
 * (по id); как сортировать, решает экран. Итоги (totals) — без
 * отключённых салонов; сколько их — totals.disabled.
 */
export function ownerReport({
  rows,
  now,
  months = OWNER_MONTHS,
  bots = () => undefined,
  links = () => undefined,
  botSlugs = [],
}) {
  const keys = monthKeys(now.day, months);
  const salons = (Array.isArray(rows) ? rows : []).map((r) => {
    const byMonth = new Map((Array.isArray(r.months) ? r.months : []).map((m) => [m?.month, m]));
    const list = keys.map((k) => monthOf(k, byMonth.get(k)));
    const cur = list[list.length - 1];
    const prev = list[list.length - 2];
    const masters = (Array.isArray(r.masters) ? r.masters : []).map((p) => ({
      username: str(p?.username),
      name: [str(p?.first_name), str(p?.last_name)].filter(Boolean).join(" "),
      lastLoginAt: str(p?.last_login_at) || null,
    }));
    const b = bots(str(r.slug), Number(r.salon_id));
    const link = links(Number(r.salon_id));
    return {
      id: Number(r.salon_id),
      slug: str(r.slug),
      name: str(r.master_name) || str(r.slug),
      username: str(r.master_username),
      createdAt: str(r.created_at) || null,
      lastBookingAt: str(r.last_booking_at) || null,
      clientCount: int(r.client_count),
      masters,
      months: list,
      thisMonth: cur.bookings,
      lastMonth: prev ? prev.bookings : 0,
      delta: prev ? delta(cur.bookings, prev.bookings) : null,
      yearTotal: list.reduce((s, m) => s + m.bookings, 0),
      disabledAt: str(r.disabled_at) || null,
      masterExpected: r.master_expected === true,
      masterJoined: r.master_joined === true,
      bots: {
        client: Boolean(b?.client),
        cabinet: Boolean(b?.cabinet),
        webhook: Boolean(b?.webhook),
        // Где лежат токены: "vault" (консоль), "env" (старый SALON_BOTS), null — нигде.
        source: b?.client ? (b.source === "vault" ? "vault" : "env") : null,
        clientUsername: str(b?.clientUsername),
        cabinetUsername: str(b?.cabinetUsername),
        setupOk: typeof b?.setupOk === "boolean" ? b.setupOk : null,
        setupError: str(b?.setupError),
      },
      masterLink: link?.url ? { url: str(link.url), expiresAt: str(link.expiresAt) || null } : null,
    };
  });

  // Итоги — по работающим салонам: отключённый в «Мастеров» не считается.
  const live = salons.filter((x) => !x.disabledAt);
  const known = new Set(salons.map((x) => x.slug));
  const orphanBots = [...new Set(Array.isArray(botSlugs) ? botSlugs : [])]
    .filter((s) => typeof s === "string" && !known.has(s))
    .sort();

  const byMonth = keys.map((k, i) => ({
    month: k,
    bookings: live.reduce((s, x) => s + x.months[i].bookings, 0),
  }));
  const thisMonth = byMonth[byMonth.length - 1].bookings;
  const lastMonth = byMonth.length > 1 ? byMonth[byMonth.length - 2].bookings : 0;

  return {
    now,
    months: keys,
    totals: {
      salons: live.length,
      disabled: salons.length - live.length,
      masters: live.reduce((s, x) => s + x.masters.length, 0),
      // Салоны, у которых в этом месяце есть хоть одна запись.
      active: live.filter((x) => x.thisMonth > 0).length,
      thisMonth,
      lastMonth,
      delta: byMonth.length > 1 ? delta(thisMonth, lastMonth) : null,
      byMonth,
    },
    salons,
    orphanBots,
    // Салоны, чьи боты ещё в SALON_BOTS: консоль предлагает «Перенести».
    envSalons: salons.filter((x) => x.bots.source === "env").map((x) => x.slug),
  };
}
