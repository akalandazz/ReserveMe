// Общее для Edge Functions api и send-reminders: окружение, клиент
// service role, CORS, ответы, сравнение секретов и бот клиента салона.
// Только Deno (Deno.env, npm:-импорт) — в отличие от остальных модулей
// _shared, которые исполняет и Node (e2e/unit, scripts/).
//
// Боты салонов — в Supabase Vault (их подключает консоль владельцев:
// owner_set_salon_bots, salon_bot_tokens в schema.sql); salonBots() читает
// оттуда и кэширует на экземпляр функции на BOT_CACHE_MS.
//
// Секреты (Dashboard → Edge Functions → Secrets — никогда не через
// `supabase secrets set` из репозитория, см. CLAUDE.md):
//   SALON_BOTS                 — необязательно, старый путь: боты салонов,
//                                которых ещё нет в Vault (JSON по slug,
//                                формат — _shared/salon-bots.js). После
//                                «Перенести из SALON_BOTS» в консоли — убрать;
//   CLIENT_BOT_WEBHOOK_URL     — необязательно: адрес вебхука ботов клиента
//                                (…/functions/v1/api/bot) для настройки из
//                                консоли; по умолчанию — от SUPABASE_URL;
//   REMINDERS_CRON_SECRET      — общий с cron-задачей (send-reminders);
//   CLIENT_APP_URL             — необязательно: https-адрес мини-аппа, тогда
//                                у сообщений бота кнопка в приложение. Без
//                                него — адрес, который сохранила консоль
//                                владельцев (public.app_config);
//   CLIENT_PRIVACY_URL         — необязательно: https-адрес privacy.html (bot);
//   INITDATA_MAX_AGE_SECONDS   — необязательно, по умолчанию 3600 (auth);
//   AUTH_EMAIL_DOMAIN          — необязательно, по умолчанию telegram.local (auth);
//   TELEGRAM_API_URL           — необязательно (подмена Bot API для тестов);
//   OWNER_BOT_TOKEN            — бот консоли владельцев (owner): им одним
//                                проверяется initData консоли, ни с одним
//                                ботом салона совпадать не должен (сами
//                                владельцы — в таблице public.owners).
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY Supabase
// подставляет сам.

import { createClient } from "npm:@supabase/supabase-js@2";
import { botIdOf, salonAppUrl } from "./bot-setup.js";
import { parseSalonBots } from "./salon-bots.js";

export { SLUG, signInTokens } from "./salon-bots.js";

export const env = (name: string) => Deno.env.get(name)?.trim() ?? "";

export const SUPABASE_URL = env("SUPABASE_URL");
export const ANON_KEY = env("SUPABASE_ANON_KEY");
export const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
export const API_URL = (env("TELEGRAM_API_URL") || "https://api.telegram.org").replace(/\/$/, "");

// Без ?salon в адресе — салон 1 (до салонов был только он).
export const DEFAULT_SALON = 1;

export const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
/** Клиент service role — RLS не действует, салон каждый маршрут фильтрует сам. */
export const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: NO_SESSION });

export type SalonBot = { client: string; cabinet: string; webhookSecret: string; source: "vault" | "env" };

// Старый путь — секрет SALON_BOTS. Разбирается один раз на экземпляр
// функции. Кривая запись выпадает одна; в лог — только тексты ошибок, в
// них нет токенов.
const parsed = parseSalonBots(env("SALON_BOTS"));
for (const e of parsed.errors) console.error("SALON_BOTS:", e);
const ENV_BOTS: Map<string, { client: string; cabinet: string; webhookSecret: string }> = parsed.bots;

/** Сколько экземпляр функции помнит токены салона: замена в консоли
 *  доходит до остальных экземпляров за это время. */
const BOT_CACHE_MS = 60_000;
/** Сколько ждать токены из базы: дольше — как ошибка (SALON_BOTS, без кэша). */
const BOT_LOOKUP_TIMEOUT_MS = 3_000;
const botCache = new Map<string, { at: number; bot: SalonBot | null }>();

/**
 * Боты салона: из Vault (salon_bot_tokens), а если там салона нет — из
 * SALON_BOTS; undefined — ботов нет нигде. База не ответила — SALON_BOTS,
 * без кэша (следующий запрос спросит базу снова).
 */
export async function salonBots(slug: string): Promise<SalonBot | undefined> {
  const hit = botCache.get(slug);
  if (hit && Date.now() - hit.at < BOT_CACHE_MS) return hit.bot ?? undefined;
  const fromEnv = ENV_BOTS.get(slug);
  const envBot: SalonBot | null = fromEnv ? { ...fromEnv, source: "env" } : null;
  let data, error;
  try {
    ({ data, error } = await admin
      .rpc("salon_bot_tokens", { p_slug: slug })
      .abortSignal(AbortSignal.timeout(BOT_LOOKUP_TIMEOUT_MS)));
  } catch {
    error = { code: "timeout" };
  }
  if (error) {
    console.error("salon_bot_tokens:", error.code ?? "error");
    return envBot ?? undefined;
  }
  const row = Array.isArray(data) ? data[0] : null;
  const bot: SalonBot | null = row?.client
    ? { client: row.client, cabinet: row.cabinet ?? "", webhookSecret: row.webhook_secret ?? "", source: "vault" }
    : envBot;
  if (botCache.size > 500) botCache.clear();
  botCache.set(slug, { at: Date.now(), bot });
  return bot ?? undefined;
}

