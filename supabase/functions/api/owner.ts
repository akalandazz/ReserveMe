// POST /api/owner — консоль владельцев мини-аппа (owner.html → src/owner/).
// { initData, action?, … } → сводка по всем салонам или действие над салоном.
//
// Владельцы — те, кто держит этот деплой и подключает мастеров; мастера
// и клиенты сюда не попадают. Входа и сессии Supabase у консоли нет:
// каждый запрос несёт подписанный initData своего бота, и маршрут сам
//   1. проверяет подпись токеном OWNER_BOT_TOKEN (бот консоли — отдельный:
//      initData бота салона здесь не сойдётся, и наоборот — бот консоли
//      нельзя подключить салону, ни в Vault, ни в SALON_BOTS);
//   2. пускает только Telegram id из public.owners (таблица только для
//      service role; ни роль в profiles, ни add-master доступа не дают).
// Данные — owner_overview() от service role (только она его и может
// вызвать): одни счётчики, без имён и контактов клиентов. О ботах салона —
// логины, да/нет и итог настройки; токены наружу не уходят никогда.
//
// Действия (action, разбор — parseOwnerAction в _shared/owner.js); каждое,
// что меняет базу, — функция owner_* в schema.sql, которая сама пишет
// строку owner_actions:
//   create { slug, masterName, masterTelegramId? } — салон + настройки;
//   set_master { salonId, masterTelegramId|null }  — кому роль мастера;
//   disable / enable { salonId }                   — отключить / включить;
//   purge { salonId, slug }                        — удалить навсегда
//                                                    (только отключённый);
//   set_bots { salonId, client, cabinet? }         — токены ботов от мастера:
//       getMe → Vault (owner_set_salon_bots) → настройка в Telegram
//       (вебхук, кнопки меню, команды — _shared/bot-setup.js);
//   sync_bots { salonId }                          — настройку повторить;
//   у set_bots и sync_bots — appUrl: каталог мини-аппа по адресу самой
//       консоли (https://…/); сохраняется в app_config, им пользуются
//       кнопки ботов, пока не задан секрет CLIENT_APP_URL;
//   master_link { salonId }                        — ссылка для мастера
//       t.me/<бот клиента>?start=m_<код> (owner_create_master_claim);
//   import_env_bots                                — боты салонов из старого
//       секрета SALON_BOTS → Vault (те же токены и secret_token вебхука).
//
// Ответ: 200 { now, months, totals, salons, orphanBots, envSalons, result? }
//      | 400 { error: "bad_request", field? | "slug_mismatch" | "bad_token", field }
//      | 401 { error: "invalid_init_data" | "expired" } | 403 { error: "forbidden" | "protected" }
//      | 404 { error: "not_found" }
//      | 409 { error: "slug_taken" | "not_disabled" | "bot_taken" | "owner_bot" | "no_bots"
//              | "no_bot_username" }
//      | 500 { error: "not_configured" | "server_error" } | 502 { error: "telegram_unreachable" }.
// В логи — только коды: ни initData, ни Telegram id, ни токена.

import { wallClock } from "../_shared/analytics.js";
import { botCall, botIdOf, checkBot, setupSalonBots } from "../_shared/bot-setup.js";
import { OWNER_MONTHS, ownerActionError, ownerReport, parseOwnerAction } from "../_shared/owner.js";
import { validateInitData } from "../_shared/telegram-init-data.js";
import {
  API_URL,
  CORS,
  appBaseUrl,
  saveAppBaseUrl,
  SERVICE_KEY,
  admin,
  env,
  envBotFlags,
  envBotSlugs,
  envSalonBots,
  envSlugOfBot,
  forgetSalonBots,
  json,
  salonBots,
  webhookBase,
} from "../_shared/server.ts";

const MAX_AGE = Number(env("INITDATA_MAX_AGE_SECONDS")) || 3600;
// Записи хранят местные день и минуту — «сейчас» по часам салонов.
const SALON_TIME_ZONE = "Asia/Tbilisi";
const TG_TIMEOUT_MS = 8_000;

