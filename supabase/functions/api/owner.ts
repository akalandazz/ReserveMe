// POST /api/owner — консоль владельцев мини-аппа (owner.html → src/owner/).
// { initData, action?, … } → сводка по всем салонам или действие над салоном.
//
// Владельцы — те, кто держит этот деплой и подключает мастеров; мастера
// и клиенты сюда не попадают. Входа и сессии Supabase у консоли нет:
// каждый запрос несёт подписанный initData своего бота, и маршрут сам
//   1. проверяет подпись токеном OWNER_BOT_TOKEN (бот консоли — отдельный:
//      initData бота салона здесь не сойдётся, и наоборот — токен,
//      совпавший с ботом салона, не принимается вовсе);
//   2. пускает только Telegram id из public.owners (таблица только для
//      service role; ни роль в profiles, ни add-master доступа не дают).
// Данные — owner_overview() от service role (только она его и может
// вызвать): одни счётчики, без имён и контактов клиентов. Боты салонов —
// только да/нет из секрета SALON_BOTS, токены наружу не уходят.
//
// Действия (action, разбор — parseOwnerAction в _shared/owner.js), каждое —
// функция owner_* в schema.sql, которая сама пишет строку owner_actions:
//   create { slug, masterName, masterTelegramId? } — салон + настройки;
//   set_master { salonId, masterTelegramId|null }  — кому роль мастера;
//   disable / enable { salonId }                   — отключить / включить;
//   purge { salonId, slug }                        — удалить навсегда
//                                                    (только отключённый).
// Токенов ботов консоль не принимает: их по-прежнему кладут в SALON_BOTS
// (npm run add-master или Dashboard).
//
// Ответ: 200 { now, months, totals, salons, orphanBots, result? } — после
//        действия та же сводка, уже с изменением, и result действия
//      | 400 { error: "bad_request", field? | "slug_mismatch" }
//      | 401 { error: "invalid_init_data" | "expired" } | 403 { error: "forbidden" | "protected" }
//      | 404 { error: "not_found" } | 409 { error: "slug_taken" | "not_disabled" }
//      | 500 { error: "not_configured" | "server_error" }.
// В логи — только коды: ни initData, ни Telegram id, ни токена.

import { wallClock } from "../_shared/analytics.js";
import { OWNER_MONTHS, ownerActionError, ownerReport, parseOwnerAction } from "../_shared/owner.js";
import { validateInitData } from "../_shared/telegram-init-data.js";
import {
  CORS,
  SERVICE_KEY,
  admin,
  env,
  isSalonBotToken,
  json,
  salonBotFlags,
  salonBotSlugs,
} from "../_shared/server.ts";

const MAX_AGE = Number(env("INITDATA_MAX_AGE_SECONDS")) || 3600;
// Записи хранят местные день и минуту — «сейчас» по часам салонов.
const SALON_TIME_ZONE = "Asia/Tbilisi";

const BOT_TOKEN = env("OWNER_BOT_TOKEN");

/** Почему консоль не настроена, или "" — всё на месте. */
function misconfigured() {
  if (!SERVICE_KEY) return "no service key";
  if (!/^[0-9]+:[A-Za-z0-9_-]+$/.test(BOT_TOKEN)) return "OWNER_BOT_TOKEN missing or malformed";
  if (isSalonBotToken(BOT_TOKEN)) return "OWNER_BOT_TOKEN is a salon bot";
  return "";
}

// deno-lint-ignore no-explicit-any
type Action = any;
type Done = { result: unknown } | { status: number; error: string };

/** Действие → вызов owner_* от service role. */
async function runAction(a: Action, by: number): Promise<Done> {
  const call = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await admin.rpc(fn, { ...args, p_by: by });
    if (!error) return { data, fail: null };
    const mapped = ownerActionError(error.code);
    if (mapped.status === 500) console.error(`owner: ${fn}:`, error.code ?? "error");
    return { data: null, fail: mapped };
  };
  const notFound = { status: 404, error: "not_found" };

  switch (a.action) {
    case "create": {
      const r = await call("owner_create_salon", {
        p_slug: a.slug,
        p_master_name: a.masterName,
        p_master_telegram_id: a.masterTelegramId,
      });
      return r.fail ?? { result: { action: a.action, salonId: Number(r.data) } };
    }
    case "set_master": {
      const r = await call("owner_set_master", { p_id: a.salonId, p_master_telegram_id: a.masterTelegramId });
      if (r.fail) return r.fail;
      return r.data === true ? { result: { action: a.action, salonId: a.salonId } } : notFound;
    }
    case "disable":
    case "enable": {
      const r = await call("owner_set_salon_disabled", { p_id: a.salonId, p_disabled: a.action === "disable" });
      if (r.fail) return r.fail;
      return r.data === true ? { result: { action: a.action, salonId: a.salonId } } : notFound;
    }
    case "purge": {
      const r = await call("owner_purge_salon", { p_id: a.salonId, p_slug: a.slug });
      return r.fail ?? { result: { action: a.action, salonId: a.salonId, deleted: r.data } };
    }
  }
  return { status: 400, error: "bad_request" };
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
    if ("error" in done) return json(done.status, { error: done.error });
    result = done.result;
  }

  const { data, error } = await admin.rpc("owner_overview", { p_months: OWNER_MONTHS });
  if (error) {
    console.error("owner: owner_overview:", error.code ?? "error");
    return json(500, { error: "server_error" });
  }
  const report = ownerReport({
    rows: data ?? [],
    now: wallClock(new Date(), SALON_TIME_ZONE),
    bots: salonBotFlags,
    botSlugs: salonBotSlugs(),
  });
  return json(200, result ? { ...report, result } : report);
}
