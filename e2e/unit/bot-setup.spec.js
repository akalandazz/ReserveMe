import { expect, test } from "@playwright/test";
import {
  BOT_TOKEN,
  botCall,
  botIdOf,
  botSetupCalls,
  checkBot,
  salonAppUrl,
  setupSalonBots,
  webhookUrlFor,
} from "../../supabase/functions/_shared/bot-setup.js";
import {
  BOT_COMMANDS,
  masterClaimReplies,
  masterClaimUpdate,
} from "../../supabase/functions/_shared/client-bot.js";

// Настройка ботов салона из консоли владельцев (_shared/bot-setup.js) и
// ссылка для мастера в боте клиента (_shared/client-bot.js). Сети нет:
// fetch подменяется, проверяем вызовы Bot API и что в ошибках нет токенов.

const CLIENT = "111222333:AAE-client-secret-part";
const CABINET = "444555666:AAE-cabinet-secret-part";
const API = "https://tg.example";

/** Поддельный fetch: answer(method, token, body) → { status, json }; calls — что звали. */
function fakeFetch(answer = () => ({ status: 200, json: { ok: true, result: true } })) {
  const calls = [];
  const f = async (url, init) => {
    const m = /\/bot([^/]+)\/(\w+)$/.exec(url);
    const body = JSON.parse(init.body);
    calls.push({ token: m[1], method: m[2], body });
    const a = answer(m[2], m[1], body);
    if (a === "network") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(a.json), { status: a.status });
  };
  return { f, calls };
}

test("botIdOf: id бота — число до «:»; не токен — null", () => {
  expect(botIdOf(CLIENT)).toBe(111222333);
  expect(botIdOf(` ${CABINET} `)).toBe(444555666);
  for (const bad of ["", "abc", ":x", "12:", "1 2:x", "0:abc", null, 7]) expect(botIdOf(bad)).toBeNull();
  expect(BOT_TOKEN.test(CLIENT)).toBe(true);
});

test("адреса: мини-апп и кабинет с ?salon, вебхук с ?salon", () => {
  expect(salonAppUrl("https://app.example/miniapp/", "anna")).toBe("https://app.example/miniapp/?salon=anna");
  expect(salonAppUrl("https://app.example/miniapp/index.html", "anna", { cabinet: true })).toBe(
    "https://app.example/miniapp/admin.html?salon=anna"
  );
  expect(webhookUrlFor("https://x.supabase.co/functions/v1/api/bot", "anna")).toBe(
    "https://x.supabase.co/functions/v1/api/bot?salon=anna"
  );
});

test("botSetupCalls: описание, команды, вебхук, кнопки меню обоих ботов", () => {
  const calls = botSetupCalls({
    slug: "anna",
    hasCabinet: true,
    webhookSecret: "hook-secret",
    webhookBase: "https://x.supabase.co/functions/v1/api/bot",
    appUrl: "https://app.example/",
  });
  expect(calls.map((c) => `${c.bot}:${c.method}`)).toEqual([
    "client:setMyDescription",
    "client:setMyShortDescription",
    "client:setMyCommands",
    "client:setWebhook",
    "client:setChatMenuButton",
    "cabinet:setChatMenuButton",
  ]);
  expect(calls[2].body).toEqual({ commands: BOT_COMMANDS });
  expect(calls[3].body).toEqual({
    url: "https://x.supabase.co/functions/v1/api/bot?salon=anna",
    secret_token: "hook-secret",
    allowed_updates: ["message", "callback_query"],
  });
  expect(calls[4].body.menu_button.web_app.url).toBe("https://app.example/?salon=anna");
  expect(calls[5].body.menu_button).toMatchObject({ text: "Кабинет", web_app: { url: "https://app.example/admin.html?salon=anna" } });

  // Без вебхука, без https-адреса и без бота кабинета — только описание и команды.
  const bare = botSetupCalls({ slug: "anna", hasCabinet: false, webhookSecret: "s", appUrl: "http://insecure" });
  expect(bare.map((c) => c.method)).toEqual(["setMyDescription", "setMyShortDescription", "setMyCommands"]);
});

test("checkBot: getMe того же id — логин; чужой id, 401 и сеть — отказ без токена", async () => {
  const ok = fakeFetch((method, token) => ({
    status: 200,
    json: { ok: true, result: { id: botIdOf(token), is_bot: true, username: "anna_book_bot" } },
  }));
  expect(await checkBot({ fetch: ok.f, apiUrl: API, token: CLIENT })).toEqual({
    ok: true,
    id: 111222333,
    username: "anna_book_bot",
  });
  expect(ok.calls[0]).toMatchObject({ token: CLIENT, method: "getMe" });

  const other = fakeFetch(() => ({ status: 200, json: { ok: true, result: { id: 1, is_bot: true, username: "x" } } }));
  expect(await checkBot({ fetch: other.f, apiUrl: API, token: CLIENT })).toMatchObject({ ok: false, reason: "invalid" });

  const unauthorized = fakeFetch(() => ({ status: 401, json: { ok: false, description: "Unauthorized" } }));
  const r = await checkBot({ fetch: unauthorized.f, apiUrl: API, token: CLIENT });
  expect(r).toMatchObject({ ok: false, reason: "invalid" });
  expect(r.error).not.toContain("AAE");

  const down = fakeFetch(() => "network");
  expect(await checkBot({ fetch: down.f, apiUrl: API, token: CLIENT })).toMatchObject({ ok: false, reason: "network" });
  const bad = await checkBot({ fetch: down.f, apiUrl: API, token: "nope" });
  expect(bad).toMatchObject({ ok: false, reason: "invalid" });
});