const BOT_TOKEN = env("OWNER_BOT_TOKEN");
const OWNER_BOT_ID = botIdOf(BOT_TOKEN);

/** Почему консоль не настроена, или "" — всё на месте. */
function misconfigured() {
  if (!SERVICE_KEY) return "no service key";
  if (!OWNER_BOT_ID) return "OWNER_BOT_TOKEN missing or malformed";
  if (envSlugOfBot(OWNER_BOT_ID)) return "OWNER_BOT_TOKEN is a salon bot";
  return "";
}

// deno-lint-ignore no-explicit-any
type Action = any;
type Fail = { status: number; error: string; field?: string };
type Done = { result: unknown } | Fail;
type Salon = { id: number; slug: string };

const notFound: Fail = { status: 404, error: "not_found" };
const serverError: Fail = { status: 500, error: "server_error" };
const tg = { fetch: (...a: Parameters<typeof fetch>) => fetch(...a), apiUrl: API_URL, timeoutMs: TG_TIMEOUT_MS };

/** Новый secret_token вебхука: 32 случайных байта, base64url. */
function newWebhookSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const { data, error } = await admin.rpc(fn, args);
  if (!error) return { data, fail: null };
  const mapped = ownerActionError(error.code);
  if (mapped.status === 500) console.error(`owner: ${fn}:`, error.code ?? "error");
  return { data: null, fail: mapped as Fail };
}

async function loadSalon(id: number): Promise<Salon | null | Fail> {
  const { data, error } = await admin.from("salons").select("id, slug").eq("id", id).maybeSingle();
  if (error) {
    console.error("owner: salons:", error.code ?? "error");
    return serverError;
  }
  return data;
}
const isFail = (x: unknown): x is Fail => typeof x === "object" && x !== null && "error" in x;

/**
 * Настроить ботов салона в Telegram (вебхук, кнопки меню, команды) и,
 * если боты в Vault, записать итог. → { ok, error? } — без токенов.
 */
async function runSetup(salon: Salon) {
  const bots = await salonBots(salon.slug);
  if (!bots?.client) return { ok: false, error: "ботов нет" };
  const appUrl = await appBaseUrl();
  const r = await setupSalonBots({
    ...tg,
    tokens: { client: bots.client, cabinet: bots.cabinet },
    slug: salon.slug,
    webhookSecret: bots.webhookSecret,
    // Без secret_token вебхук не ставим: api/bot без него не пустит апдейт.
    webhookBase: bots.webhookSecret ? webhookBase() : "",
    appUrl,
  });
  // Без secret_token вебхук не настроен — это не «всё готово», даже если
  // описание и кнопки прошли (бывает только у ботов из SALON_BOTS).
  if (r.ok && !bots.webhookSecret) {
    Object.assign(r, { ok: false, error: "нет secret_token вебхука — перенесите ботов в консоль («Перенести»)" });
  }
  // Без адреса мини-аппа нет кнопок меню и «Открыть запись» — тоже не готово.
  if (r.ok && !appUrl) {
    Object.assign(r, {
      ok: false,
      error: "адрес мини-аппа неизвестен — откройте консоль из бота владельца и нажмите «Повторить»",
    });
  }
  if (!r.ok) console.error("owner: bot setup failed");
  if (bots.source === "vault") {
    const { error } = await admin.rpc("owner_bot_setup_result", {
      p_id: salon.id,
      p_ok: r.ok,
      p_error: r.ok ? "" : r.error,
    });
    if (error) console.error("owner: owner_bot_setup_result:", error.code ?? "error");
  }
  return r;
}

/** getMe по токену: { username } или отказ для ответа. */
async function botOrFail(token: string, field: "client" | "cabinet"): Promise<{ username: string } | Fail> {
  const me = await checkBot({ ...tg, token });
  if (me.ok) return { username: me.username };
  if (me.reason === "network") return { status: 502, error: "telegram_unreachable" };
  return { status: 400, error: "bad_token", field };
}

