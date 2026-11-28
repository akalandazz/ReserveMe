// POST /api/owner — консоль владельцев мини-аппа (owner.html → src/owner/).
// { initData } → сводка по всем салонам: мастера и их записи по месяцам.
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
// вызвать): одни счётчики, без имён и контактов клиентов.
//
// Ответ: 200 { now, months, totals, salons } (_shared/owner.js)
//      | 401 { error: "invalid_init_data" | "expired" } | 403 { error: "forbidden" }
//      | 500 { error: "not_configured" | "server_error" }.
// В логи — только коды: ни initData, ни Telegram id, ни токена.

import { wallClock } from "../_shared/analytics.js";
import { OWNER_MONTHS, ownerReport } from "../_shared/owner.js";
import { validateInitData } from "../_shared/telegram-init-data.js";
import { CORS, SERVICE_KEY, admin, env, isSalonBotToken, json } from "../_shared/server.ts";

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

export async function handleOwner(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  const why = misconfigured();
  if (why) {
    console.error("owner: not configured:", why);
    return json(500, { error: "not_configured" });
  }

  let initData = "";
  try {
    const body = await req.json();
    if (typeof body?.initData === "string") initData = body.initData;
  } catch {
    // пустое или не-JSON тело — то же, что неверные данные
  }

  const res = await validateInitData(initData, BOT_TOKEN, { maxAgeSeconds: MAX_AGE });
  if (!res.ok) return json(401, { error: res.reason === "expired" ? "expired" : "invalid_init_data" });
  const owner = await admin.from("owners").select("telegram_id").eq("telegram_id", res.user.id).maybeSingle();
  if (owner.error) {
    console.error("owner: owners:", owner.error.code ?? "error");
    return json(500, { error: "server_error" });
  }
  if (!owner.data) return json(403, { error: "forbidden" });

  const { data, error } = await admin.rpc("owner_overview", { p_months: OWNER_MONTHS });
  if (error) {
    console.error("owner: owner_overview:", error.code ?? "error");
    return json(500, { error: "server_error" });
  }
  return json(200, ownerReport({ rows: data ?? [], now: wallClock(new Date(), SALON_TIME_ZONE) }));
}
