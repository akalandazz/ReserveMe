// Единственный запрос консоли: POST /api/owner { initData }
// (supabase/functions/api/owner.ts). Без supabase-js и без сессии —
// маршрут сам проверяет подпись initData и что вошедший есть в public.owners.
// → { ok: true, data } | { ok: false, code, status }.

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const TIMEOUT_MS = 10_000;

export async function fetchOverview(initData) {
  if (!URL || !KEY) return { ok: false, code: "not_configured", status: 0 };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${URL.replace(/\/$/, "")}/functions/v1/api/owner`, {
      method: "POST",
      // Шлюз Supabase ждёт apikey; сам маршрут JWT не читает.
      headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ initData }),
      cache: "no-store",
      signal: ctrl.signal,
    });
    const body = await res.json().catch(() => null);
    if (res.ok && body && Array.isArray(body.salons)) return { ok: true, data: body };
    return { ok: false, code: body?.error ?? "server_error", status: res.status };
  } catch {
    return { ok: false, code: "network", status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

/** Код ошибки → { title, text, retry } для экрана. */
export function errorCopy(code) {
  switch (code) {
    case "no_telegram":
      return { title: "Откройте из Telegram", text: "Консоль работает только как мини-апп бота владельца.", retry: false };
    case "forbidden":
      return { title: "Нет доступа", text: "Консоль открыта только владельцам мини-аппа.", retry: false };
    case "expired":
      return { title: "Вход устарел", text: "Закройте консоль и откройте её заново из бота.", retry: false };
    case "invalid_init_data":
      return { title: "Вход не подтверждён", text: "Откройте консоль из бота владельца, а не по ссылке.", retry: false };
    case "not_configured":
      return { title: "Консоль не настроена", text: "На сервере не задан бот консоли (OWNER_BOT_TOKEN).", retry: false };
    case "network":
      return { title: "Сервер не ответил", text: "Проверьте связь и попробуйте ещё раз.", retry: true };
    default:
      return { title: "Не удалось загрузить", text: "Сервер вернул ошибку. Попробуйте ещё раз.", retry: true };
  }
}
