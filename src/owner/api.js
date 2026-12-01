// Запросы консоли: POST /api/owner { initData, action?, … }
// (supabase/functions/api/owner.ts). Без supabase-js и без сессии —
// маршрут сам проверяет подпись initData и что вошедший есть в public.owners.
// → { ok: true, data } | { ok: false, code, status }. data — сводка
// (после действия — уже с изменением, плюс data.result).

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const TIMEOUT_MS = 10_000;
// Удаление салона — одна большая транзакция: ждём дольше.
const ACTION_TIMEOUT_MS = 30_000;

async function post(body, timeoutMs) {
  if (!URL || !KEY) return { ok: false, code: "not_configured", status: 0 };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${URL.replace(/\/$/, "")}/functions/v1/api/owner`, {
      method: "POST",
      // Шлюз Supabase ждёт apikey; сам маршрут JWT не читает.
      headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && Array.isArray(data.salons)) return { ok: true, data };
    return { ok: false, code: data?.error ?? "server_error", status: res.status, field: data?.field };
  } catch {
    return { ok: false, code: "network", status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

/** Сводка по всем салонам. */
export function fetchOverview(initData) {
  return post({ initData }, TIMEOUT_MS);
}

/**
 * Действие над салоном: "create" { slug, masterName, masterTelegramId },
 * "set_master" { salonId, masterTelegramId }, "disable" | "enable"
 * { salonId }, "purge" { salonId, slug }, "set_bots" { salonId, client,
 * cabinet }, "sync_bots" | "master_link" { salonId }, "import_env_bots".
 * Токены уходят только в теле этого запроса — в ответе их нет.
 */
export function ownerAction(initData, action, payload) {
  const extra = action === "set_bots" || action === "sync_bots" ? appBase() : {};
  return post({ ...payload, ...extra, initData, action }, ACTION_TIMEOUT_MS);
}

/**
 * Каталог, где лежит консоль, — там же index.html и admin.html. Сервер не
 * знает, где развёрнут фронтенд: запоминает этот адрес для кнопок ботов
 * («Записаться», «Открыть запись»). Только https — иначе Telegram не примет.
 */
function appBase() {
  const href = typeof window !== "undefined" ? window.location?.href : "";
  if (!href) return {};
  // globalThis: URL в этом модуле — адрес Supabase.
  const dir = new globalThis.URL("./", href);
  return dir.protocol === "https:" ? { appUrl: `${dir.origin}${dir.pathname}` } : {};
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

/** Отказ действия → одна строка под формой. */
export function actionErrorText(code, field) {
  switch (code) {
    case "slug_taken":
      return "Такой адрес уже занят другим мастером.";
    case "slug_mismatch":
      return "Адрес не совпал — проверьте написание.";
    case "not_disabled":
      return "Сначала отключите мастера.";
    case "not_found":
      return "Этого мастера уже нет — обновите список.";
    case "protected":
      return "Основного мастера удалить нельзя.";
    case "bot_taken":
      return "Этот бот уже подключён к другому мастеру — у каждого мастера свои боты.";
    case "owner_bot":
      return "Это бот консоли владельцев — мастеру нужен свой бот.";
    case "no_bots":
      return "Сначала подключите бота клиента.";
    case "no_bot_username":
      return "Telegram не принял токен бота клиента — замените токены ботов.";
    case "telegram_unreachable":
      return "Telegram не ответил — попробуйте ещё раз.";
    case "bad_token":
      return field === "cabinet"
        ? "Telegram не принял токен бота кабинета — проверьте, что он скопирован целиком."
        : "Telegram не принял токен бота клиента — проверьте, что он скопирован целиком.";
    case "bad_request":
      if (field === "slug") return "Адрес: латиница, цифры и «-», от 2 до 32 символов.";
      if (field === "masterName") return "Имя: от 1 до 40 символов.";
      if (field === "masterTelegramId") return "Telegram id — только цифры.";
      if (field === "client") return "Токен бота клиента — вида 123456789:AAE… от @BotFather.";
      if (field === "cabinet") return "Токен бота кабинета — вида 123456789:AAE… от @BotFather.";
      if (field === "appUrl") return "Адрес консоли не подходит для мини-аппа — откройте её из бота владельца.";
      return "Проверьте поля.";
    case "expired":
      return "Вход устарел — закройте консоль и откройте её заново.";
    case "forbidden":
      return "Нет доступа.";
    case "network":
      return "Сервер не ответил — попробуйте ещё раз.";
    default:
      return "Не получилось — попробуйте ещё раз.";
  }
}