test("setupSalonBots: каждый вызов своим токеном; первая ошибка останавливает, в ней нет токена", async () => {
  const all = fakeFetch();
  const done = await setupSalonBots({
    fetch: all.f,
    apiUrl: API,
    tokens: { client: CLIENT, cabinet: CABINET },
    slug: "anna",
    webhookSecret: "hook-secret",
    webhookBase: "https://x/api/bot",
    appUrl: "https://app.example/",
  });
  expect(done).toEqual({ ok: true, done: 6 });
  expect(all.calls.filter((c) => c.token === CABINET).map((c) => c.method)).toEqual(["setChatMenuButton"]);
  expect(all.calls.filter((c) => c.token === CLIENT)).toHaveLength(5);

  const failing = fakeFetch((method) =>
    method === "setWebhook"
      ? { status: 400, json: { ok: false, description: "Bad Request: bad webhook: HTTPS url must be provided" } }
      : { status: 200, json: { ok: true, result: true } }
  );
  const r = await setupSalonBots({
    fetch: failing.f,
    apiUrl: API,
    tokens: { client: CLIENT, cabinet: "" },
    slug: "anna",
    webhookSecret: "hook-secret",
    webhookBase: "https://x/api/bot",
    appUrl: "https://app.example/",
  });
  expect(r).toEqual({ ok: false, done: 3, error: "setWebhook: 400 Bad Request: bad webhook: HTTPS url must be provided" });
  expect(failing.calls).toHaveLength(4);
  expect(JSON.stringify(r)).not.toContain("hook-secret");
});

test("botCall: не-JSON и сеть — понятная ошибка без исключения", async () => {
  const f = async () => new Response("<html>bad gateway</html>", { status: 502 });
  expect(await botCall({ fetch: f, apiUrl: API, token: CLIENT, method: "getMe" })).toEqual({
    ok: false,
    status: 502,
    error: "getMe: 502",
  });
});

test.describe("ссылка для мастера в боте клиента", () => {
  const CODE = "0123456789abcdef0123456789abcdef";
  const msg = (text, over = {}) => ({
    message: { chat: { id: 77, type: "private" }, from: { id: 5001 }, text, ...over },
  });

  test("masterClaimUpdate: только /start m_<32 hex> в личном чате", () => {
    expect(masterClaimUpdate(msg(`/start m_${CODE}`))).toEqual({ code: CODE, telegramId: 5001, chatId: 77 });
    expect(masterClaimUpdate(msg(`/start@anna_bot m_${CODE}`))?.code).toBe(CODE);
    for (const text of [`/start c_${CODE}`, `/start m_${CODE.slice(1)}`, `/start m_${CODE.toUpperCase()}`, "/start", "m_x"]) {
      expect(masterClaimUpdate(msg(text))).toBeNull();
    }
    expect(masterClaimUpdate(msg(`/start m_${CODE}`, { chat: { id: 1, type: "group" } }))).toBeNull();
    expect(masterClaimUpdate({ callback_query: { data: `m_${CODE}` } })).toBeNull();
  });

  test("masterClaimReplies: готово — кнопка кабинета; остальное — текст", () => {
    const intent = { code: CODE, telegramId: 5001, chatId: 77 };
    const [done] = masterClaimReplies(intent, "claimed", { cabinetUrl: "https://app.example/admin.html?salon=anna" });
    expect(done.method).toBe("sendMessage");
    expect(done.body.chat_id).toBe(77);
    expect(done.body.reply_markup.inline_keyboard[0][0]).toEqual({
      text: "Открыть кабинет",
      web_app: { url: "https://app.example/admin.html?salon=anna" },
    });
    expect(masterClaimReplies(intent, "already")[0].body.reply_markup).toBeUndefined();
    // other_salon база больше не отвечает (аккаунт — на салон): общий текст сбоя.
    expect(masterClaimReplies(intent, "other_salon")[0].body.text).not.toContain("другого мастера");
    expect(masterClaimReplies(intent, "invalid")[0].body.text).toContain("недействительна");
    expect(masterClaimReplies(intent, null)[0].body.text).toContain("ещё раз");
  });
});
