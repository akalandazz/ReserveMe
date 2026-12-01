import { randomInt } from "node:crypto";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { ENABLED, LOCAL_ONLY, admin, api, claims, login, signIn, signInitData, tgUser } from "./support.js";

// Боты мастера из консоли владельцев — настоящий маршрут api/owner,
// owner_set_salon_bots / salon_bot_tokens / bot_claim_master из schema.sql
// и Supabase Vault на локальном стеке; Bot API — заглушка на хосте
// (TELEGRAM_API_URL в supabase/config.toml → host.docker.internal:54399):
//   set_bots       — getMe, токены в Vault, настройка в Telegram; после этого
//                    вход и вебхук салона работают с новыми ботами;
//   бот одного салона не берёт другой, бот консоли — никто;
//   master_link    — /start m_<код> в бот клиента → Telegram id мастера в
//                    салоне, роль при входе;
//   purge          — токены уходят вместе с салоном, вебхук снят;
//   import_env_bots — боты из SALON_BOTS → Vault, вход не ломается.
// Таблицы ботов и ссылок — только service role.

test.skip(!ENABLED, "нет SUPABASE_IT_* — локальный Supabase не поднят (см. support.js)");
test.skip(ENABLED && !LOCAL_ONLY, "SUPABASE_IT_URL должен указывать на локальный стек");

// Те же, что в supabase/config.toml → [edge_runtime.secrets].
const OWNER_BOT = "555555:local-test-owner-bot";
const BETA_CLIENT_BOT = "333333:local-test-beta-client-bot";
const MAIN_CLIENT_BOT = "111111:local-test-client-bot";
const BOT_PORT = 54399;
const UPSERT = { prefer: "resolution=merge-duplicates,return=minimal" };

const OWNER = { id: 7000003, first_name: "Владелец3", username: "owner_bots_it" };
const act = (action, payload = {}) =>
  api("/functions/v1/api/owner", {
    method: "POST",
    body: { initData: signInitData(OWNER, { token: OWNER_BOT }), action, ...payload },
  });

const freshSlug = (p) => `${p}-${randomInt(1e9).toString(36)}`;
/** Новый токен бота: свой id на прогон, чтобы «бот уже занят» не мешал повтору. */
const freshToken = (tag) => `${8_000_000 + randomInt(1_000_000)}:it-${tag}-${randomInt(1e9).toString(36)}`;
const botId = (token) => Number(token.split(":")[0]);
const dropUser = (uid) => admin(`/auth/v1/admin/users/${uid}`, { method: "DELETE" });

// ─── Заглушка Bot API ────────────────────────────────────────────
// getMe — бот с id из токена и логином bot<id>; токен с «:bad» — 401;
// failMethod — этот метод отвечает 400. Всё остальное — ok.
let server;
const calls = [];
let failMethod = "";

test.beforeAll(async () => {
  if (!ENABLED || !LOCAL_ONLY) return;
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const m = /^\/bot([^/]+)\/(\w+)$/.exec(req.url ?? "");
      const token = m?.[1] ?? "";
      const method = m?.[2] ?? "";
      let body = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        // не JSON — пусто
      }
      calls.push({ token, method, body });
      const send = (status, json) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(json));
      };
      if (token.includes(":bad")) return send(401, { ok: false, description: "Unauthorized" });
      if (method === failMethod) return send(400, { ok: false, description: "Bad Request: test failure" });
      if (method === "getMe") {
        return send(200, { ok: true, result: { id: botId(token), is_bot: true, username: `bot${botId(token)}` } });
      }
      return send(200, { ok: true, result: true });
    });
  });
  await new Promise((resolve) => server.listen(BOT_PORT, "0.0.0.0", resolve));
  const res = await admin("/rest/v1/owners", { method: "POST", headers: UPSERT, body: { telegram_id: OWNER.id } });
  expect([200, 201]).toContain(res.status);
});

test.afterAll(async () => {
  await new Promise((resolve) => (server ? server.close(resolve) : resolve()));
});

test.beforeEach(() => {
  calls.length = 0;
  failMethod = "";
});

/** Новый салон через консоль → { id, slug }. */
async function newSalon(prefix = "bots") {
  const slug = freshSlug(prefix);
  const res = await act("create", { slug, masterName: "Мастер ботов" });
  expect(res.status, JSON.stringify(res.data)).toBe(200);
  return { id: res.data.result.salonId, slug };
}

