#!/usr/bin/env node
// Вход «как из Telegram» в локальной разработке — в свой салон «sandbox».
//
// Печатает адрес вида http://localhost:5173/admin.html?salon=sandbox#tgWebAppData=…:
// SDK Telegram (тег <script> в index/admin/owner.html) берёт initData из
// фрагмента адреса, а приложение отправляет его в /api/auth как обычно.
// initData подписан ненастоящими токенами — их знает только ЛОКАЛЬНЫЙ стек
// (npx supabase start), проект их не примет.
//
// Разработка идёт в отдельном салоне sandbox (мастер «Ирина Тестова»), не
// в «main»/«beta» — те принадлежат интеграционным тестам. Один раз:
//   npm run dev:login -- --setup          → салон, его боты (в локальном
//                                            Vault), мастер, услуги, владелец
// Потом:
//   npm run dev:login                     → клиент (Олег, 700000201)
//   npm run dev:login -- cabinet          → мастер (Ирина, 700000101)
//   npm run dev:login -- owner            → владелец (700000901)
//   npm run dev:login -- client --id 700000202 --name Анна   → ещё один клиент
//
// Один аккаунт — один салон: id, уже вошедший в другой салон, получит 403.
// Ссылка живёт час (INITDATA_MAX_AGE_SECONDS в api/auth) — потом новую.
// Отказывается работать, если VITE_SUPABASE_URL (как его прочтёт Vite)
// смотрит не на localhost: локальная разработка не должна писать в прод.
// ⚠️ Интеграционные тесты стирают все записи и клиентов, в том числе
// салона sandbox; сам салон, услуги и аккаунты остаются.

import { execSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

const ROOT = resolve(import.meta.dirname, "..");
const APPS = { client: "", cabinet: "admin.html", owner: "owner.html" };
const LOCAL_URL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/;

// Салон для разработки. Токены ненастоящие и живут только в локальном Vault
// (их кладёт --setup); id ботов не пересекаются с тестовыми (111111…555555,
// 999001/999002 в e2e/owner).
const DEV = {
  slug: "sandbox",
  masterName: "Ирина Тестова",
  bots: {
    client: "900101:local-dev-sandbox-client-bot",
    clientUsername: "sandbox_dev_client_bot",
    cabinet: "900102:local-dev-sandbox-cabinet-bot",
    cabinetUsername: "sandbox_dev_cabinet_bot",
    webhookSecret: "local-dev-sandbox-webhook",
  },
  services: [
    { id: "manicure", emoji: "💅", name: "Маникюр", price: 1500, duration: 90, sort: 1 },
    { id: "pedicure", emoji: "🦶", name: "Педикюр", price: 2500, duration: 120, sort: 2, note: "С покрытием" },
    { id: "brows", emoji: "✨", name: "Брови", price: 900, duration: 45, sort: 3 },
  ],
};
// Аккаунты по умолчанию — свои для каждого приложения.
const USERS = {
  client: { id: 700000201, name: "Олег" },
  cabinet: { id: 700000101, name: "Ирина" },
  owner: { id: 700000901, name: "Владелец" },
};

function fail(msg) {
  console.error(`dev-login: ${msg}`);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    setup: { type: "boolean" },
    salon: { type: "string", default: DEV.slug },
    id: { type: "string" },
    name: { type: "string" },
    username: { type: "string" },
    port: { type: "string", default: "5173" },
    help: { type: "boolean", short: "h" },
  },
});

if (values.help) {
  console.log(`npm run dev:login -- --setup        (один раз: салон ${DEV.slug} на локальном стеке)
npm run dev:login -- [client|cabinet|owner] [--id N] [--name Имя] [--username login]
                       [--salon ${DEV.slug}|main|beta] [--port 5173]`);
  process.exit(0);
}

