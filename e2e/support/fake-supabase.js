// Поддельный Supabase для e2e: вход через Telegram (Edge Function
// api/auth), Auth (getUser, refresh, logout) и PostgREST — ровно
// столько, сколько читают и пишут кабинет и мини-апп клиента (контент,
// заявка, свои записи клиента, cancel_own_booking, reschedule_own_booking,
// set_reminders, настройки из кабинета).
//
// Подпись initData здесь НЕ проверяется — это UI-тесты. Настоящую проверку
// подписи гоняют e2e/unit (валидатор) и e2e/integration (функция + RLS на
// локальном Supabase). Поддельный initData — строка "e2e:<telegram id>".
//
// Тесты НИКОГДА не ходят в настоящий проект: в .env лежит боевая база
// мастера, и тестовые клиенты оказались бы в её «Клиентах». Поэтому
// dev-сервер для e2e собирается с VITE_SUPABASE_URL на домене .invalid
// (см. playwright.config.js), а всё, что не localhost и не этот адрес
// (telegram-web-app.js, Google Fonts), обрывается — как в браузере без
// сети, где window.Telegram и так undefined.

import { randomUUID } from "node:crypto";
import { analyticsReport, parseRange } from "../../supabase/functions/_shared/analytics.js";
import { POLICY_VERSION } from "../../supabase/functions/_shared/consent.js";
import { monthKeys, ownerReport, parseOwnerAction } from "../../supabase/functions/_shared/owner.js";

export const SUPABASE_URL = "https://e2e-project.supabase.invalid";
export const ANON_KEY = "e2e-anon-key";

// Мастер — роль 'master' выдана руками (schema.sql).
export const MASTER = {
  id: "00000000-0000-4000-8000-000000000001",
  telegramId: 1001,
  firstName: "Владислава",
  username: "vseees",
};
// Уже входивший клиент мини-аппа (роль 'user').
export const CLIENT = {
  id: "00000000-0000-4000-8000-000000000002",
  telegramId: 2002,
  firstName: "Анна",
  username: "anna_tg",
};

// Владелец мини-аппа — в списке владельцев консоли (state.owners).
export const OWNER = {
  id: "00000000-0000-4000-8000-000000000003",
  telegramId: 3003,
  firstName: "Владелец",
  username: "owner_e2e",
};

/** Сегодня по часам машины (тесты идут с timezoneId Asia/Tbilisi). */
export function localDay(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Строки owner_overview() для консоли владельцев: три салона, месяцы —
 * последние 12 до текущего. main растёт, beta просела, gamma — без
 * мастера и без записей.
 */
export function ownerRows(day = localDay()) {
  const keys = monthKeys(day);
  const m = (i, f) => ({ month: keys[i], ...f });
  return [
    {
      salon_id: 1,
      slug: "main",
      created_at: "2025-12-03T09:00:00+00:00",
      master_name: "Владислава",
      master_username: "vseees",
      masters: [{ username: "vseees", first_name: "Владислава", last_name: "", last_login_at: new Date().toISOString() }],
      client_count: 64,
      last_booking_at: new Date().toISOString(),
      months: [
        m(8, { total: 40, confirmed: 38, visits: 38, cancelled_client: 2, from_client: 30, from_master: 10 }),
        m(9, { total: 52, confirmed: 50, visits: 50, cancelled_master: 2, from_client: 40, from_master: 12 }),
        m(10, { total: 100, confirmed: 96, visits: 96, cancelled_client: 4, from_client: 80, from_master: 20 }),
        m(11, { total: 124, pending: 6, confirmed: 112, visits: 70, cancelled_client: 4, cancelled_master: 2, from_client: 100, from_master: 24 }),
      ],
    },
    {
      salon_id: 2,
      slug: "beta",
      created_at: "2026-03-10T09:00:00+00:00",
      master_name: "Нино",
      master_username: "nino_nails",
      masters: [{ username: "nino_nails", first_name: "Нино", last_name: "Беридзе", last_login_at: null }],
      client_count: 21,
      last_booking_at: null,
      months: [m(10, { total: 30, confirmed: 30, visits: 30 }), m(11, { total: 20, confirmed: 18, visits: 9, pending: 2 })],
    },
    {
      salon_id: 3,
      slug: "gamma",
      created_at: "2026-11-01T09:00:00+00:00",
      master_name: "",
      master_username: "",
      masters: [],
      client_count: 0,
      last_booking_at: null,
      months: [],
    },
  ];
}

/** Поддельный initData для Telegram-пользователя — см. telegramStub(). */
export const initDataFor = (telegramId) => `e2e:${telegramId}`;

/**
 * window.Telegram.WebApp ровно настолько, насколько нужно для входа:
 * initData и initDataUnsafe.user, плюс ready/expand из init(). Без
 * openTelegramLink — чаты открываются через window.open, как в браузере.
 * Ставится через page.addInitScript до загрузки страницы.
 */
export function telegramStub(user, { initData } = {}) {
  return {
    initData: initData ?? initDataFor(user.telegramId),
    initDataUnsafe: {
      user: { id: user.telegramId, first_name: user.firstName, username: user.username },
    },
  };
}

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");

// Похожий на настоящий JWT: auth-js может его разобрать, подпись никто не проверяет.
function fakeJwt(user, exp, sid) {
  return [
    b64url({ alg: "HS256", typ: "JWT" }),
    b64url({
      sub: user.id,
      role: "authenticated",
      aud: "authenticated",
      exp,
      session_id: sid,
      app_metadata: { telegram_id: user.telegramId },
    }),
    // Валидный base64url: auth-js в setSession разбирает все три части.
    Buffer.from("e2e-signature").toString("base64url"),
  ].join(".");
}

function authUser(user) {
  return {
    id: user.id,
    aud: "authenticated",
    role: "authenticated",
    email: `tg${user.telegramId}@telegram.local`,
    app_metadata: { telegram_id: user.telegramId },
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
}

/** Сессия, как её отдают api/auth и /auth/v1/token?grant_type=refresh_token. */
function sessionFor(user, sid) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token: fakeJwt(user, expiresAt, sid),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: expiresAt,
    refresh_token: `e2e-refresh-${sid}`,
  };
}