/** Забыть кэш салона — после замены ботов в этом же экземпляре. */
export function forgetSalonBots(slug: string) {
  botCache.delete(slug);
}

/** Все slug из SALON_BOTS (консоль владельцев: перенос и записи без салона). */
export function envBotSlugs(): string[] {
  return [...ENV_BOTS.keys()];
}

/** Боты салона из SALON_BOTS как есть (перенос в Vault) или undefined. */
export function envSalonBots(slug: string) {
  return ENV_BOTS.get(slug);
}

/** Что о ботах салона есть в SALON_BOTS — да/нет, без токенов (консоль владельцев). */
export function envBotFlags(slug: string) {
  const b = ENV_BOTS.get(slug);
  return b ? { client: Boolean(b.client), cabinet: Boolean(b.cabinet), webhook: Boolean(b.webhookSecret) } : undefined;
}

/** slug салона из SALON_BOTS, у которого есть бот с этим id (клиент или кабинет), кроме except. */
export function envSlugOfBot(botId: number | null, except = ""): string {
  if (!botId) return "";
  for (const [slug, b] of ENV_BOTS) {
    if (slug === except) continue;
    if (botIdOf(b.client) === botId || (b.cabinet && botIdOf(b.cabinet) === botId)) return slug;
  }
  return "";
}

// Ответы с токенами (auth) идут не по cookie, а приглашение (invite)
// проверяет JWT в базе — CORS открыт, как у остальных эндпоинтов Supabase.
export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
};

export function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" },
  });
}

/** Сравнение секрета без раннего выхода: сравниваем хеши одинаковой длины. */
export async function sameSecret(got: string, want: string) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all(
    [got, want].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))))
  );
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Токен бота клиента салона по slug, или "". */
export async function clientBotToken(slug: string) {
  return (await salonBots(slug))?.client ?? "";
}

/** Токен бота, которым салон открывает кабинет (без своего — бот клиента), или "". */
export async function cabinetBotToken(slug: string) {
  const bots = await salonBots(slug);
  return bots?.cabinet || bots?.client || "";
}

const isHttps = (u: string) => /^https:\/\//.test(u);

/** Секрет CLIENT_APP_URL — если задан (https), важнее адреса из консоли. */
export const APP_URL = env("CLIENT_APP_URL");

/** Сколько экземпляр помнит адрес из app_config — как токены ботов. */
const APP_URL_CACHE_MS = 60_000;
let appUrlCache: { at: number; url: string } | null = null;

/**
 * Адрес мини-аппа деплоя (каталог index.html / admin.html) или "":
 * секрет CLIENT_APP_URL, иначе app_config.client_app_url — его сохраняет
 * консоль владельцев («Боты мастера», «Повторить»). База не ответила — "",
 * без кэша.
 */
export async function appBaseUrl(): Promise<string> {
  if (isHttps(APP_URL)) return APP_URL;
  if (appUrlCache && Date.now() - appUrlCache.at < APP_URL_CACHE_MS) return appUrlCache.url;
  let data, error;
  try {
    ({ data, error } = await admin
      .from("app_config")
      .select("client_app_url")
      .maybeSingle()
      .abortSignal(AbortSignal.timeout(BOT_LOOKUP_TIMEOUT_MS)));
  } catch {
    error = { code: "timeout" };
  }
  if (error) {
    console.error("app_config:", error.code ?? "error");
    return "";
  }
  const stored = data?.client_app_url ?? "";
  const url = isHttps(stored) ? stored : "";
  appUrlCache = { at: Date.now(), url };
  return url;
}

/** Запомнить адрес из консоли в app_config (тот же — не пишем). → false — база не приняла. */
export async function saveAppBaseUrl(url: string): Promise<boolean> {
  if (!isHttps(url)) return true;
  if (appUrlCache?.url === url) return true;
  const { error } = await admin
    .from("app_config")
    .upsert({ id: true, client_app_url: url, updated_at: new Date().toISOString() });
  if (error) {
    console.error("app_config:", error.code ?? "error");
    return false;
  }
  appUrlCache = { at: Date.now(), url };
  return true;
}

/** Адрес мини-аппа этого салона (кнопка в сообщениях бота) или "". */
export async function appUrlFor(slug: string) {
  const base = await appBaseUrl();
  return base ? salonAppUrl(base, slug) : "";
}

/** Адрес кабинета этого салона (admin.html рядом с мини-аппом) или "". */
export async function cabinetUrlFor(slug: string) {
  const base = await appBaseUrl();
  return base ? salonAppUrl(base, slug, { cabinet: true }) : "";
}

/** База адреса вебхука ботов клиента (без ?salon): CLIENT_BOT_WEBHOOK_URL или от SUPABASE_URL. */
export function webhookBase() {
  const set = env("CLIENT_BOT_WEBHOOK_URL");
  if (/^https?:\/\//.test(set)) return set;
  return SUPABASE_URL ? `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/api/bot` : "";
}
