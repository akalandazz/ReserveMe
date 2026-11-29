import { expect, test } from "@playwright/test";
import {
  CABINET_BOT,
  CLIENT_BOT,
  ENABLED,
  LOCAL_ONLY,
  admin,
  api,
  rpc,
  seedBookings,
  signIn,
  signInitData,
  tgUser,
  wipeBookings,
} from "./support.js";

// Консоль владельцев мини-аппа — настоящий маршрут api/owner
// (supabase/functions/api/owner.ts) и owner_overview() из schema.sql.
// Пускает только initData бота консоли (OWNER_BOT_TOKEN — ненастоящий, в
// supabase/config.toml) от Telegram id из public.owners (строку заводит
// beforeAll). Мастер, клиент, чужой бот — нет. Видит все салоны, но только
// счётчики.

test.skip(!ENABLED, "нет SUPABASE_IT_* — локальный Supabase не поднят (см. support.js)");
test.skip(ENABLED && !LOCAL_ONLY, "SUPABASE_IT_URL должен указывать на локальный стек");

// Тот же, что в supabase/config.toml → [edge_runtime.secrets].
const OWNER_BOT = "555555:local-test-owner-bot";
// Владелец — строка public.owners (beforeAll).
const OWNER = { id: 7000001, first_name: "Владелец", username: "owner_it" };

const BETA = { id: 2, slug: "beta" };
const BETA_CABINET_BOT = "444444:local-test-beta-cabinet-bot";
const UPSERT = { prefer: "resolution=merge-duplicates,return=minimal" };
const SECRET_NAME = "Секретная Клиентка";
const SECRET_COMMENT = "приду с собакой";

const owner = (initData) => api("/functions/v1/api/owner", { method: "POST", body: { initData } });

/** Месяц по Тбилиси: { cur: 'ГГГГ-ММ', prev: 'ГГГГ-ММ' }. */
function tbilisiMonths() {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tbilisi" }).format(new Date());
  const [y, m] = day.split("-").map(Number);
  const p = new Date(Date.UTC(y, m - 2, 1));
  const pad = (n) => String(n).padStart(2, "0");
  return { cur: `${y}-${pad(m)}`, prev: `${p.getUTCFullYear()}-${pad(p.getUTCMonth() + 1)}` };
}

let M2; // мастер салона beta

test.beforeAll(async () => {
  if (!ENABLED || !LOCAL_ONLY) return;
  await wipeBookings();

  const setup = async (path, body) => {
    const res = await admin(path, { method: "POST", headers: UPSERT, body });
    expect([200, 201], `${path}: ${JSON.stringify(res.data)}`).toContain(res.status);
  };
  await setup("/rest/v1/owners", { telegram_id: OWNER.id, note: "integration" });
  await setup("/rest/v1/salons", [BETA]);
  const one = (await admin("/rest/v1/settings?salon_id=eq.1&select=working_hours,time_of_day")).data[0];
  await setup("/rest/v1/settings", { salon_id: BETA.id, master_name: "Бета", reminder_hours: 24, ...one });
  await setup("/rest/v1/services", { salon_id: BETA.id, id: "manicure", name: "Маникюр беты", price: 777, duration: 60 });

  // Логин — без Telegram id (tgUser вписывает id в username): ниже проверяем,
  // что id мастеров не уходит наружу, а логин консоль показывает законно.
  const u = { ...tgUser("OwnerBetaMaster"), username: `obm_${Math.random().toString(36).slice(2, 8)}` };
  await signIn(u, { token: BETA_CABINET_BOT, salon: BETA.slug });
  await admin(`/rest/v1/profiles?telegram_id=eq.${u.id}`, { method: "PATCH", body: { role: "master" } });
  M2 = await signIn(u, { token: BETA_CABINET_BOT, salon: BETA.slug });

  // Строки — от service role, мимо триггеров заявки клиента (seedBookings).
  const { cur, prev } = tbilisiMonths();
  const b = (salon_id, day, fields = {}) => ({
    salon_id,
    day,
    start_min: 600,
    duration: 30,
    price: 100,
    service_id: "manicure",
    service_name: "Маникюр",
    status: "ok",
    source: "master",
    ...fields,
  });
  const res = await seedBookings([
      // Салон 1: в прошлом месяце 3 визита и отмена клиента; в этом — 1 заявка клиента.
      b(1, `${prev}-10`),
      b(1, `${prev}-11`),
      b(1, `${prev}-12`, { source: "client", client_name: SECRET_NAME, comment: SECRET_COMMENT }),
      b(1, `${prev}-13`, { status: "cancelled", cancelled_by: "client", source: "client" }),
      b(1, `${cur}-01`, { status: "new", source: "client" }),
      // Салон beta: в этом месяце 2 записи и отмена мастера.
      b(BETA.id, `${cur}-01`),
      b(BETA.id, `${cur}-01`, { start_min: 720 }),
      b(BETA.id, `${cur}-01`, { start_min: 840, status: "cancelled", cancelled_by: "master" }),
      // Старше окна в 12 месяцев — не в счёт.
      b(BETA.id, "2019-05-05"),
  ]);
  expect(res.status, JSON.stringify(res.data)).toBe(201);
});