const profileRow = (u, role) => ({
  id: u.id,
  telegram_id: u.telegramId,
  role,
  first_name: u.firstName ?? "",
  last_name: "",
  telegram_username: u.username ?? "",
  reminders: true,
});

const HOURS = { from: "10:00", to: "19:00" };

function seed() {
  return {
    settings: [
      {
        id: 1,
        master_name: "Владислава",
        master_username: "vseees",
        slot_step_minutes: 30,
        booking_days_ahead: 14,
        working_hours: { 0: null, 1: HOURS, 2: HOURS, 3: HOURS, 4: HOURS, 5: HOURS, 6: HOURS },
        client_bot_username: "vseees_bot",
      },
    ],
    services: [
      { id: "manicure", name: "Маникюр", price: 60, duration: 90, sort: 1, active: true },
    ],
    days_off: [],
    // Разово открытые выходные: { day, hours: { from, to } }.
    days_open: [],
    blocked_slots: [],
    bookings: [],
    client_stats: [],
    client_comments: [],
    // Приглашения в приложение (Edge Function api/invite): { code, client_id, sent }.
    client_invites: [],
    // Только для мини-аппа клиента (content.js).
    info_blocks: [],
    busy_slots: [],
    // Роль мастера выдана руками (schema.sql); строки заводит api/auth
    // при первом входе, приложение их только читает.
    profiles: [profileRow(MASTER, "master"), profileRow(CLIENT, "user")],
  };
}