const salonIn = (res, id) => res.data.salons.find((s) => s.id === id);

/** Апдейт Telegram в вебхук салона с этим secret_token. */
const webhook = (slug, secret, update) =>
  api(`/functions/v1/api/bot?salon=${slug}`, {
    method: "POST",
    headers: { "x-telegram-bot-api-secret-token": secret },
    body: update,
  });

const startUpdate = (from, text) => ({
  update_id: randomInt(1e9),
  message: { message_id: 1, chat: { id: from.id, type: "private" }, from: { id: from.id }, text },
});

test.describe("set_bots", () => {
  test("токены → Vault и настройка в Telegram; ответ без токенов; вход и вебхук — новыми ботами", async () => {
    const s = await newSalon();
    const client = freshToken("client");
    const cabinet = freshToken("cabinet");
    const res = await act("set_bots", { salonId: s.id, client, cabinet });
    expect(res.status, JSON.stringify(res.data)).toBe(200);
    expect(res.data.result).toEqual({ action: "set_bots", salonId: s.id, setup: "ok" });
    expect(salonIn(res, s.id).bots).toEqual({
      client: true,
      cabinet: true,
      webhook: true,
      source: "vault",
      clientUsername: `bot${botId(client)}`,
      cabinetUsername: `bot${botId(cabinet)}`,
      setupOk: true,
      setupError: "",
    });
    const text = JSON.stringify(res.data);
    expect(text).not.toContain(client.split(":")[1]);
    expect(text).not.toContain(cabinet.split(":")[1]);

    // Telegram: вебхук на ?salon=<slug> с secret_token, кнопки меню обоих ботов.
    const hook = calls.find((c) => c.method === "setWebhook");
    expect(hook.token).toBe(client);
    expect(hook.body.url).toMatch(new RegExp(`/api/bot\\?salon=${s.slug}$`));
    expect(hook.body.secret_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const menus = calls.filter((c) => c.method === "setChatMenuButton");
    expect(menus.map((c) => [c.token, c.body.menu_button.web_app.url])).toEqual([
      [client, `https://example.invalid/miniapp?salon=${s.slug}`],
      [cabinet, `https://example.invalid/miniapp/admin.html?salon=${s.slug}`],
    ]);

    // Логин бота клиента — в настройках (ссылки-приглашения клиентам), журнал — без токенов.
    const st = (await admin(`/rest/v1/settings?salon_id=eq.${s.id}&select=client_bot_username`)).data[0];
    expect(st.client_bot_username).toBe(`bot${botId(client)}`);
    const log = (await admin(`/rest/v1/owner_actions?salon_id=eq.${s.id}&action=eq.set_bots&select=*`)).data;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ telegram_id: OWNER.id, details: { client: `bot${botId(client)}` } });
    expect(JSON.stringify(log)).not.toContain(client.split(":")[1]);

    // Вход в салон — initData обоих новых ботов; бот другого салона — 401.
    for (const token of [client, cabinet]) {
      const r = await login(signInitData(tgUser("BotsIt"), { token }), { salon: s.slug });
      expect(r.status, JSON.stringify(r.data)).toBe(200);
      await dropUser(claims(r.data.access_token).sub);
    }
    const stranger = await login(signInitData(tgUser("Stranger"), { token: MAIN_CLIENT_BOT }), { salon: s.slug });
    expect(stranger.status).toBe(401);

    // Вебхук — тем secret_token, что ушёл в setWebhook; чужой — 401.
    calls.length = 0;
    const update = startUpdate({ id: 501 }, "/start");
    expect((await webhook(s.slug, hook.body.secret_token, update)).status).toBe(200);
    expect(calls.find((c) => c.method === "sendMessage")?.token).toBe(client);
    expect((await webhook(s.slug, "wrong-secret", update)).status).toBe(401);
  });

  test("бот уже у другого салона (Vault или SALON_BOTS) — 409; бот консоли — 409; не тот токен — 400", async () => {
    const a = await newSalon();
    const b = await newSalon();
    const client = freshToken("shared");
    expect((await act("set_bots", { salonId: a.id, client })).status).toBe(200);

    const taken = await act("set_bots", { salonId: b.id, client });
    expect(taken.status).toBe(409);
    expect(taken.data).toEqual({ error: "bot_taken" });
    // И кабинетом другого салона тот же бот быть не может.
    const asCabinet = await act("set_bots", { salonId: b.id, client: freshToken("own"), cabinet: client });
    expect(asCabinet.data).toEqual({ error: "bot_taken" });
    // Бот beta из старого секрета SALON_BOTS — тоже занят.
    expect((await act("set_bots", { salonId: b.id, client: BETA_CLIENT_BOT })).data).toEqual({ error: "bot_taken" });
    expect((await act("set_bots", { salonId: b.id, client: OWNER_BOT })).data).toEqual({ error: "owner_bot" });

    const bad = await act("set_bots", { salonId: b.id, client: `${randomInt(1e6) + 1}:bad-token` });
    expect(bad.status).toBe(400);
    expect(bad.data).toEqual({ error: "bad_token", field: "client" });
    expect((await act("set_bots", { salonId: b.id, client: "не токен" })).data).toEqual({
      error: "bad_request",
      field: "client",
    });
    const none = await admin(`/rest/v1/salon_bot_secrets?salon_id=eq.${b.id}&select=salon_id`);
    expect(none.data).toEqual([]);
  });

  test("замена бота клиента: со старого снят вебхук; Telegram не настроился — partial и «Повторить»", async () => {
    const s = await newSalon();
    const first = freshToken("first");
    expect((await act("set_bots", { salonId: s.id, client: first })).status).toBe(200);

    calls.length = 0;
    failMethod = "setWebhook";
    const second = freshToken("second");
    const res = await act("set_bots", { salonId: s.id, client: second });
    expect(res.status).toBe(200);
    expect(res.data.result.setup).toBe("partial");
    expect(calls.find((c) => c.method === "deleteWebhook")?.token).toBe(first);
    expect(salonIn(res, s.id).bots).toMatchObject({
      clientUsername: `bot${botId(second)}`,
      cabinet: false,
      setupOk: false,
      setupError: "setWebhook: 400 Bad Request: test failure",
    });

    failMethod = "";
    const again = await act("sync_bots", { salonId: s.id });
    expect(again.status).toBe(200);
    expect(again.data.result.setup).toBe("ok");
    expect(salonIn(again, s.id).bots).toMatchObject({ setupOk: true, setupError: "" });
    // Прежний бот освободился — его можно взять другому салону.
    const other = await newSalon();
    expect((await act("set_bots", { salonId: other.id, client: first })).status).toBe(200);
  });
});

