import { randomInt } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ENABLED, IT, LOCAL_ONLY, POLICY_VERSION, admin, api, login, rpc, signIn, signInitData, tgUser } from "./support.js";

// Консоль владельцев подключает и убирает мастеров — настоящий маршрут
// api/owner (action) и owner_* из schema.sql на локальном стеке:
//   create / set_master — салон с настройками, роль мастера при первом входе;
//   disable / enable    — вход 403 salon_disabled, уже выданная сессия
//                         ничего не видит (current_salon_id() → null);
//   purge               — только отключённый, по slug, не салон 1; удаляет
//                         всё салона, включая auth.users, и не трогает других.
// Каждое действие — строка owner_actions. Права «кто может открыть консоль» —
// owner.spec.js; здесь — что действия делают.

test.skip(!ENABLED, "нет SUPABASE_IT_* — локальный Supabase не поднят (см. support.js)");
test.skip(ENABLED && !LOCAL_ONLY, "SUPABASE_IT_URL должен указывать на локальный стек");

// Те же, что в supabase/config.toml → [edge_runtime.secrets].
const OWNER_BOT = "555555:local-test-owner-bot";
const BETA = { id: 2, slug: "beta" };
const BETA_CLIENT_BOT = "333333:local-test-beta-client-bot";
const BETA_CABINET_BOT = "444444:local-test-beta-cabinet-bot";
const MAIN_CLIENT_BOT = "111111:local-test-client-bot";
const UPSERT = { prefer: "resolution=merge-duplicates,return=minimal" };

const OWNER = { id: 7000002, first_name: "Владелец2", username: "owner_salons_it" };
const ownerInit = () => signInitData(OWNER, { token: OWNER_BOT });
const act = (action, payload = {}) =>
  api("/functions/v1/api/owner", { method: "POST", body: { initData: ownerInit(), action, ...payload } });

/** Свежий slug — прогоны не мешают друг другу. */
const freshSlug = (p) => `${p}-${randomInt(1e9).toString(36)}`;

async function lastAction(salonId) {
  const res = await admin(`/rest/v1/owner_actions?salon_id=eq.${salonId}&order=id.desc&limit=1&select=*`);
  return res.data[0];
}

const dropUser = (uid) => admin(`/auth/v1/admin/users/${uid}`, { method: "DELETE" });

test.beforeAll(async () => {
  if (!ENABLED || !LOCAL_ONLY) return;
  const up = async (path, body) => {
    const res = await admin(path, { method: "POST", headers: UPSERT, body });
    expect([200, 201], `${path}: ${JSON.stringify(res.data)}`).toContain(res.status);
  };
  await up("/rest/v1/owners", { telegram_id: OWNER.id, note: "integration salons" });
  // beta — как в owner.spec.js: салон, у которого есть боты в SALON_BOTS.
  await up("/rest/v1/salons", [BETA]);
  const one = (await admin("/rest/v1/settings?salon_id=eq.1&select=working_hours,time_of_day")).data[0];
  await up("/rest/v1/settings", { salon_id: BETA.id, master_name: "Бета", ...one });
  await admin(`/rest/v1/salons?id=eq.${BETA.id}`, {
    method: "PATCH",
    body: { disabled_at: null, master_telegram_id: null },
  });
});