test.describe("кто может открыть консоль", () => {
  test("владелец с initData бота консоли — 200", async () => {
    const res = await owner(signInitData(OWNER, { token: OWNER_BOT }));
    expect(res.status, JSON.stringify(res.data)).toBe(200);
  });

  test("не владелец, хоть и через бот консоли — 403", async () => {
    const res = await owner(signInitData(tgUser("Stranger"), { token: OWNER_BOT }));
    expect(res.status).toBe(403);
    expect(res.data).toEqual({ error: "forbidden" });
  });

  test("мастер — 403 через бот консоли, 401 через свой бот", async () => {
    expect((await owner(signInitData(M2.tg, { token: OWNER_BOT }))).status).toBe(403);
    expect((await owner(signInitData(M2.tg, { token: BETA_CABINET_BOT }))).status).toBe(401);
  });

  test("id владельца, но подписано ботом салона — 401", async () => {
    for (const token of [CLIENT_BOT, CABINET_BOT]) {
      const res = await owner(signInitData(OWNER, { token }));
      expect(res.status).toBe(401);
      expect(res.data).toEqual({ error: "invalid_init_data" });
    }
  });

  test("устаревший, пустой и битый initData — 401", async () => {
    const old = Math.floor(Date.now() / 1000) - 2 * 86400;
    expect((await owner(signInitData(OWNER, { token: OWNER_BOT, authDate: old }))).data).toEqual({ error: "expired" });
    expect((await owner("")).status).toBe(401);
    expect((await owner("hash=00&user=1")).status).toBe(401);
    const res = await api("/functions/v1/api/owner", { method: "POST", body: "не json" });
    expect(res.status).toBe(401);
  });

  test("убрали из public.owners — сразу 403, вернули — снова 200", async () => {
    const initData = signInitData(OWNER, { token: OWNER_BOT });
    await admin(`/rest/v1/owners?telegram_id=eq.${OWNER.id}`, { method: "DELETE" });
    try {
      expect((await owner(initData)).status).toBe(403);
    } finally {
      await admin("/rest/v1/owners", { method: "POST", headers: UPSERT, body: { telegram_id: OWNER.id } });
    }
    expect((await owner(initData)).status).toBe(200);
  });

  test("public.owners не читают и не пишут ни клиент, ни мастер, ни anon", async () => {
    // Прав на таблицу нет вовсе (revoke all) — не пустой ответ, а отказ.
    for (const [who, token] of [
      ["anon", undefined],
      ["master", M2.token],
    ]) {
      const read = await api("/rest/v1/owners?select=telegram_id", { token });
      expect([401, 403], `read as ${who}: ${JSON.stringify(read.data)}`).toContain(read.status);
      const write = await api("/rest/v1/owners", { method: "POST", token, body: { telegram_id: M2.tg.id } });
      expect([401, 403], `write as ${who}`).toContain(write.status);
    }
  });

  test("owner_overview() напрямую — только service role", async () => {
    expect((await rpc("owner_overview", {})).status).not.toBe(200);
    expect((await rpc("owner_overview", {}, M2.token)).status).not.toBe(200);
    expect((await admin("/rest/v1/rpc/owner_overview", { method: "POST", body: {} })).status).toBe(200);
  });
});

test("все салоны: записи по месяцам, отмены не в счёт, без данных клиентов", async () => {
  const res = await owner(signInitData(OWNER, { token: OWNER_BOT }));
  expect(res.status, JSON.stringify(res.data)).toBe(200);
  const { cur, prev } = tbilisiMonths();
  expect(res.data.months).toHaveLength(12);
  expect(res.data.months.at(-1)).toBe(cur);

  const main = res.data.salons.find((s) => s.slug === "main");
  const beta = res.data.salons.find((s) => s.slug === BETA.slug);
  expect(main).toBeTruthy();
  expect(beta).toMatchObject({ name: "Бета", thisMonth: 2, lastMonth: 0, yearTotal: 2 });
  expect(beta.masters.map((m) => m.username)).toContain(M2.tg.username);
  expect(beta.months.at(-1)).toMatchObject({ total: 3, confirmed: 2, cancelledMaster: 1, bookings: 2, fromMaster: 3 });

  expect(main).toMatchObject({ thisMonth: 1, lastMonth: 3, delta: -67 });
  expect(main.months.find((m) => m.month === prev)).toMatchObject({
    total: 4,
    visits: 3,
    confirmed: 3,
    cancelledClient: 1,
    fromClient: 2,
    bookings: 3,
  });
  expect(main.months.at(-1)).toMatchObject({ pending: 1, fromClient: 1 });

  const text = JSON.stringify(res.data);
  expect(text).not.toContain(SECRET_NAME);
  expect(text).not.toContain(SECRET_COMMENT);
  expect(text).not.toContain(String(M2.tg.id)); // Telegram id мастеров наружу не уходят
});
