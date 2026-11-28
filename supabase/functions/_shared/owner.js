// Консоль владельцев мини-аппа (owner.html → /api/owner): что показать
// владельцу. Без сети и без зависимостей — его исполняют Deno
// (api/owner.ts) и Node (e2e/unit/owner.spec.js, подделка UI-тестов).
// Кто владелец — решает таблица public.owners (schema.sql), не этот модуль.
//
// Отчёт строится из строк owner_overview() (schema.sql): там месяцы только
// с записями, здесь — ровно OWNER_MONTHS подряд, пустые нулями.

/** Сколько месяцев показывает консоль, включая текущий. */
export const OWNER_MONTHS = 12;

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
 *   months — сколько месяцев (по умолчанию OWNER_MONTHS).
 * «Записи» месяца (bookings) — все, кроме отменённых: заявки, которые ещё
 * ждут мастера, в счёт идут, отмены — нет. Порядок салонов — как пришёл
 * (по id); как сортировать, решает экран.
 */
export function ownerReport({ rows, now, months = OWNER_MONTHS }) {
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
    };
  });

  const byMonth = keys.map((k, i) => ({
    month: k,
    bookings: salons.reduce((s, x) => s + x.months[i].bookings, 0),
  }));
  const thisMonth = byMonth[byMonth.length - 1].bookings;
  const lastMonth = byMonth.length > 1 ? byMonth[byMonth.length - 2].bookings : 0;

  return {
    now,
    months: keys,
    totals: {
      salons: salons.length,
      masters: salons.reduce((s, x) => s + x.masters.length, 0),
      // Салоны, у которых в этом месяце есть хоть одна запись.
      active: salons.filter((x) => x.thisMonth > 0).length,
      thisMonth,
      lastMonth,
      delta: byMonth.length > 1 ? delta(thisMonth, lastMonth) : null,
      byMonth,
    },
    salons,
  };
}