test.describe("create", () => {
  test("салон с настройками по умолчанию; занятый slug — 409; кривой — 400", async () => {
    const slug = freshSlug("new");
    const res = await act("create", { slug, masterName: "  Новая  ", masterTelegramId: 918273645 });
    expect(res.status, JSON.stringify(res.data)).toBe(200);
    const id = res.data.result.salonId;
    expect(res.data.result).toEqual({ action: "create", salonId: id });

    const salon = res.data.salons.find((s) => s.id === id);
    expect(salon).toMatchObject({
      slug,
      name: "Новая",
      disabledAt: null,
      masterExpected: true,
      masterJoined: false,
      masters: [],
      // Ботов этого slug в SALON_BOTS нет — консоль это и показывает.
      bots: { client: false, cabinet: false, webhook: false },
    });
    // Сам Telegram id мастера наружу не уходит.
    expect(JSON.stringify(res.data)).not.toContain("918273645");

    const st = (await admin(`/rest/v1/settings?salon_id=eq.${id}&select=master_name,working_hours`)).data[0];
    expect(st.master_name).toBe("Новая");
    expect(st.working_hours["1"]).toEqual({ from: "10:00", to: "19:00" });
    expect(st.working_hours["0"]).toBeNull();
    expect(await lastAction(id)).toMatchObject({ action: "create", telegram_id: OWNER.id, slug });

    expect((await act("create", { slug, masterName: "Дубль" })).data).toEqual({ error: "slug_taken" });
    const bad = await act("create", { slug: "BAD SLUG", masterName: "x" });
    expect(bad.status).toBe(400);
    expect(bad.data).toEqual({ error: "bad_request", field: "slug" });
  });

  test("owner_* напрямую — только service role", async () => {
    const u = await signIn(tgUser("NotOwner"));
    for (const [fn, args] of [
      ["owner_create_salon", { p_slug: freshSlug("x"), p_master_name: "x" }],
      ["owner_set_salon_disabled", { p_id: BETA.id, p_disabled: true }],
      ["owner_purge_salon", { p_id: BETA.id, p_slug: BETA.slug }],
      ["owner_set_master", { p_id: BETA.id, p_master_telegram_id: 1 }],
    ]) {
      expect((await rpc(fn, args)).status, `${fn} as anon`).not.toBe(200);
      expect((await rpc(fn, args, u.token)).status, `${fn} as client`).not.toBe(200);
    }
    expect((await api("/rest/v1/owner_actions?select=id", { token: u.token })).status).not.toBe(200);
    // Салон не отключили.
    expect((await admin(`/rest/v1/salons?id=eq.${BETA.id}&select=disabled_at`)).data[0].disabled_at).toBeNull();
    await dropUser(u.uid);
  });

  test("действие не от владельца — 403 до разбора; неизвестное действие — 400", async () => {
    const stranger = signInitData(tgUser("Stranger"), { token: OWNER_BOT });
    const res = await api("/functions/v1/api/owner", {
      method: "POST",
      body: { initData: stranger, action: "disable", salonId: BETA.id },
    });
    expect(res.status).toBe(403);
    expect((await admin(`/rest/v1/salons?id=eq.${BETA.id}&select=disabled_at`)).data[0].disabled_at).toBeNull();
    expect((await act("drop_everything")).data).toEqual({ error: "bad_request", field: "action" });
  });
});

test.describe("роль мастера по Telegram id", () => {
  test("set_master → первый вход в ЭТОТ салон даёт 'master'; в другом салоне — нет", async () => {
    const m = tgUser("PlannedMaster");
    expect((await act("set_master", { salonId: BETA.id, masterTelegramId: m.id })).status).toBe(200);
    expect(await lastAction(BETA.id)).toMatchObject({ action: "set_master", telegram_id: OWNER.id });

    const cleanup = [];
    try {
      const s = await signIn(m, { token: BETA_CABINET_BOT, salon: BETA.slug });
      cleanup.push(s.uid);
      const prof = (await admin(`/rest/v1/profiles?id=eq.${s.uid}&select=role,salon_id`)).data[0];
      expect(prof).toEqual({ role: "master", salon_id: BETA.id });
      // Мастер читает записи салона (RLS is_master()).
      expect((await api("/rest/v1/bookings?select=id&limit=1", { token: s.token })).status).toBe(200);
      const beta = (await act("overview")).data.salons.find((x) => x.id === BETA.id);
      expect(beta).toMatchObject({ masterExpected: true, masterJoined: true });

      // Id, назначенный мастером beta, входит в салон 1 — там он обычный клиент.
      const other = tgUser("OtherSalonUser");
      await act("set_master", { salonId: BETA.id, masterTelegramId: other.id });
      const s1 = await signIn(other, { token: MAIN_CLIENT_BOT });
      cleanup.push(s1.uid);
      expect((await admin(`/rest/v1/profiles?id=eq.${s1.uid}&select=role,salon_id`)).data[0]).toEqual({
        role: "user",
        salon_id: 1,
      });
    } finally {
      await act("set_master", { salonId: BETA.id, masterTelegramId: null });
      for (const uid of cleanup) await dropUser(uid);
    }
  });

  test("ссылку мастера открывает клиент другого салона — мастер здесь, клиент там", async () => {
    const m = tgUser("ClientThenMaster");
    const cleanup = [];
    try {
      const asClient = await signIn(m, { token: MAIN_CLIENT_BOT });
      cleanup.push(asClient.uid);
      const code = (await rpc("owner_create_master_claim", { p_id: BETA.id }, IT.service)).data;
      const claim = await rpc(
        "bot_claim_master",
        { p_salon: BETA.id, p_code: code, p_telegram_id: m.id },
        IT.service
      );
      expect(claim.data).toBe("claimed");

      const asMaster = await signIn(m, { token: BETA_CABINET_BOT, salon: BETA.slug });
      cleanup.push(asMaster.uid);
      expect(asMaster.uid).not.toBe(asClient.uid);
      const roles = (await admin(`/rest/v1/profiles?telegram_id=eq.${m.id}&select=salon_id,role&order=salon_id`))
        .data;
      expect(roles).toEqual([
        { salon_id: 1, role: "user" },
        { salon_id: BETA.id, role: "master" },
      ]);
      // В бете — мастер, в салоне 1 — клиент: мастерские функции там закрыты.
      const slots = (token) => rpc("free_slots", { p_day: "2030-01-07", p_service_ids: ["manicure"] }, token);
      expect((await slots(asMaster.token)).status).toBe(200);
      expect((await slots(asClient.token)).status).toBe(403);
    } finally {
      await act("set_master", { salonId: BETA.id, masterTelegramId: null });
      for (const uid of cleanup) await dropUser(uid);
    }
  });

  test("set_master уже вошедшему в салон — роль сразу", async () => {
    const m = tgUser("LateMaster");
    const s = await signIn(m, { token: BETA_CABINET_BOT, salon: BETA.slug });
    expect((await admin(`/rest/v1/profiles?id=eq.${s.uid}&select=role`)).data[0].role).toBe("user");
    try {
      await act("set_master", { salonId: BETA.id, masterTelegramId: m.id });
      expect((await admin(`/rest/v1/profiles?id=eq.${s.uid}&select=role`)).data[0].role).toBe("master");
    } finally {
      await act("set_master", { salonId: BETA.id, masterTelegramId: null });
      await dropUser(s.uid);
    }
  });
});

