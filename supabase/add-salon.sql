-- ═══════════════════════════════════════════════════════════════
--  Новый салон (мастер) — выполняется руками в SQL Editor, после
--  supabase/schema.sql. Подставьте значения и выполните: салон и строка
--  настроек появятся в одной транзакции (owner_create_salon в schema.sql —
--  та же функция, что у кнопки «+ Мастер» консоли владельцев).
--  (То же и больше — npm run add-master, см. scripts/add-master.mjs.)
--
--  Перед этим в @BotFather у мастера — свой бот клиента (и, если нужен,
--  отдельный бот кабинета; можно один и тот же). Адреса мини-аппов ботов:
--    клиент:  https://<хостинг>/?salon=<slug>
--    кабинет: https://<хостинг>/admin.html?salon=<slug>
--  По slug api/auth выбирает, какими токенами проверять initData, —
--  без него вход в этот салон не пройдёт (401).
--
--  Токены ботов в базу не пишутся. Допишите салон в секрет функций
--  SALON_BOTS (Dashboard → Edge Functions → Secrets) — весь JSON целиком,
--  с прежними салонами:
--    "<slug>": { "client": "<токен бота клиента>",
--                "cabinet": "<токен бота кабинета, если он другой>",
--                "webhook_secret": "<A–Z a–z 0–9 _ -, 1–256>" }
--  Формат и проверки — supabase/functions/_shared/salon-bots.js.
--
--  Потом:
--    1. Мастер открывает кабинет своим ботом. С Telegram id мастера
--       (третий аргумент ниже) роль выдаётся сама при этом входе; без
--       него она увидит «Нет доступа» — тогда роль руками:
--         update public.profiles set role = 'master'
--          where telegram_id = <Telegram id мастера> and salon_id = <id салона>;
--    2. Вебхук бота клиента: CLIENT_BOT_SALON=<slug> с токеном и секретом
--       из SALON_BOTS — node scripts/setup-client-bot.mjs.
--    3. Услуги, адрес и график мастер заводит в кабинете.
-- ═══════════════════════════════════════════════════════════════

select public.owner_create_salon(
  'salon-slug',   -- a–z 0–9 -, 2–32 символа
  'Имя мастера',  -- 1–40 символов
  null            -- Telegram id мастера (у @userinfobot) или null
) as salon_id;

select id, slug from public.salons order by id;