async function setBots(a: Action, by: number): Promise<Done> {
  const salon = await loadSalon(a.salonId);
  if (isFail(salon)) return salon;
  if (!salon) return notFound;

  const clientId = botIdOf(a.client);
  const cabinetId = a.cabinet ? botIdOf(a.cabinet) : null;
  if (clientId === OWNER_BOT_ID || cabinetId === OWNER_BOT_ID) return { status: 409, error: "owner_bot" };
  // Бот другого салона, который ещё в SALON_BOTS (в Vault проверит база).
  if (envSlugOfBot(clientId, salon.slug) || envSlugOfBot(cabinetId, salon.slug)) {
    return { status: 409, error: "bot_taken" };
  }

  const client = await botOrFail(a.client, "client");
  if (isFail(client)) return client;
  const cabinet = a.cabinet ? await botOrFail(a.cabinet, "cabinet") : { username: "" };
  if (isFail(cabinet)) return cabinet;

  forgetSalonBots(salon.slug);
  const before = await salonBots(salon.slug);

  const r = await rpc("owner_set_salon_bots", {
    p_id: salon.id,
    p_client: a.client,
    p_client_username: client.username,
    p_cabinet: a.cabinet,
    p_cabinet_username: cabinet.username,
    p_webhook_secret: newWebhookSecret(),
    p_owner_bot_id: OWNER_BOT_ID,
    p_by: by,
  });
  if (r.fail) return r.fail;
  const status = r.data?.status;
  if (status === "not_found") return notFound;
  if (status === "bot_taken" || status === "owner_bot") return { status: 409, error: status };
  if (status !== "ok") return serverError;

  forgetSalonBots(salon.slug);
  await saveAppBaseUrl(a.appUrl);
  // Прежний бот клиента больше не этого салона — снять с него вебхук,
  // иначе он слал бы апдейты, которые api/bot уже не примет.
  if (before?.client && botIdOf(before.client) !== clientId) {
    await botCall({ ...tg, token: before.client, method: "deleteWebhook" });
  }
  const setup = await runSetup(salon);
  return {
    result: { action: a.action, salonId: salon.id, setup: setup.ok ? "ok" : "partial" },
  };
}

async function syncBots(a: Action): Promise<Done> {
  const salon = await loadSalon(a.salonId);
  if (isFail(salon)) return salon;
  if (!salon) return notFound;
  forgetSalonBots(salon.slug);
  if (!(await salonBots(salon.slug))?.client) return { status: 409, error: "no_bots" };
  await saveAppBaseUrl(a.appUrl);
  const setup = await runSetup(salon);
  return { result: { action: a.action, salonId: salon.id, setup: setup.ok ? "ok" : "partial" } };
}

async function masterLink(a: Action, by: number): Promise<Done> {
  const salon = await loadSalon(a.salonId);
  if (isFail(salon)) return salon;
  if (!salon) return notFound;
  // Ссылка ведёт в бота клиента — без него она бесполезна.
  const bots = await salonBots(salon.slug);
  if (!bots?.client) return { status: 409, error: "no_bots" };
  // И без логина бота ссылку не собрать (botStatus берёт его там же): нет —
  // спрашиваем Telegram и запоминаем в settings; не вышло — отказ, а не
  // «готово» без ссылки на экране.
  if (!(await clientBotUsername(salon.id))) {
    const me = await checkBot({ ...tg, token: bots.client });
    if (!me.ok) {
      return me.reason === "network"
        ? { status: 502, error: "telegram_unreachable" }
        : { status: 409, error: "no_bot_username" };
    }
    const { error } = await admin.from("settings").update({ client_bot_username: me.username }).eq("salon_id", salon.id);
    if (error) {
      console.error("owner: settings:", error.code ?? "error");
      return serverError;
    }
  }
  const r = await rpc("owner_create_master_claim", { p_id: salon.id, p_by: by });
  if (r.fail) return r.fail;
  if (typeof r.data !== "string") return notFound;
  return { result: { action: a.action, salonId: salon.id } };
}