test.describe("disable / enable", () => {
  test("отключённый: вход — 403, выданная сессия — пусто; включённый — как было", async () => {
    const c = await signIn(tgUser("BetaClient"), { token: BETA_CLIENT_BOT, salon: BETA.slug });
    const see = () => api("/rest/v1/settings?select=master_name", { token: c.token });
    expect((await see()).data).toEqual([{ master_name: "Бета" }]);

    try {
      const off = await act("disable", { salonId: BETA.id });
      expect(off.status, JSON.stringify(off.data)).toBe(200);
      const beta = off.data.salons.find((s) => s.id === BETA.id);
      expect(beta.disabledAt).toBeTruthy();
      expect(off.data.totals.disabled).toBeGreaterThanOrEqual(1);
      expect(await lastAction(BETA.id)).toMatchObject({ action: "disable" });

      // Повтор — не ошибка, отметка времени — первая.
      const again = await act("disable", { salonId: BETA.id });
      expect(again.data.salons.find((s) => s.id === BETA.id).disabledAt).toBe(beta.disabledAt);

      const res = await login(signInitData(c.tg, { token: BETA_CLIENT_BOT }), { salon: BETA.slug });
      expect(res.status).toBe(403);
      expect(res.data).toEqual({ error: "salon_disabled" });
      // Чужой бот — по-прежнему 401: о салоне не узнать, не подписав его ботом.
      const foreign = await login(signInitData(c.tg, { token: MAIN_CLIENT_BOT }), { salon: BETA.slug });
      expect(foreign.status).toBe(401);

      // Уже выданный JWT — сразу ничего: ни настроек, ни услуг, ни заявки.
      expect((await see()).data).toEqual([]);
      expect((await api("/rest/v1/services?select=id", { token: c.token })).data).toEqual([]);
      const ins = await api("/rest/v1/bookings", {
        method: "POST",
        token: c.token,
        body: { day: "2030-01-07", start_min: 600, services: [{ id: "manicure" }], status: "new", source: "client" },
      });
      expect(ins.status).toBeGreaterThanOrEqual(400);
    } finally {
      const on = await act("enable", { salonId: BETA.id });
      expect(on.status).toBe(200);
      expect(on.data.salons.find((s) => s.id === BETA.id).disabledAt).toBeNull();
    }
    expect(await lastAction(BETA.id)).toMatchObject({ action: "enable" });
    expect((await see()).data).toEqual([{ master_name: "Бета" }]);
    expect((await login(signInitData(c.tg, { token: BETA_CLIENT_BOT }), { salon: BETA.slug })).status).toBe(200);
    await dropUser(c.uid);
  });

  test("нет такого салона — 404", async () => {
    expect((await act("disable", { salonId: 32000 })).data).toEqual({ error: "not_found" });
    expect((await act("set_master", { salonId: 32000, masterTelegramId: 1 })).data).toEqual({ error: "not_found" });
  });
});

