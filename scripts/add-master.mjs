// Добавить мастера (салон) по конфигу — запускается вручную. Обычно это
// не нужно: консоль владельцев (owner.html) подключает мастера сама —
// «Подключить мастера», токены ботов, ссылка для мастера. Скрипт — для
// конфига с услугами, графиком и адресом разом:
//
//   SUPABASE_URL=https://<проект>.supabase.co SUPABASE_SERVICE_ROLE_KEY=… \
//   npm run add-master -- masters/anna.json [--dry-run] [--no-legacy-bots]
//
// Пока у других салонов нет ботов в Vault (они могут быть ещё в старом
// секрете SALON_BOTS, который скрипт не видит), он отказывается писать —
// сначала «Перенести» в консоли владельцев (см. шаг 0 ниже).
//
// Конфиг — masters/example.json (разбор и проверки — scripts/master-config.mjs).
// Шаги, и каждый можно повторить — запуск идемпотентен, правьте конфиг и
// запускайте снова:
//   1. салон (public.salons) по slug — найти или завести;
//   2. боты салона — в Supabase Vault, как из консоли: getMe по каждому
//      токену, затем owner_set_salon_bots (бот, уже занятый другим салоном,
//      или бот консоли владельцев — отказ; OWNER_BOT_TOKEN в окружении —
//      чтобы это проверить);
//   3. настройки (settings): новый салон — с графиком по умолчанию, уже
//      существующий — только поля, которые есть в конфиге;
//   4. услуги из конфига (по id; остальные услуги салона не трогаются);
//   5. роль мастера: master.telegramId записывается в салон
//      (salons.master_telegram_id) — уже входил в ЭТОТ салон, роль сразу,
//      нет — при его первом входе в кабинет, без второго запуска;
//   6. Telegram — те же вызовы, что у консоли (_shared/bot-setup.js):
//      описание и команды бота клиента, вебхук (telegram.webhookUrl —
//      …/functions/v1/api/bot), кнопки меню на мини-апп салона
//      (telegram.appUrl).
//
// Service-role ключ — только из окружения, в конфиг не пишется. Конфиг с
// токенами — тоже секрет: masters/*.json в .gitignore. В вывод не попадает
// ни один токен.

import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { botIdOf, checkBot, setupSalonBots } from "../supabase/functions/_shared/bot-setup.js";
import {
  DEFAULT_TIME_OF_DAY,
  DEFAULT_WORKING_HOURS,
  parseMasterConfig,
  salonAppUrl,
} from "./master-config.mjs";

const env = (name) => process.env[name]?.trim() ?? "";
const API_URL = (env("TELEGRAM_API_URL") || "https://api.telegram.org").replace(/\/$/, "");
const tg = { fetch: (...a) => fetch(...a), apiUrl: API_URL, timeoutMs: 15_000 };

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const noLegacyBots = args.includes("--no-legacy-bots");
const file = args.find((a) => !a.startsWith("--"));
for (const gone of ["--write-secret", "--bots-file"]) {
  if (args.includes(gone)) {
    console.error(`✗ ${gone} больше нет: боты салона теперь в Supabase Vault (их пишет этот скрипт или консоль владельцев).`);
    process.exit(1);
  }
}

/** Остановка с понятным текстом. Не process.exit(): у supabase-js ещё открыты
 *  сокеты, и выход посреди них роняет Node на Windows (UV_HANDLE_CLOSING). */
class Fail extends Error {}
function fail(message) {
  throw new Fail(message);
}

const ok = (message) => console.log(`✓ ${message}`);
const note = (message) => console.log(`  ${message}`);

/** getMe по токену: логин бота или выход с понятной ошибкой. */
async function botOrFail(token, what) {
  const me = await checkBot({ ...tg, token });
  if (!me.ok) {
    fail(me.reason === "network" ? `${what}: Telegram не ответил` : `${what}: токен не принят Telegram (${me.error})`);
  }
  return me.username;
}

main().catch((e) => {
  console.error(`✗ ${e instanceof Fail ? e.message : e?.stack ?? e}`);
  process.exitCode = 1;
});