/** services_total() из schema.sql: снимок и суммы по прайсу, в порядке прайса. */
function servicesTotal(services = [], ids) {
  const picked = services.filter((s) => ids.includes(s.id)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  return {
    services: picked.map((s) => ({ id: s.id, name: s.name, duration: s.duration, price: s.price })),
    service_id: picked[0]?.id ?? null,
    duration: picked.reduce((n, s) => n + s.duration, 0),
    price: picked.reduce((n, s) => n + s.price, 0),
    service_name: picked.map((s) => s.name).join(" + "),
  };
}

/** Строка bookings — как её вернул бы select * (поля, которые читают кабинет и RPC). */
export function bookingRow(id, fields) {
  return {
    id,
    day: fields.day,
    start_min: fields.start_min ?? 600,
    duration: fields.duration ?? 90,
    price: fields.price ?? 60,
    service_id: fields.service_id ?? "manicure",
    service_name: fields.service_name || "Маникюр",
    // Снимок услуг записи (bookings.services); по умолчанию — её одна услуга.
    services: fields.services ?? [
      {
        id: fields.service_id ?? "manicure",
        name: fields.service_name || "Маникюр",
        duration: fields.duration ?? 90,
        price: fields.price ?? 60,
      },
    ],
    client_id: fields.client_id ?? null,
    client_name: fields.client_name ?? "Анна",
    client_username: fields.client_username ?? "",
    comment: "",
    status: fields.status ?? "new",
    source: fields.source ?? "client",
    user_id: fields.user_id ?? null,
    request_key: fields.request_key ?? null,
    cancelled_by: fields.cancelled_by ?? "",
    cancel_seen: fields.cancel_seen ?? false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

/** Строка client_stats для клиента без визитов — как её отдал бы view. */
export function clientRow(id, fields) {
  return {
    id,
    name: fields.name ?? "",
    telegram_username: fields.telegram_username ?? "",
    phone: fields.phone ?? "",
    channel: fields.channel ?? "",
    created_at: new Date().toISOString(),
    // Привязка к аккаунту мини-аппа (см. client_stats в schema.sql).
    in_app: fields.in_app ?? false,
    app_match: fields.app_match ?? false,
    invite_status: fields.invite_status ?? null,
    visit_count: 0,
    last_visit_at: null,
    favorite_service_id: null,
    favorite_service_name: null,
  };
}

/**
 * Ставит подделку на страницу. Возвращает живое состояние:
 *  - tables    — «база», её можно досеять до page.goto;
 *  - inserts   — каждая вставка в /rest/v1 ({ table, body, headers });
 *  - changes   — каждый PATCH/DELETE ({ method, table, id, body });
 *  - rpcs      — каждый вызов /rest/v1/rpc ({ name, body });
 *  - users     — аккаунты ({ id, telegramId, firstName, username }), сюда же
 *    api/auth дописывает новых;
 *  - authCalls — тела каждого вызова api/auth;
 *  - consents  — согласия на обработку ПДн ("<telegram id>:<редакция>"), как
 *    public.consents; MASTER и CLIENT уже согласились, новые — нет;
 *  - logouts   — каждый /auth/v1/logout ({ scope, sid });
 *  - sessions  — выданные сессии (sid → user id); logout удаляет свою;
 *  - failBookingInsert — текст отказа guard_client_booking для вставки заявки
 *    (null — вставка проходит);
 *  - loseBookingInsertResponse — вставка заявки сохраняет строку, но ответ
 *    обрывается (как потерянный ответ / таймаут на стороне клиента);
 *  - failAnalytics — текст отказа api/analytics (500; null — считает);
 *  - otherSalon — Telegram id, чей аккаунт принадлежит другому салону:
 *    api/auth отвечает 403 other_salon, как настоящая;
 *  - unhandled — запросы, которых подделка не знает (тест обязан упасть).
 */
export async function installFakeSupabase(page) {
  const state = {
    tables: seed(),
    users: [{ ...MASTER }, { ...CLIENT }],
    authCalls: [],
    consents: new Set([MASTER, CLIENT].map((u) => `${u.telegramId}:${POLICY_VERSION}`)),
    logouts: [],
    sessions: new Map(),
    inserts: [],
    changes: [],
    rpcs: [],
    failBookingInsert: null,
    loseBookingInsertResponse: false,
    failAnalytics: null,
    owners: new Set([OWNER.telegramId]),
    ownerRows: ownerRows(),
    // Боты салонов, как их видит настоящая (без токенов): main — уже в
    // Vault и настроен, beta — ещё в старом секрете SALON_BOTS, у gamma
    // ботов нет.
    ownerBots: {
      main: {
        client: true,
        cabinet: true,
        webhook: true,
        source: "vault",
        clientUsername: "main_book_bot",
        cabinetUsername: "main_cab_bot",
        setupOk: true,
        setupError: "",
      },
      beta: { client: true, cabinet: false, webhook: true, source: "env" },
    },
    // Открытые ссылки для мастера по id салона; ownerSetupFails — настройка
    // ботов в Telegram «не удаётся».
    ownerLinks: {},
    ownerSetupFails: false,
    ownerActions: [],
    failOwner: null,
    failOwnerAction: null,
    ownerOverviewDelay: 0,
    otherSalon: new Set(),
    unhandled: [],
    nextId: 100,
  };

  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith(SUPABASE_URL)) return handle(route, state);
    if (new URL(url).hostname === "localhost") return route.continue();
    return route.abort();
  });

  return state;
}

function claims(req) {
  const token = (req.headers()["authorization"] ?? "").replace(/^Bearer /, "");
  try {
    return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
  } catch {
    return {};
  }
}

/** id вошедшего из Authorization: Bearer <fakeJwt>, или null (anon-ключ). */
const requester = (req) => claims(req).sub ?? null;

