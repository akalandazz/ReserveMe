// Настройка бота консоли владельцев в Telegram — вручную, один раз (и после
// смены адреса консоли):
//   • кнопка меню открывает owner.html как мини-апп (setChatMenuButton);
//   • описание в пустом чате и строка профиля;
//   • команд нет (setMyCommands []) — у бота одна кнопка.
// Вебхука у бота нет: он ничего не читает, консоль — только мини-апп.
//
// Токен — только из окружения, в репозиторий не пишется. Тот же токен —
// секрет функции OWNER_BOT_TOKEN (Dashboard → Edge Functions → Secrets):
//   TELEGRAM_OWNER_BOT_TOKEN=… OWNER_APP_URL=https://<хост>/owner.html \
//     node scripts/setup-owner-bot.mjs
//
// Кто может открыть консоль — не здесь: Telegram id владельцев в таблице
// public.owners (SQL Editor). Кнопку увидит любой, кто напишет боту, но без своего
// id в списке он получит «Нет доступа» и ни одной цифры.

const env = (name) => process.env[name]?.trim() ?? "";

const TOKEN = env("TELEGRAM_OWNER_BOT_TOKEN");
const APP_URL = env("OWNER_APP_URL");

if (!/^[0-9]+:[A-Za-z0-9_-]+$/.test(TOKEN) || !/^https:\/\/\S+$/.test(APP_URL)) {
  console.error("Нужны TELEGRAM_OWNER_BOT_TOKEN (токен от @BotFather) и OWNER_APP_URL (https://…/owner.html).");
  process.exit(1);
}

async function call(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) throw new Error(`${method}: ${json.description ?? res.status}`);
  console.log(`✓ ${method}`);
}

await call("setChatMenuButton", {
  menu_button: { type: "web_app", text: "Консоль", web_app: { url: APP_URL } },
});
await call("setMyDescription", {
  description: "Консоль владельцев мини-аппа: мастера и их записи по месяцам. Откройте кнопкой «Консоль» внизу.",
});
await call("setMyShortDescription", { short_description: "Мастера и записи по месяцам" });
await call("setMyCommands", { commands: [] });