test.describe("адрес мини-аппа от консоли", () => {
  test("set_bots / sync_bots сохраняют appUrl в app_config; секрет CLIENT_APP_URL важнее; клиентам не видно", async () => {
    const s = await newSalon();
    const client = freshToken("app-url");
    const res = await act("set_bots", { salonId: s.id, client, appUrl: "https://console.example/sub/owner.html?x=1" });
    expect(res.status, JSON.stringify(res.data)).toBe(200);
    const row = (await admin("/rest/v1/app_config?select=client_app_url")).data;
    expect(row).toEqual([{ client_app_url: "https://console.example/sub/" }]);
    // В config.toml задан CLIENT_APP_URL — кнопки меню по нему, не по консоли.
    const menu = calls.find((c) => c.method === "setChatMenuButton");
    expect(menu.body.menu_button.web_app.url).toBe(`https://example.invalid/miniapp?salon=${s.slug}`);

    // Не https — 400 с именем поля, база не тронута.
    const bad = await act("sync_bots", { salonId: s.id, appUrl: "http://console.example/" });
    expect(bad.status).toBe(400);
    expect(bad.data).toEqual({ error: "bad_request", field: "appUrl" });
    expect((await admin("/rest/v1/app_config?select=client_app_url")).data[0].client_app_url).toBe(
      "https://console.example/sub/"
    );

    // Таблица — только service role: ни anon, ни вошедший клиент её не читают.
    expect([401, 403]).toContain((await api("/rest/v1/app_config?select=client_app_url")).status);
    const user = await signIn(tgUser("AppUrlIt"));
    const asUser = await api("/rest/v1/app_config?select=client_app_url", { token: user.token });
    expect([401, 403]).toContain(asUser.status);
    await dropUser(user.uid);
  });
});