test.describe("purge", () => {
  test("работающий — 409; slug не тот — 400; салон 1 — 403", async () => {
    const slug = freshSlug("keep");
    const id = (await act("create", { slug, masterName: "Остаётся" })).data.result.salonId;
    expect((await act("purge", { salonId: id, slug })).data).toEqual({ error: "not_disabled" });
    await act("disable", { salonId: id });
    expect((await act("purge", { salonId: id, slug: `${slug}x` })).data).toEqual({ error: "slug_mismatch" });
    expect((await admin(`/rest/v1/salons?id=eq.${id}&select=id`)).data).toHaveLength(1);

    // Салон 1 owner_purge_salon отклоняет раньше, чем смотрит на «отключён»,
    // — отключать его для проверки не нужно. И нельзя: вход в салон 1 из
    // других файлов в это время получил бы 403 salon_disabled.
    const res = await act("purge", { salonId: 1, slug: "main" });
    expect(res.status).toBe(403);
    expect(res.data).toEqual({ error: "protected" });
    expect((await admin("/rest/v1/salons?id=eq.1&select=id")).data).toEqual([{ id: 1 }]);
  });

  test("id удалённого салона следующему не достаётся", async () => {
    const first = freshSlug("idre");
    const id = (await act("create", { slug: first, masterName: "Первый" })).data.result.salonId;
    await act("disable", { salonId: id });
    expect((await act("purge", { salonId: id, slug: first })).status).toBe(200);
    const next = (await act("create", { slug: freshSlug("idre"), masterName: "Второй" })).data.result.salonId;
    expect(next).toBeGreaterThan(id);
  });

  test("удаляет всё салона, включая аккаунты; соседей не трогает", async () => {
    const slug = freshSlug("gone");
    const id = (await act("create", { slug, masterName: "Уходит" })).data.result.salonId;

    // Данные салона — от service role: аккаунт, услуга, клиент, комментарий, запись.
    const tg = tgUser("GoneClient");
    const user = await admin("/auth/v1/admin/users", {
      method: "POST",
      body: { email: `tg${tg.id}@telegram.local`, email_confirm: true, app_metadata: { telegram_id: tg.id } },
    });
    expect(user.status, JSON.stringify(user.data)).toBe(200);
    const uid = user.data.id;
    const post = async (path, body) => {
      const res = await admin(path, { method: "POST", headers: { prefer: "return=representation" }, body });
      expect(res.status, `${path}: ${JSON.stringify(res.data)}`).toBe(201);
      return res.data[0];
    };
    await post("/rest/v1/profiles", { id: uid, telegram_id: tg.id, salon_id: id });
    await post("/rest/v1/consents", { telegram_id: tg.id, salon_id: id, version: "it-purge" });
    await post("/rest/v1/services", { salon_id: id, id: "manicure", name: "Маникюр", price: 100, duration: 60 });
    const client = await post("/rest/v1/clients", { salon_id: id, name: "Клиент удаляемого", user_id: uid });
    await post("/rest/v1/client_comments", { salon_id: id, client_id: client.id, body: "комментарий" });
    await post("/rest/v1/bookings", {
      salon_id: id,
      day: "2030-01-07",
      start_min: 600,
      duration: 60,
      price: 100,
      service_id: "manicure",
      service_name: "Маникюр",
      status: "ok",
      source: "master",
      client_id: client.id,
      user_id: uid,
    });
    const betaBefore = (await admin(`/rest/v1/settings?salon_id=eq.${BETA.id}&select=salon_id`)).data;
    // Тот же человек — клиент и в салоне 1: этот аккаунт удаление не трогает.
    const elsewhere = await signIn(tg);

    await act("disable", { salonId: id });
    const res = await act("purge", { salonId: id, slug });
    expect(res.status, JSON.stringify(res.data)).toBe(200);
    expect(res.data.result).toEqual({
      action: "purge",
      salonId: id,
      deleted: { bookings: 1, clients: 1, accounts: 1 },
    });
    expect(res.data.salons.some((s) => s.id === id)).toBe(false);

    for (const table of [
      "salons?id",
      "settings?salon_id",
      "services?salon_id",
      "clients?salon_id",
      "client_comments?salon_id",
      "bookings?salon_id",
      "profiles?salon_id",
    ]) {
      const got = await admin(`/rest/v1/${table}=eq.${id}&select=*`);
      expect(got.data, table).toEqual([]);
    }
    expect((await admin(`/auth/v1/admin/users/${uid}`)).status).toBe(404);
    expect((await admin(`/rest/v1/profiles?telegram_id=eq.${tg.id}&select=id,salon_id`)).data).toEqual([
      { id: elsewhere.uid, salon_id: 1 },
    ]);
    // Согласия остаются (как после delete_client), журнал — тоже.
    expect(
      (await admin(`/rest/v1/consents?telegram_id=eq.${tg.id}&select=salon_id,version&order=salon_id`)).data
    ).toEqual([
      { salon_id: 1, version: POLICY_VERSION },
      { salon_id: id, version: "it-purge" },
    ]);
    await dropUser(elsewhere.uid);
    expect(await lastAction(id)).toMatchObject({
      action: "purge",
      slug,
      details: { bookings: 1, clients: 1, accounts: 1 },
    });
    // Соседний салон на месте.
    expect((await admin(`/rest/v1/settings?salon_id=eq.${BETA.id}&select=salon_id`)).data).toEqual(betaBefore);
    await admin(`/rest/v1/consents?telegram_id=eq.${tg.id}`, { method: "DELETE" });
  });
});
