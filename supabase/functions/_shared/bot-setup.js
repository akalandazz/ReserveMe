// Настройка ботов салона в Telegram — одна для консоли владельцев
// (api/owner: «Подключить ботов», «Повторить настройку») и для
// scripts/add-master.mjs. Обычный ESM без зависимостей: Deno и Node; сеть —
// только через переданный fetch (юнит-тест e2e/unit/bot-setup.spec.js
// подставляет свой).
//
// В тексты ошибок и результаты не попадает ни токен, ни secret_token:
// только метод Bot API, HTTP-код и description от Telegram.

import { BOT_COMMANDS, BOT_DESCRIPTION, BOT_SHORT_DESCRIPTION } from "./client-bot.js";

/** Токен бота от @BotFather: «<id бота>:<секрет>». */
export const BOT_TOKEN = /^([0-9]{1,19}):[A-Za-z0-9_-]{1,100}$/;

/** id бота из токена (число до «:») или null — не токен. */
export function botIdOf(token) {
  const m = BOT_TOKEN.exec(typeof token === "string" ? token.trim() : "");
  if (!m) return null;
  const id = Number(m[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Адрес мини-аппа салона с ?salon=<slug>; cabinet — admin.html рядом. */
export function salonAppUrl(appUrl, slug, { cabinet = false } = {}) {
  const url = new URL(appUrl);
  if (cabinet) url.pathname = url.pathname.replace(/\/?(index\.html)?$/, "/admin.html");
  url.searchParams.set("salon", slug);
  return url.toString();
}

/** Адрес вебхука бота клиента салона: …/api/bot?salon=<slug>. */
export function webhookUrlFor(base, slug) {
  const url = new URL(base);
  url.searchParams.set("salon", slug);
  return url.toString();
}

const short = (s, n = 200) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Вызов Bot API. → { ok, status, result?, error? } — без исключений.
 * error — «<метод>: <код> <description>» или «<метод>: нет связи».
 */
export async function botCall({ fetch: f, apiUrl, token, method, body = {}, timeoutMs = 10_000 }) {
  let res;
  try {
    res = await f(`${apiUrl}/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false, status: 0, error: `${method}: нет связи с Telegram` };
  }
  const json = await res.json().catch(() => null);
  if (res.ok && json?.ok === true) return { ok: true, status: res.status, result: json.result };
  const description = typeof json?.description === "string" ? ` ${json.description}` : "";
  return { ok: false, status: res.status, error: short(`${method}: ${res.status}${description}`) };
}

/**
 * getMe по токену: тот ли это бот. → { ok: true, id, username } |
 * { ok: false, reason: "invalid" | "network", error }. "invalid" — Telegram
 * токен не принял (401/404) или ответил не ботом с этим id.
 */
export async function checkBot({ fetch: f, apiUrl, token, timeoutMs }) {
  const id = botIdOf(token);
  if (!id) return { ok: false, reason: "invalid", error: "не токен бота" };
  const r = await botCall({ fetch: f, apiUrl, token, method: "getMe", timeoutMs });
  if (!r.ok) return { ok: false, reason: r.status >= 400 && r.status < 500 ? "invalid" : "network", error: r.error };
  const me = r.result;
  if (me?.is_bot !== true || Number(me?.id) !== id || typeof me?.username !== "string") {
    return { ok: false, reason: "invalid", error: "getMe: это не тот бот" };
  }
  return { ok: true, id, username: me.username };
}

/**
 * Вызовы Bot API, которые настраивают ботов салона, по порядку:
 *   бот клиента — описание, команды, вебхук (если webhookBase), кнопка
 *   меню «Записаться» (если appUrl https);
 *   бот кабинета (если есть) — кнопка меню «Кабинет».
 * → [{ bot: "client" | "cabinet", method, body }]. Без сети — для тестов.
 */
export function botSetupCalls({ slug, hasCabinet, webhookSecret, webhookBase = "", appUrl = "" }) {
  const calls = [
    // Без language_code — для всех языков интерфейса.
    { bot: "client", method: "setMyDescription", body: { description: BOT_DESCRIPTION } },
    { bot: "client", method: "setMyShortDescription", body: { short_description: BOT_SHORT_DESCRIPTION } },
    { bot: "client", method: "setMyCommands", body: { commands: BOT_COMMANDS } },
  ];
  if (webhookBase) {
    calls.push({
      bot: "client",
      method: "setWebhook",
      body: {
        url: webhookUrlFor(webhookBase, slug),
        secret_token: webhookSecret,
        allowed_updates: ["message", "callback_query"],
      },
    });
  }
  if (/^https:\/\//.test(appUrl)) {
    calls.push({
      bot: "client",
      method: "setChatMenuButton",
      body: { menu_button: { type: "web_app", text: "Записаться", web_app: { url: salonAppUrl(appUrl, slug) } } },
    });
    if (hasCabinet) {
      calls.push({
        bot: "cabinet",
        method: "setChatMenuButton",
        body: {
          menu_button: {
            type: "web_app",
            text: "Кабинет",
            web_app: { url: salonAppUrl(appUrl, slug, { cabinet: true }) },
          },
        },
      });
    }
  }
  return calls;
}

/**
 * Настроить ботов салона: все вызовы botSetupCalls по порядку, до первой
 * ошибки. tokens — { client, cabinet }. → { ok: true, done } |
 * { ok: false, done, error } (done — сколько вызовов прошло).
 */
export async function setupSalonBots({ fetch: f, apiUrl, tokens, timeoutMs, ...opts }) {
  const calls = botSetupCalls({ ...opts, hasCabinet: Boolean(tokens.cabinet) });
  let done = 0;
  for (const c of calls) {
    const token = c.bot === "cabinet" ? tokens.cabinet : tokens.client;
    const r = await botCall({ fetch: f, apiUrl, token, method: c.method, body: c.body, timeoutMs });
    if (!r.ok) return { ok: false, done, error: c.bot === "cabinet" ? `бот кабинета: ${r.error}` : r.error };
    done += 1;
  }
  return { ok: true, done };
}