async function handle(route, state) {
  const req = route.request();
  const url = new URL(req.url());
  const method = req.method();

  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    // «*» не покрывает Authorization — отвечаем тем, что спросили.
    "access-control-allow-headers":
      req.headers()["access-control-request-headers"] ?? "authorization,apikey,content-type",
    // Без этого supabase-js не прочтёт count, и selectAll (store.js)
    // будет листать страницы до пустой.
    "access-control-expose-headers": "content-range",
  };
  const json = (status, body, extra = {}) =>
    route.fulfill({
      status,
      headers: { ...cors, "content-type": "application/json", ...extra },
      body: JSON.stringify(body),
    });

  if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  const forbidden = () =>
    json(403, { code: "42501", message: "Нет доступа к этой записи", details: null, hint: null });

  // ─── Вход через Telegram (supabase/functions/api/auth.ts) ─────
  //  Как настоящая функция: из тела берутся initData, consent и salon (slug
  //  салона, салоны здесь не различаются), аккаунт ищется по telegram id,
  //  новому — роль 'user'. "e2e:expired" — подпись верна, но данные
  //  устарели; любое другое — неверные данные.
  if (url.pathname === "/functions/v1/api/auth" && method === "POST") {
    const body = req.postDataJSON() ?? {};
    state.authCalls.push(body);
    if (body.initData === "e2e:expired") return json(401, { error: "expired" });
    const tgId = Number(/^e2e:(\d+)$/.exec(body.initData ?? "")?.[1]);
    if (!tgId) return json(401, { error: "invalid_init_data" });
    // Аккаунт другого салона — до согласия, как в настоящей функции.
    if (state.otherSalon.has(tgId)) return json(403, { error: "other_salon" });

    // Согласие на ПДн — до аккаунта, как в настоящей функции.
    const consentKey = `${tgId}:${POLICY_VERSION}`;
    if (body.consent === POLICY_VERSION) state.consents.add(consentKey);
    else if (!state.consents.has(consentKey)) {
      return json(403, { error: "consent_required", version: POLICY_VERSION });
    }

    let user = state.users.find((u) => u.telegramId === tgId);
    if (!user) {
      const n = String(state.nextId++).padStart(12, "0");
      user = { id: `00000000-0000-4000-8000-${n}`, telegramId: tgId, firstName: "Новый", username: "" };
      state.users.push(user);
      state.tables.profiles.push(profileRow(user, "user"));
    }
    const sid = `s${state.nextId++}`;
    state.sessions.set(sid, user.id);
    return json(200, sessionFor(user, sid));
  }

  // ─── Auth ───────────────────────────────────────────────────────
  if (url.pathname === "/auth/v1/user" && method === "GET") {
    const user = state.users.find((u) => u.id === requester(req));
    return user ? json(200, authUser(user)) : json(401, { code: 401, msg: "invalid JWT" });
  }
  if (url.pathname === "/auth/v1/token" && method === "POST") {
    const body = req.postDataJSON() ?? {};
    const sid = /^e2e-refresh-(.+)$/.exec(body.refresh_token ?? "")?.[1];
    const user = sid && state.users.find((u) => u.id === state.sessions.get(sid));
    if (url.searchParams.get("grant_type") !== "refresh_token" || !user) {
      return json(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
    }
    return json(200, { ...sessionFor(user, sid), user: authUser(user) });
  }
  if (url.pathname === "/auth/v1/logout" && method === "POST") {
    const sid = claims(req).session_id;
    state.logouts.push({ scope: url.searchParams.get("scope"), sid });
    state.sessions.delete(sid);
    return route.fulfill({ status: 204, headers: cors });
  }

  // ─── PostgREST ──────────────────────────────────────────────────
  const table = url.pathname.match(/^\/rest\/v1\/([a-z_]+)$/)?.[1];
  const rows = table && state.tables[table];
  const wantsObject = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");

  // profiles: только чтение своей строки (.eq("id", …)), как RLS
  // profiles_select_own. Записи в profiles приложение не делает — любая
  // попытка уйдёт в unhandled и уронит тест.
  if (table === "profiles" && method === "GET") {
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    return json(200, rows.filter((p) => p.id === id && p.id === requester(req)));
  }

  // bookings — как RLS: мастер видит все строки, клиент — только свои
  // (bookings_select_own, user_id = auth.uid()).
  if (table === "bookings" && method === "GET" && requester(req) !== MASTER.id) {
    const uid = requester(req);
    const key = url.searchParams.get("request_key")?.replace(/^eq\./, "");
    const own = uid ? rows.filter((b) => b.user_id === uid && (!key || b.request_key === key)) : [];
    return json(200, wantsObject ? (own[0] ?? null) : own);
  }

  // services — как order by sort, id в store.js и content.js: тест порядка
  // после перезагрузки видит то, что сохранил кабинет.
  if (table === "services" && method === "GET") {
    const sorted = [...rows].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id.localeCompare(b.id));
    return json(200, sorted, { "content-range": `0-${sorted.length - 1}/${sorted.length}` });
  }

  if (rows && method === "GET") {
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? rows.length);
    const page = rows.slice(offset, offset + limit);
    if (wantsObject) return json(200, page[0] ?? null);
    const range = page.length ? `${offset}-${offset + page.length - 1}` : "*";
    return json(200, page, { "content-range": `${range}/${rows.length}` });
  }

  if (table === "clients" && method === "POST") {
    const body = req.postDataJSON();
    state.inserts.push({ table, body, headers: req.headers() });
    // Уникальный индекс clients_username_uq (schema.sql): непустой телеграм — один на клиента.
    const taken =
      body.telegram_username &&
      state.tables.client_stats.some((c) => c.telegram_username === body.telegram_username);
    if (taken) {
      return json(409, {
        code: "23505",
        message: 'duplicate key value violates unique constraint "clients_username_uq"',
        details: `Key (telegram_username)=(${body.telegram_username}) already exists.`,
        hint: null,
      });
    }
    const id = state.nextId++;
    // Клиент без визитов — сверху, как в порядке, которым читает store.js.
    state.tables.client_stats.unshift(clientRow(id, body));
    return json(201, wantsObject ? { id } : [{ id }]);
  }

  // Заявка клиента из мини-аппа (createBooking) — .select().single(),
  // в ответ строка целиком.
  if (table === "bookings" && method === "POST") {
    const body = req.postDataJSON();
    state.inserts.push({ table, body, headers: req.headers() });
    if (state.failBookingInsert) {
      return json(400, { code: "P0001", message: state.failBookingInsert, details: null, hint: null });
    }
    // Уникальный индекс bookings_user_request_uq (schema.sql): повтор той же
    // заявки (тот же request_key у того же аккаунта) второй строки не создаёт.
    if (
      body.request_key &&
      rows.some((b) => b.user_id === requester(req) && b.request_key === body.request_key)
    ) {
      return json(409, {
        code: "23505",
        message: 'duplicate key value violates unique constraint "bookings_user_request_uq"',
        details: null,
        hint: null,
      });
    }
    // Как guard_client_booking(): услуги — по присланным id (services, или
    // один service_id), длительность, цена и подпись — их сумма из
    // services, в порядке прайса; имя и юзернейм — из профиля, не от
    // клиента; user_id — вошедший.
    const ids = body.services?.length ? body.services.map((s) => s.id) : [body.service_id];
    const picked = (state.tables.services ?? [])
      .filter((s) => ids.includes(s.id))
      .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
    const prof = state.tables.profiles.find((p) => p.id === requester(req));
    const guarded = {
      ...(picked.length
        ? {
            services: picked.map((s) => ({ id: s.id, name: s.name, duration: s.duration, price: s.price })),
            service_id: picked[0].id,
            duration: picked.reduce((n, s) => n + s.duration, 0),
            price: picked.reduce((n, s) => n + s.price, 0),
            service_name: picked.map((s) => s.name).join(" + "),
          }
        : {}),
      client_name: prof?.first_name ?? "",
      client_username: prof?.telegram_username ?? "",
    };
    const row = bookingRow(state.nextId++, { ...body, ...guarded, user_id: requester(req) });
    rows.push(row);
    // Строка сохранена, а ответ до клиента не дошёл (сеть, таймаут).
    if (state.loseBookingInsertResponse) return route.abort("failed");
    return json(201, wantsObject ? row : [row]);
  }

  // update/delete из кабинета: всегда .eq("id", …).
  const eqId = Number(url.searchParams.get("id")?.replace(/^eq\./, ""));
  if (table === "bookings" && (method === "PATCH" || method === "DELETE") && eqId) {
    const body = method === "PATCH" ? req.postDataJSON() : null;
    state.changes.push({ method, table, id: eqId, body });
    const i = rows.findIndex((b) => b.id === eqId);
    if (i >= 0) {
      if (method === "PATCH") rows[i] = { ...rows[i], ...body };
      else rows.splice(i, 1);
    }
    return route.fulfill({ status: 204, headers: cors });
  }

  // ─── RPC мини-аппа (schema.sql) ─────────────────────────────────
  const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)?.[1];
  const bookings = state.tables.bookings;
  if (rpc === "cancel_own_booking" && method === "POST") {
    const body = req.postDataJSON();
    state.rpcs.push({ name: rpc, body });
    const b = bookings.find((x) => x.id === body.p_id);
    // Чужая или несуществующая — 42501 (403), как в schema.sql.
    if (!b || b.user_id !== requester(req)) return forbidden();
    const open = b.status === "new" || b.status === "ok";
    if (open) Object.assign(b, { status: "cancelled", cancelled_by: "client", cancel_seen: false });
    return json(200, open);
  }
  if (rpc === "reschedule_own_booking" && method === "POST") {
    const body = req.postDataJSON();
    state.rpcs.push({ name: rpc, body });
    const b = bookings.find((x) => x.id === body.p_id);
    if (!b || b.user_id !== requester(req)) return forbidden();
    Object.assign(b, { day: body.p_day, start_min: body.p_start_min, status: "new", cancelled_by: "" });
    return json(200, wantsObject ? b : [b]);
  }

  // set_reminders — одна колонка своей строки profiles; анониму — 401.
  if (rpc === "set_reminders" && method === "POST") {
    const body = req.postDataJSON();
    state.rpcs.push({ name: rpc, body });
    const prof = state.tables.profiles.find((p) => p.id === requester(req));
    if (!prof) return json(401, { code: "42501", message: "Войдите через Telegram" });
    prof.reminders = body.p_enabled !== false;
    return json(200, prof.reminders);
  }

  // settings из кабинета: одна строка салона (фильтр salon_id=not.is.null,
  // остальное отсекает RLS); пишет только мастер.
  if (table === "settings" && method === "PATCH") {
    if (requester(req) !== MASTER.id) return forbidden();
    const body = req.postDataJSON();
    state.changes.push({ method, table, id: 1, body });
    Object.assign(rows[0], body);
    return route.fulfill({ status: 204, headers: cors });
  }

  // services из кабинета (ServicesSection): insert, update и delete
  // .eq("id", …); пишет только мастер.
  if (table === "services" && ["POST", "PATCH", "DELETE"].includes(method)) {
    if (requester(req) !== MASTER.id) return forbidden();
    if (method === "POST") {
      const body = req.postDataJSON();
      state.inserts.push({ table, body, headers: req.headers() });
      rows.push({ active: true, ...body });
      return json(201, []);
    }
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    const body = method === "PATCH" ? req.postDataJSON() : null;
    state.changes.push({ method, table, id, body });
    const i = rows.findIndex((s) => s.id === id);
    if (i >= 0) {
      if (method === "PATCH") rows[i] = { ...rows[i], ...body };
      else rows.splice(i, 1);
    }
    return route.fulfill({ status: 204, headers: cors });
  }

  // days_open из кабинета: upsert по day (openDayOnce) и delete .eq("day", …)
  // (closeDayOnce); пишет только мастер, как политики schema.sql.
  if (table === "days_open" && (method === "POST" || method === "DELETE")) {
    if (requester(req) !== MASTER.id) return forbidden();
    if (method === "POST") {
      const body = req.postDataJSON();
      state.inserts.push({ table, body, headers: req.headers() });
      const i = rows.findIndex((r) => r.day === body.day);
      if (i >= 0) rows[i] = body;
      else rows.push(body);
      return json(201, []);
    }
    const day = url.searchParams.get("day")?.replace(/^eq\./, "");
    state.changes.push({ method, table, id: day, body: null });
    const i = rows.findIndex((r) => r.day === day);
    if (i >= 0) rows.splice(i, 1);
    return route.fulfill({ status: 204, headers: cors });
  }

  // ─── «Пригласить в приложение» (Edge Function api/invite) ────
  //  Как настоящая: код в базу (create_client_invite), и если клиент уже в
  //  приложении (app_match) — «бот написал ему сам», sent: true; иначе
  //  sent: false, кабинет откроет чат со ссылкой на бота. Кнопки в боте —
  //  e2e/integration/client-invites.spec.js.
  if (url.pathname === "/functions/v1/api/invite" && method === "POST") {
    if (requester(req) !== MASTER.id) return json(403, { error: "Нет доступа" });
    const body = req.postDataJSON();
    state.rpcs.push({ name: "api/invite", body });
    const card = state.tables.client_stats.find((c) => c.id === body.client_id);
    if (card.in_app) return json(400, { error: "Клиент уже в приложении" });
    if (!card.telegram_username) {
      return json(400, { error: "Укажите Telegram клиента — приглашение уходит ему в чат" });
    }
    const code = String(state.nextId++).padStart(32, "0");
    const sent = card.app_match === true;
    state.tables.client_invites.push({ code, client_id: card.id, sent });
    card.invite_status = "pending";
    return json(200, { code, sent });
  }

  // ─── Уведомление мастеру о новой заявке (Edge Function api/master-notify) ─
  //  Как настоящая: только своя строка (иначе 404) и только свежая заявка
  //  клиента; «бот написал» — sent: true. Сам текст и Bot API —
  //  e2e/integration/master-notify.spec.js.
  if (url.pathname === "/functions/v1/api/master-notify" && method === "POST") {
    const body = req.postDataJSON() ?? {};
    state.rpcs.push({ name: "api/master-notify", body });
    const b = bookings.find((x) => x.id === body.booking_id && x.user_id === requester(req));
    if (!b) return json(404, { error: "not_found" });
    return json(200, { sent: b.status === "new" && b.source === "client" });
  }

  // ─── Консоль владельцев (Edge Function api/owner) ─────────────
  //  Как настоящая: только initData, владелец — из state.owners (у
  //  настоящей — таблица public.owners), отчёт — тот же ownerReport
  //  (_shared/owner.js) по state.ownerRows (строки owner_overview()).
  //  "e2e:expired" — устаревший вход; failOwner — код отказа (500).
  if (url.pathname === "/functions/v1/api/owner" && method === "POST") {
    const body = req.postDataJSON() ?? {};
    state.rpcs.push({ name: "api/owner", body });
    if (body.initData === "e2e:expired") return json(401, { error: "expired" });
    const tgId = Number(/^e2e:(\d+)$/.exec(body.initData ?? "")?.[1]);
    if (!tgId) return json(401, { error: "invalid_init_data" });
    if (!state.owners.has(tgId)) return json(403, { error: "forbidden" });
    if (state.failOwner) return json(500, { error: state.failOwner });

    // Действия — те же правила, что owner_* в schema.sql, над state.ownerRows.
    const a = parseOwnerAction(body);
    if (!a.ok) return json(400, { error: "bad_request", field: a.field });
    let result = null;
    if (a.action !== "overview") {
      if (state.failOwnerAction) return json(409, { error: state.failOwnerAction });
      const rows = state.ownerRows;
      const row = rows.find((r) => r.salon_id === a.salonId);
      const setupResult = () =>
        state.ownerSetupFails
          ? { setupOk: false, setupError: "setWebhook: 400 Bad Request: bad webhook" }
          : { setupOk: true, setupError: "" };
      if (a.action === "import_env_bots") {
        const imported = [];
        for (const r of rows) {
          const b = state.ownerBots[r.slug];
          if (b?.client && b.source !== "vault") {
            Object.assign(b, { source: "vault", clientUsername: `${r.slug}_book_bot`, setupOk: null, setupError: "" });
            imported.push(r.slug);
          }
        }
        result = { action: a.action, imported, failed: [] };
      } else if (a.action === "create") {
        if (rows.some((r) => r.slug === a.slug)) return json(409, { error: "slug_taken" });
        const id = Math.max(0, ...rows.map((r) => r.salon_id)) + 1;
        rows.push({
          salon_id: id,
          slug: a.slug,
          created_at: new Date().toISOString(),
          master_name: a.masterName,
          master_username: "",
          masters: [],
          client_count: 0,
          last_booking_at: null,
          months: [],
          disabled_at: null,
          master_expected: a.masterTelegramId !== null,
          master_joined: false,
        });
        result = { action: a.action, salonId: id };
      } else {
        if (!row) return json(404, { error: "not_found" });
        const bots = state.ownerBots[row.slug];
        if (a.action === "set_master") {
          row.master_expected = a.masterTelegramId !== null;
        } else if (a.action === "set_bots") {
          // Telegram не принял токен — у подделки это «:bad…» после id.
          if (/:bad/.test(a.client)) return json(400, { error: "bad_token", field: "client" });
          if (/:bad/.test(a.cabinet)) return json(400, { error: "bad_token", field: "cabinet" });
          // Бот другого салона — тот же id, что у бота main (111111).
          const taken = (t) => t && row.slug !== "main" && t.startsWith("111111:");
          if (taken(a.client) || taken(a.cabinet)) return json(409, { error: "bot_taken" });
          state.ownerBots[row.slug] = {
            client: true,
            cabinet: Boolean(a.cabinet),
            webhook: true,
            source: "vault",
            clientUsername: `${row.slug}_book_bot`,
            cabinetUsername: a.cabinet ? `${row.slug}_cab_bot` : "",
            ...setupResult(),
          };
          result = { action: a.action, salonId: a.salonId, setup: state.ownerSetupFails ? "partial" : "ok" };
        } else if (a.action === "sync_bots") {
          if (!bots?.client) return json(409, { error: "no_bots" });
          Object.assign(bots, setupResult());
        } else if (a.action === "master_link") {
          if (!bots?.client) return json(409, { error: "no_bots" });
          const code = randomUUID().replace(/-/g, "");
          state.ownerLinks[row.salon_id] = {
            url: `https://t.me/${bots.clientUsername || `${row.slug}_book_bot`}?start=m_${code}`,
            expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
          };
        } else if (a.action === "disable") {
          row.disabled_at ??= new Date().toISOString();
        } else if (a.action === "enable") {
          row.disabled_at = null;
        } else if (a.action === "purge") {
          if (row.salon_id === 1) return json(403, { error: "protected" });
          if (!row.disabled_at) return json(409, { error: "not_disabled" });
          if (row.slug !== a.slug) return json(400, { error: "slug_mismatch" });
          state.ownerRows = rows.filter((r) => r !== row);
        }
        result ??= { action: a.action, salonId: a.salonId };
      }
      state.ownerActions.push({ telegramId: tgId, ...a });
    }
    // Медленная сводка (гонка «Обновить» и действия): отчёт — по строкам на
    // момент запроса, ответ — через ownerOverviewDelay мс.
    const rowsNow = structuredClone(state.ownerRows);
    if (a.action === "overview" && state.ownerOverviewDelay) {
      await new Promise((r) => setTimeout(r, state.ownerOverviewDelay));
    }
    const report = ownerReport({
      rows: rowsNow,
      now: { day: localDay(), min: 600 },
      bots: (slug) => state.ownerBots[slug],
      links: (id) => state.ownerLinks[id],
      // Старый секрет SALON_BOTS — только боты не из Vault.
      botSlugs: Object.keys(state.ownerBots).filter((s) => state.ownerBots[s].source !== "vault"),
    });
    return json(200, result ? { ...report, result } : report);
  }

  // ─── «Аналитика» кабинета (Edge Function api/analytics) ─────────
  //  Тот же расчёт, что у настоящей (_shared/analytics.js), по таблицам
  //  подделки. «Сейчас» — часы этой машины, как и dayKey в тестах (у
  //  настоящей — Asia/Tbilisi). failAnalytics — текст отказа (500).
  if (url.pathname === "/functions/v1/api/analytics" && method === "POST") {
    const body = req.postDataJSON() ?? {};
    state.rpcs.push({ name: "api/analytics", body });
    if (requester(req) !== MASTER.id) return json(403, { error: "Нет доступа" });
    if (state.failAnalytics) return json(500, { error: state.failAnalytics });
    const range = parseRange(body);
    if (!range) return json(400, { error: "bad_request" });
    return json(
      200,
      analyticsReport({
        bookings: state.tables.bookings,
        clients: state.tables.client_stats,
        ...range,
        now: new Date(),
      })
    );
  }

  // ─── RPC кабинета (schema.sql) — без перепроверок времени ───────
  if (rpc === "approve_booking" && method === "POST") {
    const body = req.postDataJSON();
    state.rpcs.push({ name: rpc, body });
    const b = bookings.find((x) => x.id === body.p_id);
    if (b) b.status = "ok";
    return json(200, null);
  }
  // Свободные старты — грубее настоящей free_slots(): вся сетка рабочих
  // часов (HOURS) под сумму длительностей, без учёта занятости. Не все
  // услуги нашлись — пусто, как у сервера.
  if (rpc === "free_slots" && method === "POST") {
    const body = req.postDataJSON();
    state.rpcs.push({ name: rpc, body });
    const found = (state.tables.services ?? []).filter((s) => body.p_service_ids.includes(s.id));
    if (found.length !== body.p_service_ids.length) return json(200, []);
    const dur = found.reduce((n, s) => n + s.duration, 0);
    const [open, close] = [HOURS.from, HOURS.to].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
    const out = [];
    for (let m = open; m + dur <= close; m += 30) out.push({ start_min: m });
    return json(200, out);
  }
  // Счётчики шага «Выберите день» — ровно p_days дней от p_from, у
  // каждого одно окошко: выходные лист всё равно гасит сам.
  if (rpc === "free_slot_counts" && method === "POST") {
    const body = req.postDataJSON();
    state.rpcs.push({ name: rpc, body });
    const out = [];
    for (let i = 0; i < body.p_days; i++) {
      const d = new Date(`${body.p_from}T12:00:00`);
      d.setDate(d.getDate() + i);
      const p = (n) => String(n).padStart(2, "0");
      out.push({ day: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, free_count: 1 });
    }
    return json(200, out);
  }
  // Цена — как у настоящих: p_price, если пришла; иначе у правки с тем же
  // набором услуг — прежняя, у другого набора и у новой записи — по прайсу.
  if (rpc === "create_master_booking" && method === "POST") {
    const body = req.postDataJSON();
    state.rpcs.push({ name: rpc, body });
    const total = servicesTotal(state.tables.services, body.p_service_ids);
    const card = state.tables.client_stats.find((c) => c.id === body.p_client_id);
    const row = bookingRow(state.nextId++, {
      ...total,
      price: body.p_price ?? total.price,
      day: body.p_day,
      start_min: body.p_start_min,
      client_id: card?.id ?? null,
      client_name: card?.name ?? body.p_new_name,
      status: "ok",
      source: "master",
    });
    bookings.push(row);
    return json(200, row.id);
  }
  if (rpc === "update_master_booking" && method === "POST") {
    const body = req.postDataJSON();
    state.rpcs.push({ name: rpc, body });
    const b = bookings.find((x) => x.id === body.p_id);
    if (b) {
      const sorted = (list) => [...list].sort().join(",");
      const same = sorted(b.services.map((s) => s.id)) === sorted(body.p_service_ids);
      const total = same ? null : servicesTotal(state.tables.services, body.p_service_ids);
      Object.assign(b, total ?? {}, {
        status: "ok",
        day: body.p_day,
        start_min: body.p_start_min,
        comment: body.p_comment,
        price: body.p_price ?? (total ? total.price : b.price),
      });
    }
    return json(200, null);
  }

  state.unhandled.push(`${method} ${url.pathname}${url.search}`);
  return json(501, { message: `e2e: fake Supabase does not handle ${method} ${url.pathname}` });
}