test.describe("ссылка для мастера", () => {
  test("/start m_<код> → Telegram id в салоне, роль при входе; второй раз и чужому — недействительна", async () => {
    const s = await newSalon("link");
    expect((await act("master_link", { salonId: s.id })).data).toEqual({ error: "no_bots" });

    const client = freshToken("link");
    expect((await act("set_bots", { salonId: s.id, client })).status).toBe(200);
    const secret = calls.find((c) => c.method === "setWebhook").body.secret_token;

    const res = await act("master_link", { salonId: s.id });
    expect(res.status).toBe(200);
    const link = salonIn(res, s.id).masterLink;
    expect(link.url).toMatch(new RegExp(`^https://t\\.me/bot${botId(client)}\\?start=m_[0-9a-f]{32}$`));
    const code = link.url.split("m_")[1];

    const master = tgUser("LinkMaster");
    calls.length = 0;
    expect((await webhook(s.slug, secret, startUpdate(master, `/start m_${code}`))).status).toBe(200);
    const reply = calls.find((c) => c.method === "sendMessage");
    expect(reply.body.chat_id).toBe(master.id);
    expect(reply.body.text).toContain("Вы — мастер");
    expect(reply.body.reply_markup.inline_keyboard[0][0].web_app.url).toBe(
      `https://example.invalid/miniapp/admin.html?salon=${s.slug}`
    );
    const masterId = async () =>
      (await admin(`/rest/v1/salons?id=eq.${s.id}&select=master_telegram_id`)).data[0].master_telegram_id;
    expect(await masterId()).toBe(master.id);

    // Ссылка одноразовая: в сводке её больше нет, другому — «недействительна».
    const after = await act("overview");
    expect(salonIn(after, s.id)).toMatchObject({ masterLink: null, masterExpected: true });
    calls.length = 0;
    await webhook(s.slug, secret, startUpdate(tgUser("Thief"), `/start m_${code}`));
    expect(calls.find((c) => c.method === "sendMessage").body.text).toContain("недействительна");
    expect(await masterId()).toBe(master.id);

    // Мастер входит в кабинет — роль master сразу.
    const m = await signIn(master, { salon: s.slug, token: client });
    const prof = (await admin(`/rest/v1/profiles?id=eq.${m.uid}&select=role,salon_id`)).data[0];
    expect(prof).toEqual({ role: "master", salon_id: s.id });
    await dropUser(m.uid);
  });

  test("логин бота неизвестен — ссылка узнаёт его у Telegram; не узнала — отказ, а не «готово»", async () => {
    const s = await newSalon("nouser");
    const client = freshToken("nouser");
    expect((await act("set_bots", { salonId: s.id, client })).status).toBe(200);
    // Как после переноса, когда getMe не ответил: логина нет нигде.
    await admin(`/rest/v1/salon_bot_secrets?salon_id=eq.${s.id}`, { method: "PATCH", body: { client_username: "" } });
    await admin(`/rest/v1/settings?salon_id=eq.${s.id}`, { method: "PATCH", body: { client_bot_username: "" } });

    const res = await act("master_link", { salonId: s.id });
    expect(res.status, JSON.stringify(res.data)).toBe(200);
    expect(salonIn(res, s.id).masterLink.url).toContain(`https://t.me/bot${botId(client)}?start=m_`);

    // Логин снова потерян, а Telegram токен уже не принимает — отказ с причиной.
    await admin(`/rest/v1/settings?salon_id=eq.${s.id}`, { method: "PATCH", body: { client_bot_username: "" } });
    failMethod = "getMe";
    const refused = await act("master_link", { salonId: s.id });
    expect(refused.status).toBe(409);
    expect(refused.data).toEqual({ error: "no_bot_username" });
  });

  test("новая ссылка отменяет прежнюю", async () => {
    const s = await newSalon("link2");
    expect((await act("set_bots", { salonId: s.id, client: freshToken("link2") })).status).toBe(200);
    const secret = calls.find((c) => c.method === "setWebhook").body.secret_token;
    const codeOf = (res) => salonIn(res, s.id).masterLink.url.split("m_")[1];
    const first = codeOf(await act("master_link", { salonId: s.id }));
    const second = codeOf(await act("master_link", { salonId: s.id }));
    expect(second).not.toBe(first);
    calls.length = 0;
    await webhook(s.slug, secret, startUpdate(tgUser("Late"), `/start m_${first}`));
    expect(calls.find((c) => c.method === "sendMessage").body.text).toContain("недействительна");
  });
});