/** Логин бота клиента салона — как его берёт botStatus: из Vault, иначе из settings; "" — нет. */
async function clientBotUsername(salonId: number): Promise<string> {
  const [v, s] = await Promise.all([
    admin.from("salon_bot_secrets").select("client_username").eq("salon_id", salonId).maybeSingle(),
    admin.from("settings").select("client_bot_username").eq("salon_id", salonId).maybeSingle(),
  ]);
  return v.data?.client_username || s.data?.client_bot_username || "";
}

/** Боты салонов из SALON_BOTS, которых ещё нет в Vault, — туда же, с теми же токенами. */
async function importEnvBots(by: number): Promise<Done> {
  const [salons, inVault] = await Promise.all([
    admin.from("salons").select("id, slug"),
    admin.from("salon_bot_secrets").select("salon_id"),
  ]);
  if (salons.error || inVault.error) {
    console.error("owner: import:", salons.error?.code ?? inVault.error?.code ?? "error");
    return serverError;
  }
  const done = new Set((inVault.data ?? []).map((r) => r.salon_id));
  const imported: string[] = [];
  const failed: { slug: string; error: string }[] = [];
  for (const s of salons.data ?? []) {
    const b = envSalonBots(s.slug);
    if (!b || done.has(s.id)) continue;
    // Логины — для экрана и ссылки мастера; Telegram не ответил — без них.
    const [c, k] = await Promise.all([
      checkBot({ ...tg, token: b.client }),
      b.cabinet ? checkBot({ ...tg, token: b.cabinet }) : Promise.resolve(null),
    ]);
    const r = await rpc("owner_set_salon_bots", {
      p_id: s.id,
      p_client: b.client,
      p_client_username: c.ok ? c.username : "",
      p_cabinet: b.cabinet,
      p_cabinet_username: k?.ok ? k.username : "",
      // Тот же secret_token: вебхук уже настроен на него, перенастраивать не нужно.
      p_webhook_secret: b.webhookSecret || newWebhookSecret(),
      p_owner_bot_id: OWNER_BOT_ID,
      p_by: by,
    });
    const status = r.fail ? r.fail.error : r.data?.status;
    if (status === "ok") imported.push(s.slug);
    else failed.push({ slug: s.slug, error: String(status ?? "server_error") });
    forgetSalonBots(s.slug);
    // Без своего secret_token в SALON_BOTS вебхука не было — ставим.
    if (status === "ok" && !b.webhookSecret) await runSetup(s);
  }
  return { result: { action: "import_env_bots", imported, failed } };
}

/** Действие → вызов owner_* от service role (и Telegram для ботов). */
async function runAction(a: Action, by: number): Promise<Done> {
  switch (a.action) {
    case "create": {
      const r = await rpc("owner_create_salon", {
        p_slug: a.slug,
        p_master_name: a.masterName,
        p_master_telegram_id: a.masterTelegramId,
        p_by: by,
      });
      return r.fail ?? { result: { action: a.action, salonId: Number(r.data) } };
    }
    case "set_master": {
      const r = await rpc("owner_set_master", { p_id: a.salonId, p_master_telegram_id: a.masterTelegramId, p_by: by });
      if (r.fail) return r.fail;
      return r.data === true ? { result: { action: a.action, salonId: a.salonId } } : notFound;
    }
    case "disable":
    case "enable": {
      const r = await rpc("owner_set_salon_disabled", {
        p_id: a.salonId,
        p_disabled: a.action === "disable",
        p_by: by,
      });
      if (r.fail) return r.fail;
      return r.data === true ? { result: { action: a.action, salonId: a.salonId } } : notFound;
    }
    case "purge": {
      // Токен бота клиента — до удаления: после него Vault уже пуст.
      const bots = await salonBots(a.slug);
      const r = await rpc("owner_purge_salon", { p_id: a.salonId, p_slug: a.slug, p_by: by });
      if (r.fail) return r.fail;
      forgetSalonBots(a.slug);
      if (bots?.source === "vault") await botCall({ ...tg, token: bots.client, method: "deleteWebhook" });
      return { result: { action: a.action, salonId: a.salonId, deleted: r.data } };
    }
    case "set_bots":
      return setBots(a, by);
    case "sync_bots":
      return syncBots(a);
    case "master_link":
      return masterLink(a, by);
    case "import_env_bots":
      return importEnvBots(by);
  }
  return { status: 400, error: "bad_request" };
}