// ── Куда смотрит фронтенд: тот же порядок, что у `vite` (режим development) ──
function readEnvFile(name) {
  const path = resolve(ROOT, name);
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

function assertLocalFrontend() {
  let url = process.env.VITE_SUPABASE_URL;
  let from = "переменная окружения";
  if (!url) {
    for (const f of [".env.development.local", ".env.development", ".env.local", ".env"]) {
      const v = readEnvFile(f).VITE_SUPABASE_URL;
      if (v) {
        url = v;
        from = f;
        break;
      }
    }
  }
  if (!url) fail("VITE_SUPABASE_URL не задан — создайте .env.local (см. ниже)");
  if (!LOCAL_URL.test(url)) {
    fail(
      `VITE_SUPABASE_URL = ${url} (из ${from}) — это не локальный стек.\n` +
        "  Создайте .env.local с адресом и anon-ключом из `npx supabase status -o env`:\n" +
        "    VITE_SUPABASE_URL=http://127.0.0.1:54321\n" +
        "    VITE_SUPABASE_ANON_KEY=<ANON_KEY>",
    );
  }
}

// Ненастоящие токены main/beta и бота владельца — из supabase/config.toml.
const toml = readFileSync(resolve(ROOT, "supabase/config.toml"), "utf8");
function tomlSecret(name) {
  const m = toml.match(new RegExp(`^${name}\\s*=\\s*(?:'([^']*)'|"([^"]*)")`, "m"));
  return m ? (m[1] ?? m[2]) : null;
}

assertLocalFrontend();
if (values.setup) {
  if (positionals.length) fail("--setup не принимает приложение");
  await setup();
  process.exit(0);
}

const app = positionals[0] ?? "client";
if (!(app in APPS)) fail(`неизвестное приложение «${app}» — client, cabinet или owner`);
if (positionals.length > 1) fail(`лишние аргументы: ${positionals.slice(1).join(" ")}`);

const id = values.id === undefined ? USERS[app].id : Number(values.id);
if (!Number.isSafeInteger(id) || id <= 0) fail(`--id должен быть положительным целым, а не «${values.id}»`);
const slug = values.salon;
if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(slug)) fail(`--salon: недопустимый slug «${slug}»`);
const port = Number(values.port);
if (!Number.isInteger(port) || port <= 0 || port > 65535) fail(`--port: «${values.port}»`);

// ── Токен бота: sandbox — свой; main/beta и бот владельца — из config.toml ──
let token;
if (app === "owner") {
  token = tomlSecret("OWNER_BOT_TOKEN");
  if (!token) fail("в supabase/config.toml нет OWNER_BOT_TOKEN");
} else {
  let bots;
  if (slug === DEV.slug) {
    bots = DEV.bots;
  } else {
    const raw = tomlSecret("SALON_BOTS");
    bots = raw ? JSON.parse(raw)[slug] : null;
    if (!bots) fail(`нет ботов салона «${slug}»: есть ${DEV.slug} и салоны SALON_BOTS из supabase/config.toml`);
  }
  // Кабинет входит своим ботом; без него — ботом клиента (как и /api/auth).
  token = app === "cabinet" ? (bots.cabinet || bots.client) : bots.client;
}

// ── initData, подписанный так же, как это делает Telegram ──
const user = {
  id,
  first_name: values.name ?? (values.id === undefined ? USERS[app].name : "Dev"),
  username: values.username ?? `dev_${id}`,
  language_code: "ru",
  allows_write_to_pm: true,
};
const fields = {
  auth_date: String(Math.floor(Date.now() / 1000)),
  query_id: "AAE-dev-login",
  user: JSON.stringify(user),
};
const dataCheckString = Object.keys(fields)
  .sort()
  .map((k) => `${k}=${fields[k]}`)
  .join("\n");
const secret = createHmac("sha256", "WebAppData").update(token).digest();
const hash = createHmac("sha256", secret).update(dataCheckString).digest("hex");
const initData = new URLSearchParams({ ...fields, hash }).toString();

const query = app !== "owner" && slug !== "main" ? `?salon=${slug}` : "";
const hashPart = new URLSearchParams({
  tgWebAppData: initData,
  tgWebAppVersion: "8.0",
  tgWebAppPlatform: "tdesktop",
}).toString();

console.log(`http://localhost:${port}/${APPS[app]}${query}#${hashPart}`);

// Подсказки — в stderr, чтобы `$(npm run -s dev:login)` давал чистый адрес.
console.error(
  `\n${user.first_name} (${id}, @${user.username}) → ${app}` +
    (app === "owner" ? "" : `, салон ${slug}`) +
    ". Ссылка действует 1 час." +
    (slug === DEV.slug || app === "owner" ? "" : "\n⚠️ Салон тестов — его записи и клиентов стирают интеграционные тесты."),
);