test.describe("только service role", () => {
  test("salon_bot_secrets, master_claims и функции ботов — не для anon и не для вошедших", async () => {
    const user = await signIn(tgUser("NoBots"));
    try {
      for (const [who, token] of [
        ["anon", undefined],
        ["client", user.token],
      ]) {
        for (const table of ["salon_bot_secrets", "master_claims"]) {
          const read = await api(`/rest/v1/${table}?select=*`, { token });
          expect([401, 403], `${table} as ${who}: ${JSON.stringify(read.data)}`).toContain(read.status);
        }
        for (const [fn, args] of [
          ["salon_bot_tokens", { p_slug: "main" }],
          ["owner_create_master_claim", { p_id: 1 }],
          ["bot_claim_master", { p_salon: 1, p_code: "0".repeat(32), p_telegram_id: 1 }],
          ["owner_bot_setup_result", { p_id: 1, p_ok: true, p_error: "" }],
          [
            "owner_set_salon_bots",
            {
              p_id: 1,
              p_client: "1:x",
              p_client_username: "",
              p_cabinet: "",
              p_cabinet_username: "",
              p_webhook_secret: "x",
              p_owner_bot_id: 0,
            },
          ],
          ...HELPERS,
        ]) {
          const r = await api(`/rest/v1/rpc/${fn}`, { method: "POST", token, body: args });
          expect([401, 403, 404], `${fn} as ${who}: ${JSON.stringify(r.data)}`).toContain(r.status);
        }
      }
    } finally {
      await dropUser(user.uid);
    }
  });

  test("помощники Vault — и service role напрямую не зовёт (только из функций)", async () => {
    for (const [fn, args] of HELPERS) {
      const r = await admin(`/rest/v1/rpc/${fn}`, { method: "POST", body: args });
      expect([401, 403, 404], `${fn} as service_role: ${JSON.stringify(r.data)}`).toContain(r.status);
    }
  });
});

// Внутренние помощники Vault — их не зовёт напрямую никто, даже service role.
const HELPERS = [
  ["salon_bot_secret_get", { p_name: "salon_bot:1:client" }],
  ["salon_bot_secret_put", { p_name: "salon_bot:1:client", p_value: "1:x" }],
  ["salon_bot_secrets_drop", { p_id: 1 }],
];

test.describe("purge и перенос", () => {
  test("удалённый салон — без токенов в Vault, вебхук снят", async () => {
    const s = await newSalon("gone");
    const client = freshToken("gone");
    expect((await act("set_bots", { salonId: s.id, client })).status).toBe(200);
    expect((await act("disable", { salonId: s.id })).status).toBe(200);
    calls.length = 0;
    const res = await act("purge", { salonId: s.id, slug: s.slug });
    expect(res.status, JSON.stringify(res.data)).toBe(200);
    expect(calls.find((c) => c.method === "deleteWebhook")?.token).toBe(client);
    expect((await admin(`/rest/v1/salon_bot_secrets?salon_id=eq.${s.id}&select=salon_id`)).data).toEqual([]);
    // Бот снова свободен.
    const next = await newSalon();
    expect((await act("set_bots", { salonId: next.id, client })).status).toBe(200);
  });

  test("import_env_bots: main и beta — в Vault с теми же токенами; вход не ломается", async () => {
    // beta — как в owner.spec.js: салон с ботами в SALON_BOTS.
    await admin("/rest/v1/salons", { method: "POST", headers: UPSERT, body: [{ id: 2, slug: "beta" }] });
    await admin("/rest/v1/salons?id=eq.2", { method: "PATCH", body: { disabled_at: null } });
    try {
      const res = await act("import_env_bots");
      expect(res.status, JSON.stringify(res.data)).toBe(200);
      expect(res.data.result.failed).toEqual([]);
      for (const slug of ["main", "beta"]) {
        expect(res.data.salons.find((x) => x.slug === slug).bots.source).toBe("vault");
      }
      expect(res.data.envSalons).toEqual([]);
      // Повтор — ничего не переносит.
      expect((await act("import_env_bots")).data.result.imported).toEqual([]);
      const r = await login(signInitData(tgUser("AfterImport"), { token: MAIN_CLIENT_BOT }));
      expect(r.status, JSON.stringify(r.data)).toBe(200);
      await dropUser(claims(r.data.access_token).sub);
    } finally {
      // Остальные файлы ждут main и beta в SALON_BOTS — как было.
      await admin("/rest/v1/salon_bot_secrets?salon_id=in.(1,2)", { method: "DELETE" });
    }
  });
});
