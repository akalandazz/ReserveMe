// Edge Function api — сервер приложения в одной функции. Маршрут —
// последняя часть адреса …/functions/v1/api/<маршрут>:
//
//   POST /api/auth    — вход через Telegram (auth.ts): мини-апп и кабинет
//                       до появления сессии;
//   POST /api/bot     — вебхук бота клиента (bot.ts): Telegram, заголовок
//                       X-Telegram-Bot-Api-Secret-Token, ?salon=<slug>;
//   POST /api/invite  — «Пригласить в приложение» (invite.ts): кабинет,
//                       JWT мастера;
//   POST /api/master-notify — уведомление мастеру о новой заявке
//                       (master-notify.ts): мини-апп, JWT клиента;
//   POST /api/analytics — вкладка «Аналитика» (analytics.ts): кабинет,
//                       JWT мастера, считает _shared/analytics.js;
//   POST /api/owner   — консоль владельцев мини-аппа (owner.ts): свой бот
//                       (OWNER_BOT_TOKEN), initData + таблица public.owners.
//
// Напоминания — отдельная функция send-reminders: её зовёт pg_cron, и
// деплой api её не задевает. Общее у них — _shared/server.ts.
//
// Одна функция — один деплой и один прогретый процесс на все маршруты.
// Проверка JWT платформой у функции одна на все маршруты, и её нет (вход
// и Telegram приходят без JWT): каждый маршрут закрыт сам — подписью
// initData, секретом вебхука салона или JWT, который проверяет база
// (invite, master-notify, analytics). Новый маршрут обязан делать то же.
//
// Деплой (локально то же задаёт supabase/config.toml):
//   supabase functions deploy api --no-verify-jwt

import { CORS, json } from "../_shared/server.ts";
import { handleAnalytics } from "./analytics.ts";
import { handleAuth } from "./auth.ts";
import { handleBot } from "./bot.ts";
import { handleInvite } from "./invite.ts";
import { handleMasterNotify } from "./master-notify.ts";
import { handleOwner } from "./owner.ts";

const ROUTES: Record<string, (req: Request) => Promise<Response>> = {
  auth: handleAuth,
  bot: handleBot,
  invite: handleInvite,
  "master-notify": handleMasterNotify,
  analytics: handleAnalytics,
  owner: handleOwner,
};

Deno.serve(async (req) => {
  const route = /\/api\/([a-z-]+)\/?$/.exec(new URL(req.url).pathname)?.[1] ?? "";
  const handle = Object.hasOwn(ROUTES, route) ? ROUTES[route] : null;
  if (!handle) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    return json(404, { error: "not_found" });
  }
  try {
    return await handle(req);
  } catch {
    // Маршруты ловят свои ошибки сами; сюда — только непредвиденное.
    console.error(`api: ${route}: unexpected error`);
    return json(500, { error: "server_error" });
  }
});