async function main() {
  if (!file) fail("Укажите конфиг: npm run add-master -- masters/<имя>.json [--dry-run]");

  let raw;
  try {
    raw = JSON.parse(await readFile(file, "utf8"));
  } catch (e) {
    fail(`${file}: ${e.code === "ENOENT" ? "файл не найден" : `не JSON (${e.message})`}`);
  }

  const { errors, plan } = parseMasterConfig(raw);
  if (errors.length) fail(`${file}: ошибки в конфиге\n${errors.map((e) => `  • ${e}`).join("\n")}`);

  const ownerBotId = botIdOf(env("OWNER_BOT_TOKEN"));
  if (ownerBotId && [botIdOf(plan.bots.client), botIdOf(plan.bots.cabinet)].includes(ownerBotId)) {
    fail("боты: это бот консоли владельцев — у салона должен быть свой");
  }

  // Боты — до любой записи: отказ (неверный токен) не оставит пустой салон.
  const clientUsername = await botOrFail(plan.bots.client, "бот клиента");
  const cabinetUsername = plan.bots.cabinet ? await botOrFail(plan.bots.cabinet, "бот кабинета") : "";

  if (dryRun) {
    const telegramSteps = [plan.telegram.appUrl && "кнопки меню", plan.telegram.webhookUrl && "вебхук"];
    ok(`${file}: конфиг в порядке (--dry-run — в базу ничего не пишется)`);
    note(`салон: ${plan.slug}, мастер: ${plan.settings.master_name}`);
    note(`боты: клиента @${clientUsername}${cabinetUsername ? `, кабинета @${cabinetUsername}` : " (он же кабинет)"}`);
    note(`настройки: ${Object.keys(plan.settings).join(", ")}`);
    note(`услуги: ${plan.services.map((s) => s.id).join(", ") || "—"}`);
    note(`роль мастера: ${plan.telegramId ? `Telegram id ${plan.telegramId}` : "— (нет master.telegramId)"}`);
    note(`Telegram: ${telegramSteps.filter(Boolean).join(", ") || "—"}`);
    return;
  }

  const SUPABASE_URL = env("SUPABASE_URL");
  const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!/^https?:\/\//.test(SUPABASE_URL) || !SERVICE_KEY) {
    fail("Нужны SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в окружении (Dashboard → Project Settings → API).");
  }

  const db = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  /** Результат запроса или выход с понятной ошибкой. */
  async function must(what, query) {
    const { data, error } = await query;
    if (error) fail(`${what}: ${error.message}${error.details ? ` (${error.details})` : ""}`);
    return data;
  }

  // ─── 0. Старый секрет SALON_BOTS ────────────────────────────────
  // Его скрипт прочитать не может (это секрет функций), а значит, не может
  // и проверить, что этот бот не занят салоном, который ещё живёт на нём:
  // owner_set_salon_bots видит только Vault. Поэтому, пока у других салонов
  // нет ботов в Vault, — отказ до любой записи: сначала «Перенести» в
  // консоли владельцев. --no-legacy-bots — подтверждение, что в SALON_BOTS
  // этих салонов нет (их боты ещё не подключены вовсе).
  const [allSalons, inVault] = await Promise.all([
    must("salons", db.from("salons").select("id, slug")),
    must("salon_bot_secrets", db.from("salon_bot_secrets").select("salon_id")),
  ]);
  const withBots = new Set(inVault.map((r) => r.salon_id));
  const legacy = allSalons.filter((s) => s.slug !== plan.slug && !withBots.has(s.id)).map((s) => s.slug);
  if (legacy.length && !noLegacyBots) {
    fail(
      `у салонов ${legacy.map((s) => `«${s}»`).join(", ")} нет ботов в Vault — возможно, они ещё в секрете ` +
        "SALON_BOTS, и занятый там бот здесь не распознать. Нажмите «Перенести» в консоли владельцев " +
        "(или подключите их ботов там) и запустите снова; если SALON_BOTS их не содержит — --no-legacy-bots."
    );
  }

  // ─── 1. Салон ───────────────────────────────────────────────────
  let salon = await must(
    "salons",
    db.from("salons").select("id, slug").eq("slug", plan.slug).maybeSingle()
  );

  if (salon) {
    ok(`салон «${plan.slug}» уже есть (id ${salon.id}) — обновляю`);
    // Telegram id мастера — в салон: роль выдастся сама при её первом
    // входе (profiles_grant_master), а если она уже входила — сразу.
    if (plan.telegramId) {
      await must(
        "owner_set_master",
        db.rpc("owner_set_master", { p_id: salon.id, p_master_telegram_id: plan.telegramId })
      );
    }
  } else {
    // Салон и настройки по умолчанию — та же функция, что у консоли
    // владельцев (owner_create_salon в schema.sql); шаг 3 дальше
    // дописывает настройки из конфига.
    const id = await must(
      "owner_create_salon",
      db.rpc("owner_create_salon", {
        p_slug: plan.slug,
        p_master_name: plan.settings.master_name,
        p_master_telegram_id: plan.telegramId ?? null,
      })
    );
    salon = { id, slug: plan.slug };
    ok(`салон «${plan.slug}» создан (id ${salon.id})`);
  }

  // ─── 2. Боты ────────────────────────────────────────────────────
  const saved = await must(
    "owner_set_salon_bots",
    db.rpc("owner_set_salon_bots", {
      p_id: salon.id,
      p_client: plan.bots.client,
      p_client_username: clientUsername,
      p_cabinet: plan.bots.cabinet ?? "",
      p_cabinet_username: cabinetUsername,
      // Прежний secret_token остаётся, если бот клиента тот же (см. функцию).
      p_webhook_secret: plan.bots.webhookSecret || randomBytes(32).toString("base64url"),
      p_owner_bot_id: ownerBotId,
    })
  );
  if (saved?.status === "bot_taken") fail("боты: этот бот уже подключён к другому салону — у каждого салона свой");
  if (saved?.status === "owner_bot") fail("боты: это бот консоли владельцев — у салона должен быть свой");
  if (saved?.status !== "ok") fail(`боты: ${saved?.status ?? "нет ответа"}`);
  ok(`боты в Vault: клиента @${clientUsername}${cabinetUsername ? `, кабинета @${cabinetUsername}` : " (он же бот кабинета)"}`);

  // ─── 3. Настройки ───────────────────────────────────────────────
  // client_bot_username уже записал owner_set_salon_bots.
  const hasSettings = await must(
    "settings",
    db.from("settings").select("salon_id").eq("salon_id", salon.id).maybeSingle()
  );
  const settings = { ...plan.settings };
  if (hasSettings) {
    await must("settings: обновление", db.from("settings").update(settings).eq("salon_id", salon.id));
    ok(`настройки обновлены: ${Object.keys(settings).join(", ")}`);
  } else {
    await must(
      "settings: создание",
      db.from("settings").insert({
        salon_id: salon.id,
        working_hours: DEFAULT_WORKING_HOURS,
        time_of_day: DEFAULT_TIME_OF_DAY,
        client_bot_username: clientUsername,
        ...settings,
      })
    );
    ok(`настройки созданы${settings.working_hours ? "" : " (график по умолчанию: пн–пт 10–19)"}`);
  }

  // ─── 4. Услуги ──────────────────────────────────────────────────
  if (plan.services.length) {
    await must(
      "services",
      db
        .from("services")
        .upsert(plan.services.map((s) => ({ salon_id: salon.id, ...s })), { onConflict: "salon_id,id" })
    );
    ok(`услуги: ${plan.services.map((s) => s.id).join(", ")}`);
  } else {
    note("услуг в конфиге нет — мастер заведёт их в кабинете (без услуг записаться нельзя)");
  }

  // ─── 5. Роль мастера ────────────────────────────────────────────
  let roleDone = false;
  if (plan.telegramId) {
    const prof = await must(
      "profiles",
      db.from("profiles").select("id, salon_id, role").eq("telegram_id", plan.telegramId).maybeSingle()
    );
    if (!prof) {
      note(`роль: Telegram id ${plan.telegramId} ещё не входил — роль выдастся сама, когда он откроет свой кабинет`);
      roleDone = true;
    } else if (prof.salon_id !== salon.id) {
      fail(
        `роль: аккаунт Telegram id ${plan.telegramId} уже в другом салоне (id ${prof.salon_id}) — один аккаунт, один салон`
      );
    } else {
      if (prof.role !== "master") {
        await must("profiles: роль", db.from("profiles").update({ role: "master" }).eq("id", prof.id));
      }
      ok("роль мастера выдана");
      roleDone = true;
    }
  } else {
    note("роль: нет master.telegramId — выдайте мастеру ссылку из консоли владельцев («Ссылка для мастера»)");
  }

  // ─── 6. Telegram ────────────────────────────────────────────────
  if (plan.telegram.webhookUrl || plan.telegram.appUrl) {
    const rows = await must("salon_bot_tokens", db.rpc("salon_bot_tokens", { p_id: salon.id }));
    const t = rows?.[0];
    if (!t?.client) fail("боты: в Vault не нашлись — запустите ещё раз");
    const r = await setupSalonBots({
      ...tg,
      tokens: { client: t.client, cabinet: t.cabinet },
      slug: plan.slug,
      webhookSecret: t.webhook_secret,
      webhookBase: plan.telegram.webhookUrl,
      appUrl: plan.telegram.appUrl,
    });
    await must(
      "owner_bot_setup_result",
      db.rpc("owner_bot_setup_result", { p_id: salon.id, p_ok: r.ok, p_error: r.ok ? "" : r.error })
    );
    if (!r.ok) fail(`Telegram: ${r.error}`);
    const steps = [plan.telegram.webhookUrl && "описание, команды и вебхук", plan.telegram.appUrl && "кнопки меню"];
    ok(`Telegram: ${steps.filter(Boolean).join(", ")}`);
  }

  // ─── Итог ───────────────────────────────────────────────────────
  console.log("");
  ok(`мастер «${plan.settings.master_name}» — салон «${plan.slug}» (id ${salon.id})`);
  if (plan.telegram.appUrl) {
    note(`мини-апп клиента: ${salonAppUrl(plan.telegram.appUrl, plan.slug)}`);
    note(
      `кабинет:          ${salonAppUrl(plan.telegram.appUrl, plan.slug, { cabinet: true })}` +
        (plan.bots.cabinet ? "" : "  (один бот — открывать по этой ссылке)")
    );
  } else {
    note("telegram.appUrl не задан — кнопки меню ботов не настроены (консоль владельцев → «Повторить настройку»)");
  }
  if (!roleDone) note("осталось: роль мастера — ссылка из консоли владельцев или master.telegramId");
}