// ── --setup: салон sandbox на локальном стеке, идемпотентно ──────────
async function setup() {
  let status;
  try {
    // Строка без аргументов извне — shell нужен Windows, чтобы найти npx.cmd.
    status = execSync("npx supabase status -o env", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString();
  } catch {
    fail("локальный стек не отвечает — запустите `npx supabase start` (Docker)");
  }
  const env = Object.fromEntries(
    [...status.matchAll(/^([A-Z_]+)="?([^"\r\n]*)"?$/gm)].map((m) => [m[1], m[2]]),
  );
  const url = env.API_URL;
  const key = env.SERVICE_ROLE_KEY;
  if (!url || !key) fail("`npx supabase status -o env` не дал API_URL и SERVICE_ROLE_KEY");
  if (!LOCAL_URL.test(url)) fail(`API_URL = ${url} — не локальный стек`);

  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  async function must(what, q) {
    const { data, error } = await q;
    if (error) fail(`${what}: ${error.message}`);
    return data;
  }
  const ok = (m) => console.log(`✓ ${m}`);
  const master = USERS.cabinet.id;

  // 1. Салон (+ настройки по умолчанию) и Telegram id мастера: роль выдаст
  //    profiles_grant_master при её первом входе.
  let salon = await must("salons", db.from("salons").select("id").eq("slug", DEV.slug).maybeSingle());
  if (salon) {
    await must("owner_set_master", db.rpc("owner_set_master", { p_id: salon.id, p_master_telegram_id: master }));
    ok(`салон ${DEV.slug} уже есть (id ${salon.id}), мастер — ${master}`);
  } else {
    const sid = await must(
      "owner_create_salon",
      db.rpc("owner_create_salon", { p_slug: DEV.slug, p_master_name: DEV.masterName, p_master_telegram_id: master }),
    );
    salon = { id: sid };
    ok(`салон ${DEV.slug} создан (id ${sid}), мастер «${DEV.masterName}» — ${master}`);
  }

  // 2. Боты — в локальный Vault, той же функцией, что у консоли владельцев.
  //    Telegram их не знает, поэтому настройку (вебхук, меню) отмечаем
  //    выполненной сами — иначе консоль просит «Настроить».
  const ownerBotId = Number((tomlSecret("OWNER_BOT_TOKEN") ?? "0").split(":")[0]);
  const saved = await must(
    "owner_set_salon_bots",
    db.rpc("owner_set_salon_bots", {
      p_id: salon.id,
      p_client: DEV.bots.client,
      p_client_username: DEV.bots.clientUsername,
      p_cabinet: DEV.bots.cabinet,
      p_cabinet_username: DEV.bots.cabinetUsername,
      p_webhook_secret: DEV.bots.webhookSecret,
      p_owner_bot_id: ownerBotId,
    }),
  );
  if (saved?.status !== "ok") fail(`owner_set_salon_bots: ${JSON.stringify(saved)}`);
  await must(
    "owner_bot_setup_result",
    db.rpc("owner_bot_setup_result", { p_id: salon.id, p_ok: true, p_error: "" }),
  );
  ok(`боты @${DEV.bots.clientUsername} / @${DEV.bots.cabinetUsername} (локальный Vault)`);

  // 3. Прайс — чтобы клиенту было что выбрать.
  await must(
    "services",
    db.from("services").upsert(
      DEV.services.map((s) => ({ salon_id: salon.id, note: "", ...s })),
      { onConflict: "salon_id,id" },
    ),
  );
  ok(`услуги: ${DEV.services.map((s) => s.name).join(", ")}`);

  // 4. Владелец для консоли.
  await must(
    "owners",
    db.from("owners").upsert({ telegram_id: USERS.owner.id, note: "dev" }, { onConflict: "telegram_id", ignoreDuplicates: true }),
  );
  ok(`владелец ${USERS.owner.id}`);
  console.log("\nГотово: npm run dev, затем npm run dev:login -- cabinet | client | owner");
}