/** Что показать о ботах и ссылках мастеров: строки Vault, логины ботов, открытые ссылки. */
async function botStatus() {
  const [vault, settings, claims] = await Promise.all([
    admin
      .from("salon_bot_secrets")
      .select("salon_id, client_username, cabinet_username, cabinet_bot_id, setup_ok, setup_error"),
    admin.from("settings").select("salon_id, client_bot_username"),
    admin
      .from("master_claims")
      .select("salon_id, code, expires_at")
      .is("claimed_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);
  for (const r of [vault, settings, claims]) {
    if (r.error) throw new Error(r.error.code ?? "error");
  }
  const byId = new Map((vault.data ?? []).map((r) => [r.salon_id, r]));
  const usernames = new Map((settings.data ?? []).map((r) => [r.salon_id, r.client_bot_username ?? ""]));
  const links = new Map<number, { url: string; expiresAt: string }>();
  for (const c of claims.data ?? []) {
    if (links.has(c.salon_id)) continue;
    const username = byId.get(c.salon_id)?.client_username || usernames.get(c.salon_id) || "";
    if (username) links.set(c.salon_id, { url: `https://t.me/${username}?start=m_${c.code}`, expiresAt: c.expires_at });
  }
  return {
    bots: (slug: string, id: number) => {
      const v = byId.get(id);
      if (v) {
        return {
          client: true,
          cabinet: v.cabinet_bot_id !== null,
          webhook: true,
          source: "vault",
          clientUsername: v.client_username,
          cabinetUsername: v.cabinet_username,
          setupOk: v.setup_ok,
          setupError: v.setup_error,
        };
      }
      const e = envBotFlags(slug);
      return e ? { ...e, source: "env" } : undefined;
    },
    links: (id: number) => links.get(id),
  };
}

export async function handleOwner(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const why = misconfigured();
  if (why) {
    console.error("owner: not configured:", why);
    return json(500, { error: "not_configured" });
  }

  let body: Record<string, unknown> | null = null;
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
  } catch {
    // пустое или не-JSON тело — то же, что неверные данные
  }
  const initData = typeof body?.initData === "string" ? body.initData : "";

  // Подпись и владелец — раньше разбора действия: чужому не скажем даже,
  // что не так с его запросом.
  const res = await validateInitData(initData, BOT_TOKEN, { maxAgeSeconds: MAX_AGE });
  if (!res.ok) return json(401, { error: res.reason === "expired" ? "expired" : "invalid_init_data" });
  const owner = await admin.from("owners").select("telegram_id").eq("telegram_id", res.user.id).maybeSingle();
  if (owner.error) {
    console.error("owner: owners:", owner.error.code ?? "error");
    return json(500, { error: "server_error" });
  }
  if (!owner.data) return json(403, { error: "forbidden" });

  const action = parseOwnerAction(body);
  if (!action.ok) return json(400, { error: "bad_request", field: action.field });

  let result: unknown = null;
  if (action.action !== "overview") {
    const done = await runAction(action, res.user.id);
    if ("error" in done) {
      return json(done.status, done.field ? { error: done.error, field: done.field } : { error: done.error });
    }
    result = done.result;
  }

  const { data, error } = await admin.rpc("owner_overview", { p_months: OWNER_MONTHS });
  if (error) {
    console.error("owner: owner_overview:", error.code ?? "error");
    return json(500, { error: "server_error" });
  }
  let status;
  try {
    status = await botStatus();
  } catch (e) {
    console.error("owner: bot status:", e instanceof Error ? e.message : "error");
    return json(500, { error: "server_error" });
  }
  const report = ownerReport({
    rows: data ?? [],
    now: wallClock(new Date(), SALON_TIME_ZONE),
    bots: status.bots,
    links: status.links,
    botSlugs: envBotSlugs(),
  });
  return json(200, result ? { ...report, result } : report);
}
