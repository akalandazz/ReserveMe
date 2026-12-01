-- ═══════════════════════════════════════════════════════════════
--  Схема и начальные данные мини-аппа.
--
--  Выполняется целиком в SQL Editor проекта Supabase:
--  https://supabase.com/dashboard/project/jqvtowurygmlhjrzeyba/sql/new
--
--  Файл лежит в репозитории намеренно: раньше весь контент салона был
--  в src/data.js под гитом, теперь он живёт в облаке. Эта схема вместе
--  с сидом — единственный способ воссоздать проект с нуля.
--
--  Вход — только через Telegram: Edge Function api/auth
--  (supabase/functions/api/auth.ts) проверяет подпись initData токеном
--  бота и выдаёт обычную сессию Supabase аккаунту, привязанному к
--  Telegram user id (profiles.telegram_id). Паролей и писем нет.
--
--  ⚠️ После выполнения — шаги в дашборде:
--    1. Authentication → Sign In / Providers: ВЫКЛЮЧИТЬ «Allow new users
--       to sign up» и сам провайдер Email — вход по паролю и письмом
--       становится невозможен. Функции это не мешает: admin generateLink
--       + verifyOtp работают и с выключенным провайдером (проверено на
--       локальном стеке, supabase/config.toml: [auth.email] enable_signup
--       = false → «Email logins are disabled»). После деплоя войдите один
--       раз из Telegram; если вход не проходит — включите провайдер обратно,
--       оставив регистрацию выключенной.
--    2. Authentication → Anonymous Sign-ins — выключить.
--    3. Токены ботов всех салонов — в секрете функций SALON_BOTS
--       (Edge Functions → Secrets; формат —
--       supabase/functions/_shared/salon-bots.js). В базе их нет.
--    4. Мастер один раз открывает кабинет (увидит «Нет доступа»), затем
--       роль выдаётся руками — сниппет над is_master() ниже.
--  Салонов (мастеров) может быть несколько — каждый видит только своё,
--  см. блок «Салоны».
--  Даже при открытой регистрации чужой e-mail-аккаунт ничего не может:
--  каждое право проверяет is_telegram_user() — telegram_id в app_metadata
--  JWT (его пишет только service role) и в profiles.
-- ═══════════════════════════════════════════════════════════════

-- ─── Настройки: ровно одна строка на салон ─────────────────────
--  id = 1 — форма до салонов; блок «Салоны» ниже заменяет id на salon_id.
create table if not exists public.settings (
  id                 smallint primary key default 1 check (id = 1),
  master_name        text    not null check (length(btrim(master_name)) between 1 and 40),
  -- Пустая строка = логин не задан: кнопки отправки заявок покажут предупреждение.
  master_username    text    not null default '' check (master_username ~ '^[A-Za-z0-9_]{0,32}$'),
  master_phone       text    not null default '',
  slot_step_minutes  integer not null default 30  check (slot_step_minutes in (5, 10, 15, 20, 30, 60)),
  booking_days_ahead integer not null default 14  check (booking_days_ahead between 1 and 60),
  min_lead_minutes   integer not null default 120 check (min_lead_minutes between 0 and 10080),
  working_hours_text text    not null default '',
  address            text    not null default '',
  landmark           text    not null default '',
  transport          text    not null default '',
  map_url            text    not null default '',
  -- {"0": null, "1": {"from":"10:00","to":"19:00"}, … "6": …}
  -- 0 = воскресенье … 6 = суббота. null — выходной.
  -- "to" — время ОКОНЧАНИЯ работы: услуга должна успеть закончиться до него.
  working_hours      jsonb   not null,
  -- [{"id":"morning","label":"Утро (10:00–13:00)"}, …] — для листа ожидания.
  time_of_day        jsonb   not null,
  updated_at         timestamptz not null default now()
);

-- За сколько часов до начала бот напоминает клиенту о подтверждённой
-- записи (claim_due_reminders, Edge Function send-reminders). 0 —
-- напоминания выключены для всего салона. Правит мастер в кабинете.
alter table public.settings add column if not exists reminder_hours integer not null default 24;
alter table public.settings drop constraint if exists settings_reminder_hours_check;
alter table public.settings add constraint settings_reminder_hours_check
  check (reminder_hours between 0 and 72);

-- Логин бота клиента (без @): приглашение клиенту, которого нет в
-- приложении, — ссылка t.me/<бот>?start=c_<код> в чате мастера с ним
-- (create_client_invite ниже). Пусто — такую ссылку не собрать. Заполняет
-- npm run add-master (getMe бота клиента), правит мастер в «Настройках».
-- Тот же формат проверяет validateSettingsFields() в src/admin/api.js.
alter table public.settings add column if not exists client_bot_username text not null default '';
alter table public.settings drop constraint if exists settings_client_bot_username_check;
alter table public.settings add constraint settings_client_bot_username_check
  check (client_bot_username ~ '^[A-Za-z0-9_]{0,32}$');

-- ─── Услуги ────────────────────────────────────────────────────
--  id — text, а не uuid: сохранённые у клиентов заявки ссылаются на
--  услугу по нему (короткий ключ "s"), и по нему же достаётся название
--  давно прошедшей записи. uuid осиротил бы всю историю.
create table if not exists public.services (
  id         text primary key check (id ~ '^[a-z][a-z0-9_]{1,31}$'),
  emoji      text    not null default '💅',
  name       text    not null check (length(btrim(name)) between 1 and 80),
  -- integer, а не numeric: PostgREST отдаёт numeric строкой JSON,
  -- и цена утекла бы в запись клиента как "70".
  -- Рубли. Граница переопределяется ниже (services_price_check).
  price      integer not null check (price between 0 and 99999),
  -- Граница переопределяется ниже (services_duration_check).
  duration   integer not null check (duration > 0 and duration <= 600 and duration % 5 = 0),
  note       text    not null default '',
  sort       integer not null default 0,
  -- false — услуга скрыта от клиентов, но её название по-прежнему
  -- находится для прошлых записей. Скрывать безопаснее, чем удалять.
  active     boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists services_sort_idx on public.services (sort, id);

-- Цены в рублях: прежние 9999 (лари) для них малы. Отдельным alter table,
-- чтобы граница расширилась и на уже развёрнутой базе.
alter table public.services drop constraint if exists services_price_check;
alter table public.services add constraint services_price_check
  check (price between 0 and 99999);

-- Длительность кратна 5 (было 15) — так же, чтобы дошло до живой базы.
-- Та же граница — validateServiceFields() кабинета и master-config.mjs.
alter table public.services drop constraint if exists services_duration_check;
alter table public.services add constraint services_duration_check
  check (duration between 5 and 600 and duration % 5 = 0);

-- Комментарий к услуге — подпись у клиента («Покрытие в один тон · 90 мин»),
-- правится в кабинете. Та же граница — validateServiceFields() и master-config.mjs.
alter table public.services drop constraint if exists services_note_check;
alter table public.services add constraint services_note_check
  check (length(note) <= 120);

-- ─── Отдельные выходные и отпуск ───────────────────────────────
create table if not exists public.days_off (
  day  date primary key,
  note text not null default ''
);

-- ─── Разово открытые дни ───────────────────────────────────────
--  Зеркало days_off: нерабочий по графику день недели, открытый на
--  одну дату, с часами в формате working_hours ({"from","to"}).
--  Недельный график при этом не меняется. days_off сильнее: дата в
--  обеих таблицах закрыта (кабинет такого не делает). Часы дня — только
--  через hours_for_day() ниже.
create table if not exists public.days_open (
  day   date  primary key,
  hours jsonb not null,
  constraint days_open_hours_check check (
    jsonb_typeof(hours) = 'object'
    and (hours ->> 'from') ~ '^\d{2}:\d{2}$'
    and (hours ->> 'to')   ~ '^\d{2}:\d{2}$'
    and (hours ->> 'from') < (hours ->> 'to')
  )
);

-- ─── Блоки «Важной информации»─────────────────────────────────
--  id — обычный identity: на него, в отличие от services.id, никто не
--  ссылается. Колонка body, а не text: text — имя типа.
create table if not exists public.info_blocks (
  id    bigint generated always as identity primary key,
  emoji text    not null default '',
  title text    not null check (length(btrim(title)) between 1 and 60),
  body  text    not null check (length(btrim(body)) between 1 and 600),
  sort  integer not null default 0
);
-- Индекс по порядку — с salon_id, в блоке «Салоны» ниже.

-- ─── Клиенты ───────────────────────────────────────────────────
--  У заявки и раньше были client_name/client_username — но построчно,
--  без устойчивой сущности: телефон и заметка мастера должны пережить
--  отдельную запись, а не обнуляться на следующей. Строки сюда
--  заводят триггер link_booking_client() ниже (заявки клиентов) и
--  мастер из кабинета («Новый клиент», «Новая запись») — от анонима
--  таблица закрыта полностью.
create table if not exists public.clients (
  id                 bigint generated always as identity primary key,
  name               text    not null default '',
  telegram_username  text    not null default '',
  phone              text    not null default '',
  created_at        timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ─── Комментарии мастера к клиенту ───────────────────────────────
--  Вместо одного поля note — лента: мастер дописывает, а не
--  переписывает, и у каждой записи есть дата.
create table if not exists public.client_comments (
  id         bigint generated always as identity primary key,
  client_id  bigint not null references public.clients(id) on delete cascade,
  body       text   not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

-- ─── Аккаунты и роли ─────────────────────────────────────────────
--  Один аккаунт на Telegram user id В САЛОНЕ — не на устройство, не на
--  сессию и не на юзернейм: (salon_id, telegram_id) уникальны, и вход с
--  телефона и с десктопа попадает в одну и ту же строку (и один
--  auth.users.id). Один человек в двух салонах (мастер у себя и клиент у
--  другого мастера) — два аккаунта, по одному на салон: салон выбирает
--  бот, через который открыт мини-апп. Роль — у строки, поэтому 'master'
--  в одном салоне ничего не даёт в другом.
--  Роль: 'user' — любой клиент, 'master' — только мастер (выдаётся
--  руками, см. is_master()).
--
--  Пишет сюда ТОЛЬКО Edge Function api/auth (service role): заводит
--  строку с 'user' при первом входе и обновляет имя/юзернейм из
--  проверенного initData. Роль она не трогает никогда — ни при создании
--  существующей строки, ни при обновлении. У authenticated нет ни одной
--  политики на запись (см. RLS ниже).
--  telegram_username/first_name/last_name — из ПРОВЕРЕННОГО initData,
--  в отличие от initDataUnsafe на клиенте; оттуда их берёт заявка
--  (guard_client_booking).
create table if not exists public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  telegram_id       bigint not null,
  role              text not null default 'user' check (role in ('user', 'master')),
  telegram_username text not null default '',
  first_name        text not null default '',
  last_name         text not null default '',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  last_login_at     timestamptz
);

-- Базы, где profiles завела ещё e-mail-версия. Строки без telegram_id —
-- аккаунты с паролем, войти через Telegram они не могут; их надо
-- удалить из auth.users (profiles уйдут каскадом), а не тихо оставить.
alter table public.profiles add column if not exists telegram_id       bigint;
alter table public.profiles add column if not exists telegram_username text not null default '';
alter table public.profiles add column if not exists first_name        text not null default '';
alter table public.profiles add column if not exists last_name         text not null default '';
alter table public.profiles add column if not exists updated_at        timestamptz not null default now();
alter table public.profiles add column if not exists last_login_at     timestamptz;
-- Напоминания о записи от бота клиента (send-reminders). reminders —
-- выбор самого клиента: пишет только set_reminders() (своя строка, одна
-- колонка). bot_unreachable_at — Telegram ответил 403 (бота заблокировали
-- или не разрешили ему писать): больше не пытаемся, пока api/auth не
-- увидит в подписанном initData allows_write_to_pm и не сбросит отметку.
alter table public.profiles add column if not exists reminders          boolean not null default true;
alter table public.profiles add column if not exists bot_unreachable_at timestamptz;
do $$
begin
  if exists (select 1 from public.profiles where telegram_id is null) then
    raise exception 'В profiles есть аккаунты без telegram_id (вход по e-mail). Сначала удалите их из auth.users.';
  end if;
  alter table public.profiles alter column telegram_id set not null;
end
$$;
-- Уникальность (salon_id, telegram_id) — profiles_salon_telegram_uq в
-- блоке «Салоны» ниже (колонка salon_id появляется там). Прежний
-- profiles_telegram_id_uq (один аккаунт на всю базу) там же удаляется.

create index if not exists client_comments_client_idx
  on public.client_comments (client_id, created_at desc);

-- Устарело: clients.note (заметки переехали в client_comments, перенос
-- уже выполнен — на живой базе колонка пуста) и clients.email (больше не
-- пишется: имя и логин приходят из проверенного профиля).
alter table public.clients drop column if exists note;
alter table public.clients drop column if exists email;

-- Уникальность юзернейма клиента — в пределах салона: clients_salon_username_uq
-- в блоке «Салоны» ниже (прежний clients_username_uq был на всю базу).

-- Откуда клиент пишет мастеру — для тех, кого она заводит сама
-- («Новая запись» → «Новый клиент»): WhatsApp, Instagram, звонок,
-- лично, Telegram. Пустая строка — не указано (клиенты из заявок
-- мини-аппа: у них и так есть telegram_username).
alter table public.clients add column if not exists channel text not null default '';

-- Аккаунт мини-аппа, если клиент записывался сам: link_booking_client()
-- находит клиента по нему раньше, чем по юзернейму и имени, — аккаунт
-- устойчивее и того, и другого.
alter table public.clients add column if not exists user_id uuid references auth.users(id) on delete set null;
create unique index if not exists clients_user_id_uq
  on public.clients (user_id)
  where user_id is not null;
do $$
begin
  alter table public.clients add constraint clients_channel_chk
    check (channel in ('', 'wa', 'ig', 'call', 'live', 'tg'));
exception when duplicate_object then null;
end
$$;

-- ─── Записи клиентов ───────────────────────────────────────────
--  Раньше заявки не покидали устройство клиента (CloudStorage) и
--  доезжали до мастера только сообщением в чат. Кабинет мастера
--  (admin.html) их не увидит без сервера — поэтому здесь заводим
--  таблицу, сознательно отступая от прежнего правила.
--
--  day/start_min, а не timestamptz/time: PostgREST отдаёт time как
--  "14:00:00", а day+start_min ложится прямо на dateKey()/toMinutes()
--  из src/schedule.js без переразбора.
create table if not exists public.bookings (
  id              bigint generated always as identity primary key,
  day             date    not null,
  start_min       integer not null check (start_min between 0 and 1439),
  -- Длительность и цена денормализованы: правка услуги или её удаление
  -- не должны переписывать то, что уже согласовано с клиентом.
  duration        integer not null check (duration > 0 and duration <= 600),
  price           integer not null check (price between 0 and 99999),
  service_id      text references public.services(id) on delete set null,
  service_name    text    not null,
  -- Из initDataUnsafe.user — непроверенные данные, только для показа мастеру.
  client_name     text    not null default '',
  client_username text    not null default '',
  comment         text    not null default '',
  -- 'cancelled' — отменена клиентом или мастером (кто — в cancelled_by).
  -- Строка остаётся, а не удаляется: клиент видит в «Мои записи», что
  -- мастер отменила запись, а не что она пропала. Проверка значений —
  -- ниже, отдельным alter table.
  status          text    not null default 'new',
  source          text    not null default 'client' check (source in ('client', 'master')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Файл выполняется повторно на уже развёрнутой базе, а create table
-- if not exists новую колонку в существующую таблицу не добавит.
alter table public.bookings add column if not exists client_id bigint references public.clients(id) on delete set null;
-- Аккаунт клиента мини-аппа, который оставил заявку. Единственный
-- источник правды для «Мои записи»: клиент читает свои строки по нему
-- (bookings_select_own), а ставит его только сервер — guard_client_booking()
-- пишет сюда auth.uid(), что бы ни прислал клиент. Пусто у записей,
-- которые завела мастер (source = 'master').
alter table public.bookings add column if not exists user_id uuid references auth.users(id) on delete set null;
-- Устарело: client_token связывал заявку с копией на устройстве клиента
-- (CloudStorage) до того, как мини-апп стал требовать вход. Бандл до входа
-- вставить заявку уже не может (bookings_insert_client требует аккаунт
-- Telegram), и на живой базе колонка ни разу не заполнялась.
drop index if exists public.bookings_client_token_idx;
drop index if exists public.bookings_client_token_uq;
alter table public.bookings drop column if exists client_token;
-- Кто отменил: 'client' (cancel_own_booking) или 'master' (кабинет).
-- cancel_seen — мастер видела отмену клиента в «Заявках» («Понятно»).
alter table public.bookings add column if not exists cancelled_by text not null default '';
alter table public.bookings add column if not exists cancel_seen boolean not null default false;
-- Кто СОЗДАЛ строку — в отличие от user_id, чья она. Заявка клиента:
-- оба — он сам. Запись, которую мастер завела клиенту мини-аппа:
-- user_id — клиент (он видит её в «Мои записи»), created_by — мастер.
-- Ставит только триггер bookings_set_created_by (auth.uid()), что бы ни
-- пришло в теле запроса.
alter table public.bookings add column if not exists created_by uuid references auth.users(id) on delete set null;
-- Когда бот отправил (точнее, взял в отправку) напоминание о записи —
-- claim_due_reminders(). Перенос записи (другой день или время)
-- сбрасывает отметку триггером bookings_reset_reminder: о новом времени
-- клиенту напомнят заново.
alter table public.bookings add column if not exists reminded_at timestamptz;
-- Услуги записи — одна или несколько подряд, снимок из прайса на момент
-- записи: [{id, name, duration, price}, …] в порядке прайса. duration,
-- price и service_name строки — их сумма и общая подпись («Маникюр +
-- Педикюр»), service_id — первая из них. Пишет только сервер
-- (services_total(), ниже): клиент присылает одни id.
alter table public.bookings add column if not exists services jsonb not null default '[]';
-- Записи до нескольких услуг — снимок из их единственной услуги.
update public.bookings b
   set services = jsonb_build_array(jsonb_build_object(
         'id', b.service_id, 'name', b.service_name, 'duration', b.duration, 'price', b.price))
 where b.services = '[]'::jsonb;
alter table public.bookings drop constraint if exists bookings_services_check;
alter table public.bookings add constraint bookings_services_check
  check (jsonb_typeof(services) = 'array');

-- Проверка статуса вынесена из create table: там её не расширить на
-- живой базе. Имя — то, что Postgres дал прежней inline-проверке.
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('new', 'ok', 'cancelled'));
alter table public.bookings drop constraint if exists bookings_cancelled_by_check;
alter table public.bookings add constraint bookings_cancelled_by_check
  check (cancelled_by in ('', 'client', 'master'));
-- Та же граница цены, что у services_price_check (рубли).
alter table public.bookings drop constraint if exists bookings_price_check;
alter table public.bookings add constraint bookings_price_check
  check (price between 0 and 99999);

-- Ключ идемпотентности заявки из мини-аппа: uuid, который клиент ставит
-- один раз на черновик (newRequestKey в src/bookings.js) и повторяет при
-- «Повторить». Ответ на вставку теряется (сеть, таймаут клиента 5 с), а
-- строка уже в базе — без ключа повтор создавал вторую такую же заявку и
-- второе уведомление мастеру. Уникален в паре с аккаунтом: повтор получает
-- 23505, и клиент читает свою уже сохранённую строку. null (старый бандл,
-- записи мастера) — без ограничения.
alter table public.bookings add column if not exists request_key uuid;
create unique index if not exists bookings_user_request_uq
  on public.bookings (user_id, request_key);

-- «Мои записи»: select по user_id = auth.uid(). Индексы по дню, клиенту и
-- услуге — с salon_id, в блоке «Салоны» ниже (услуга — для on delete set
-- null при её удалении, иначе полный проход по bookings).
create index if not exists bookings_user_id_idx on public.bookings (user_id, day);
-- Внешний ключ на auth.users: без индекса удаление аккаунта проходит
-- bookings целиком (on delete set null).
create index if not exists bookings_created_by_idx on public.bookings (created_by);

-- Потолки длины текстов: вставлять в bookings может аноним, и без них
-- одна строка могла бы нести мегабайты. not valid — старые строки не
-- перепроверяются (повторный прогон на живой базе не упадёт), новые и
-- изменённые — проверяются.
do $$
begin
  alter table public.bookings add constraint bookings_text_len_chk
    check (length(comment) <= 1000
       and length(client_name) <= 128
       and length(client_username) <= 64
       and length(service_name) <= 80) not valid;
exception when duplicate_object then null;
end
$$;

-- Запрет пересечения подтверждённых записей (bookings_no_overlap_ok) — в
-- блоке «Салоны» ниже: он сравнивает записи одного салона.

-- ─── Закрытые вручную окошки ─────────────────────────────────────
--  «Закрыть» отдельный слот в панели дня кабинета мастера, не трогая
--  весь день (для этого служит days_off) и не создавая фиктивную запись.
create table if not exists public.blocked_slots (
  day       date    not null,
  start_min integer not null check (start_min between 0 and 1439),
  primary key (day, start_min)
);

-- ═══════════════════════════════════════════════════════════════
--  Салоны (тенанты)
--
--  Один проект — несколько мастеров. Салон — это мастер, её клиенты и её
--  контент. Каждая строка каждой таблицы салона несёт salon_id, и каждая
--  политика сверяет его с current_salon_id() — салоном аккаунта, который
--  вошёл. Чужой салон не виден ни мастеру, ни клиенту: чтение RLS
--  фильтрует (200, []), функции отвечают 42501 (403).
--
--  Салон аккаунта — profiles.salon_id. Пишет его только api/auth,
--  при первом входе: салон определяет бот, чей токен подошёл к подписи
--  initData. У каждого аккаунта ровно один салон; человек, который ходит в
--  два салона (клиент мастера A, открывший бота мастера B, или мастер A,
--  записавшаяся к мастеру B), получает в B второй аккаунт — со своей
--  ролью, своим согласием и своими записями. Между аккаунтами ничего не
--  общего, кроме telegram_id.
--
--  Ссылки между строками — составные внешние ключи с salon_id (запись →
--  услуга, клиент, аккаунт; клиент → аккаунт; комментарий → клиент): строку,
--  которая указывает в чужой салон, не примет сама база, что бы ни прислал
--  кабинет. Без этого мастер могла бы вписать в свою запись user_id чужого
--  клиента — и та появилась бы у него в «Мои записи».
--
--  Новый салон — supabase/add-salon.sql.
-- ═══════════════════════════════════════════════════════════════

create table if not exists public.salons (
  id         smallint primary key check (id > 0),
  -- ?salon=<slug> в адресе мини-аппа и кабинета у бота салона (BotFather).
  slug       text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,31}$'),
  created_at timestamptz not null default now()
);

-- Все данные, что были в базе до салонов, — салон 1.
insert into public.salons (id, slug) values (1, 'main') on conflict (id) do nothing;

-- Консоль владельцев (owner_* ниже) — подключить, отключить, удалить салон.
--  disabled_at — салон отключён: current_salon_id() его не видит (все
--    политики и RPC — пусто/403, уже выданные сессии тоже), api/auth не
--    пускает (403 salon_disabled), бот отвечает «запись недоступна»,
--    напоминаний нет. Данные целы; «Включить» возвращает всё как было.
--  master_telegram_id — кому дать роль мастера: при первом входе этого
--    Telegram id в ЭТОТ салон (profiles_grant_master) — без ручного SQL.
-- id новых салонов — из последовательности, а не max(id) + 1: id удалённого
-- салона (owner_purge_salon) не достаётся следующему. Иначе вход, начатый
-- до удаления (api/auth держит id салона между проверкой подписи и записью
-- профиля), попал бы в чужой салон, подписанный не его ботом. Только вперёд:
-- повторный прогон схемы не откатывает её ниже max(id) и выданных значений.
create sequence if not exists public.salons_id_seq as smallint minvalue 1;
select setval('public.salons_id_seq', greatest(
  (select coalesce(max(id), 1) from public.salons),
  (select case when is_called then last_value else 1 end from public.salons_id_seq)
));
revoke all on sequence public.salons_id_seq from public, anon, authenticated;

alter table public.salons add column if not exists disabled_at timestamptz;
alter table public.salons add column if not exists master_telegram_id bigint;
alter table public.salons drop constraint if exists salons_master_telegram_id_check;
alter table public.salons add constraint salons_master_telegram_id_check
  check (master_telegram_id is null or master_telegram_id > 0);

-- Боты салона (токены ботов клиента и кабинета, secret_token вебхука) —
-- в Supabase Vault (зашифрованы), их подключает консоль владельцев
-- (owner_set_salon_bots и public.salon_bot_secrets ниже, в блоке консоли).
-- Старый путь — секрет функций SALON_BOTS (JSON по slug,
-- supabase/functions/_shared/salon-bots.js) — функции читают, пока у
-- салона нет строки в Vault: перенос — «Перенести из SALON_BOTS» в консоли.
--
-- Раньше они лежали в public.salon_bots. Таблица удаляется, только когда
-- пуста, чтобы повторный запуск схемы не стёр токены, которых ещё нет в
-- секрете: перенесите их (supabase/export-salon-bots.sql → SALON_BOTS),
-- проверьте вход, затем truncate public.salon_bots и запустите схему снова.
do $$
declare
  has_rows boolean := false;
begin
  -- Динамически: когда таблицы уже нет, статический запрос к ней не
  -- скомпилировался бы.
  if to_regclass('public.salon_bots') is not null then
    execute 'select exists (select 1 from public.salon_bots)' into has_rows;
  end if;
  if has_rows then
    raise exception 'В public.salon_bots ещё есть токены ботов. Перенесите их в секрет SALON_BOTS (supabase/export-salon-bots.sql), затем truncate public.salon_bots и запустите схему снова.';
  end if;
end
$$;
drop table if exists public.salon_bots;

alter table public.salons     enable row level security;
revoke insert, update, delete, truncate on public.salons from anon, authenticated;

-- ─── salon_enabled(): салон есть и не отключён ───────────────────
--  security definer: current_salon_id() — invoker, а политика salons
--  сама зовёт current_salon_id() — прямое чтение salons оттуда ушло бы
--  в рекурсию RLS. Отдаёт только да/нет.
create or replace function public.salon_enabled(p_id smallint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.salons s where s.id = p_id and s.disabled_at is null)
$$;

revoke all on function public.salon_enabled(smallint) from public, anon;
grant execute on function public.salon_enabled(smallint) to authenticated;

-- ─── current_salon_id(): салон вошедшего ─────────────────────────
--  null — аноним, анонимный вход Supabase или аккаунт не из Telegram
--  (то же правило, что у is_telegram_user() ниже). null не равен ничему,
--  так что такой вызывающий не видит ни одной строки ни одного салона.
--  null и у аккаунта ОТКЛЮЧЁННОГО салона (salons.disabled_at): так
--  отключение действует сразу, в том числе на уже выданные сессии.
--  plpgsql, а не sql: тело разбирается при вызове, а не при создании, —
--  jwt_telegram_id() объявлена ниже, а функция нужна уже здесь, как
--  default колонок. В политиках — (select public.current_salon_id()):
--  один раз на запрос. security invoker: свою строку profiles вызывающий
--  читает сам (profiles_select_own).
create or replace function public.current_salon_id()
returns smallint
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  sid smallint;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'authenticated'
     or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    return null;
  end if;
  select p.salon_id into sid
    from public.profiles p
   where p.id = auth.uid()
     and p.telegram_id = public.jwt_telegram_id();
  if sid is null or not public.salon_enabled(sid) then
    return null;
  end if;
  return sid;
end
$$;

grant execute on function public.current_salon_id() to anon, authenticated;

drop policy if exists salons_select_own on public.salons;
create policy salons_select_own on public.salons
  for select to authenticated using (id = (select public.current_salon_id()));

-- salon_id в каждую таблицу салона. Прежние строки — салону 1. default —
-- салон вошедшего: кабинет вставляет строки, не называя салона, а
-- политики (with check) сверяют то, что получилось. У profiles default нет:
-- салон аккаунта ставит только api/auth.
do $$
declare t text;
begin
  foreach t in array array['settings', 'services', 'days_off', 'days_open', 'info_blocks',
                           'clients', 'client_comments', 'bookings', 'blocked_slots', 'profiles'] loop
    execute format('alter table public.%I add column if not exists salon_id smallint references public.salons(id)', t);
    execute format('update public.%I set salon_id = 1 where salon_id is null', t);
    execute format('alter table public.%I alter column salon_id set not null', t);
    if t <> 'profiles' then
      execute format('alter table public.%I alter column salon_id set default public.current_salon_id()', t);
    end if;
  end loop;
end
$$;

-- Аккаунт — один на Telegram id в салоне, а не на всю базу: мастер одного
-- салона может быть клиентом другого. Новый индекс — до удаления старого,
-- чтобы между ними не было окна без уникальности.
create unique index if not exists profiles_salon_telegram_uq
  on public.profiles (salon_id, telegram_id);
drop index if exists public.profiles_telegram_id_uq;

-- settings: была одна строка id = 1, теперь одна на салон.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'settings' and column_name = 'id') then
    alter table public.settings drop constraint if exists settings_pkey;
    alter table public.settings drop column id;
    alter table public.settings add constraint settings_pkey primary key (salon_id);
  end if;
end
$$;

-- Ключи, которые были уникальны на всю базу, — теперь в пределах салона:
-- у двух мастеров может быть услуга manicure и выходной 1 января.
do $$
declare r record;
begin
  for r in select * from (values
      ('services', 'id'),
      ('days_off', 'day'),
      ('days_open', 'day'),
      ('blocked_slots', 'day, start_min')
    ) v(t, cols) loop
    if not exists (select 1 from pg_constraint c
                    where c.conname = r.t || '_pkey'
                      and pg_get_constraintdef(c.oid) like '%salon_id%') then
      -- На старый ключ services ссылается bookings — составной ключ ниже.
      if r.t = 'services' then
        alter table public.bookings drop constraint if exists bookings_service_id_fkey;
      end if;
      execute format('alter table public.%I drop constraint if exists %I', r.t, r.t || '_pkey');
      execute format('alter table public.%I add constraint %I primary key (salon_id, %s)',
                     r.t, r.t || '_pkey', r.cols);
    end if;
  end loop;
end
$$;

-- Цели составных внешних ключей.
do $$
begin
  alter table public.clients  add constraint clients_salon_id_uq  unique (salon_id, id);
exception when duplicate_table or duplicate_object then null;
end
$$;
do $$
begin
  alter table public.profiles add constraint profiles_salon_id_uq unique (salon_id, id);
exception when duplicate_table or duplicate_object then null;
end
$$;

-- Ссылки — только внутри салона. set null (колонка) — обнуляется ссылка,
-- а не salon_id (Postgres 15+). Прежние односторонние ключи на clients
-- заменяются; на auth.users (bookings.user_id, clients.user_id) остаются.
alter table public.bookings        drop constraint if exists bookings_client_id_fkey;
alter table public.client_comments drop constraint if exists client_comments_client_id_fkey;
do $$
begin
  alter table public.bookings add constraint bookings_service_fkey
    foreign key (salon_id, service_id) references public.services (salon_id, id)
    on delete set null (service_id);
exception when duplicate_object then null;
end
$$;
do $$
begin
  alter table public.bookings add constraint bookings_client_fkey
    foreign key (salon_id, client_id) references public.clients (salon_id, id)
    on delete set null (client_id);
exception when duplicate_object then null;
end
$$;
do $$
begin
  alter table public.bookings add constraint bookings_user_fkey
    foreign key (salon_id, user_id) references public.profiles (salon_id, id)
    on delete set null (user_id);
exception when duplicate_object then null;
end
$$;
do $$
begin
  alter table public.clients add constraint clients_user_fkey
    foreign key (salon_id, user_id) references public.profiles (salon_id, id)
    on delete set null (user_id);
exception when duplicate_object then null;
end
$$;
do $$
begin
  alter table public.client_comments add constraint client_comments_client_fkey
    foreign key (salon_id, client_id) references public.clients (salon_id, id)
    on delete cascade;
exception when duplicate_object then null;
end
$$;

-- Пустая строка не участвует в уникальности — иначе все клиенты без
-- юзернейма схлопнулись бы в одну запись. clients.user_id остаётся
-- уникальным на всю базу: у аккаунта один салон (второй салон того же
-- человека — другой аккаунт, другой user_id).
drop index if exists public.clients_username_uq;
create unique index if not exists clients_salon_username_uq
  on public.clients (salon_id, telegram_username)
  where telegram_username <> '';

create index if not exists bookings_salon_day_idx    on public.bookings (salon_id, day, start_min);
create index if not exists bookings_salon_client_idx on public.bookings (salon_id, client_id);
create index if not exists bookings_salon_service_idx on public.bookings (salon_id, service_id);
create index if not exists bookings_salon_user_idx   on public.bookings (salon_id, user_id);
create index if not exists clients_salon_user_idx    on public.clients (salon_id, user_id);
create index if not exists client_comments_salon_client_idx on public.client_comments (salon_id, client_id);
-- Блоки салона по порядку — и индекс под внешний ключ info_blocks → salons.
create index if not exists info_blocks_salon_sort_idx on public.info_blocks (salon_id, sort, id);
-- Прежние, без салона (их создавал этот файл до салонов).
drop index if exists public.info_blocks_sort_idx;
drop index if exists public.bookings_day_idx;
drop index if exists public.bookings_client_id_idx;
drop index if exists public.bookings_service_id_idx;

-- Две ПОДТВЕРЖДЁННЫЕ записи одного салона не могут пересекаться по
-- времени — это гарантия самой базы, поверх проверок в функциях ниже.
-- Заявки ('new') пересекаться могут: их мастер разбирает руками. У разных
-- салонов в одно время — разные мастера.
-- Если в базе уже лежат пересекающиеся подтверждённые записи, ограничение
-- не создастся (notice в выводе; прежнее, без салона, остаётся) —
-- разведите их в кабинете и прогоните файл ещё раз.
create extension if not exists btree_gist with schema extensions;
do $$
begin
  if exists (select 1 from pg_constraint
              where conname = 'bookings_no_overlap_ok'
                and pg_get_constraintdef(oid) like '%salon_id%') then
    return;
  end if;
  alter table public.bookings drop constraint if exists bookings_no_overlap_ok;
  alter table public.bookings add constraint bookings_no_overlap_ok
    exclude using gist (
      salon_id with =,
      day with =,
      int4range(start_min, start_min + duration) with &&
    ) where (status = 'ok');
exception
  when exclusion_violation then
    raise notice 'bookings_no_overlap_ok не создано: есть пересекающиеся подтверждённые записи';
end
$$;

-- ─── updated_at ────────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

drop trigger if exists settings_touch_updated_at on public.settings;
create trigger settings_touch_updated_at
  before update on public.settings
  for each row execute function public.touch_updated_at();

drop trigger if exists services_touch_updated_at on public.services;
create trigger services_touch_updated_at
  before update on public.services
  for each row execute function public.touch_updated_at();

drop trigger if exists bookings_touch_updated_at on public.bookings;
create trigger bookings_touch_updated_at
  before update on public.bookings
  for each row execute function public.touch_updated_at();

-- ─── Перенос записи — напоминание заново ────────────────────────
--  Одно место на все пути переноса: reschedule_own_booking,
--  update_master_booking и всё, что появится потом.
create or replace function public.reset_booking_reminder()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.day is distinct from old.day or new.start_min is distinct from old.start_min then
    new.reminded_at := null;
  end if;
  return new;
end
$$;

drop trigger if exists bookings_reset_reminder on public.bookings;
create trigger bookings_reset_reminder
  before update on public.bookings
  for each row execute function public.reset_booking_reminder();

drop trigger if exists clients_touch_updated_at on public.clients;
create trigger clients_touch_updated_at
  before update on public.clients
  for each row execute function public.touch_updated_at();

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ─── Создатель записи ────────────────────────────────────────────
--  Для каждой вставки, чья бы она ни была (заявка клиента, функции
--  мастера, прямой insert мастера): created_by — вызывающий, не тело
--  запроса. Имя — после bookings_guard_client и bookings_link_client по
--  алфавиту, но от них не зависит.
create or replace function public.set_booking_created_by()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.created_by := auth.uid();
  return new;
end
$$;

drop trigger if exists bookings_set_created_by on public.bookings;
create trigger bookings_set_created_by
  before insert on public.bookings
  for each row execute function public.set_booking_created_by();

-- ─── Заявка клиента: сервер решает, что в ней лежит ─────────────
--  Anon-политика проверяет только status/source/day, а остальные
--  колонки аноним присылает какие хочет: длительность 600 минут на
--  каждый день вперёд закрыла бы клиентам всё расписание через
--  busy_slots. Поэтому у заявок клиента (source = 'client') длительность,
--  цена и название услуги всегда берутся из services, день ограничен
--  окном записи, тексты обрезаются, служебные поля выставляются здесь.
--  Старые бандлы клиента продолжают работать: они шлют те же колонки,
--  просто их значения теперь перезаписываются.
--
--  Время тоже проверяется: рабочий день (hours_for_day), услуга
--  укладывается в часы, старт стоит на сетке. Сетка — та же, что у
--  buildSlots() в src/schedule.js: от начала рабочего дня, а для
--  «сегодня» — от полуночи (там earliest округляется до шага), поэтому
--  подходит любая из двух. Пересечения с чужими заявками НЕ проверяются:
--  две заявки на одно окно — обычное дело, их разбирает мастер.
--
--  Потолок max_per_hour на все заявки клиентов салона за скользящий
--  час: аккаунт Telegram заводит кто угодно, и без потолка скрипт с
--  десятком аккаунтов закрыл бы клиентам всё расписание через
--  busy_slots за минуту. Поднимите число, если настоящих заявок в час
--  бывает больше.
--
--  Имя и юзернейм заявки — из profiles (проверенный initData), а не из
--  тела запроса.
--
--  Отказ триггера клиент видит: createBooking (src/bookings.js) ждёт
--  ответа, и без строки в базе сообщение мастеру не уходит.
--
--  user_id — всегда auth.uid(), а не то, что прислал клиент: по нему
--  клиент потом читает «Мои записи» (bookings_select_own).
--
--  security definer — не для services/settings (их anon читает и так), а
--  для подсчёта потолка: select по bookings анониму закрыт RLS, и под
--  invoker он всегда видел бы ноль заявок.
--
--  Имя триггера — до bookings_link_client по алфавиту: Postgres вызывает
--  before-триггеры в порядке имён, и привязка видит уже очищенную строку.
create index if not exists bookings_client_created_idx
  on public.bookings (created_at)
  where source = 'client';

-- ─── hours_for_day(): часы конкретной даты ───────────────────────
--  Одно правило для заявки клиента и free_slots мастера: дата в
--  days_off — закрыта (null); есть в days_open — её часы; иначе часы
--  дня недели из settings.working_hours (там может лежать и JSON null).
--  Вызывающие проверяют jsonb_typeof(...) = 'object'. Повторяет
--  hoursForDay() в src/schedule.js — меняются вместе.
--  Салон — вызывающего (current_salon_id()): фильтр явный, потому что
--  функцию зовут и из security definer, где RLS не действует.
create or replace function public.hours_for_day(p_day date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when exists (select 1 from public.days_off d
                  where d.salon_id = public.current_salon_id() and d.day = p_day) then null
    else coalesce(
      (select o.hours from public.days_open o
        where o.salon_id = public.current_salon_id() and o.day = p_day),
      (select s.working_hours -> extract(dow from p_day)::int::text
         from public.settings s where s.salon_id = public.current_salon_id())
    )
  end
$$;

-- ─── services_total(): услуги одной записи ────────────────────────
--  Одна или несколько услуг подряд, одним окном: длительность и цена —
--  сумма, подпись — названия через « + », порядок — порядок прайса (как
--  клиент их и видит), а не порядок, в котором их отметили. Снимок items
--  ложится в bookings.services. Одно правило для заявки клиента, его
--  переноса и записи мастера; та же подпись — combineServices() в
--  src/schedule.js. Салон — вызывающего, явно: из security definer
--  функций RLS services не фильтрует.
do $$
begin
  create type public.services_pick as (
    items    jsonb,
    label    text,
    duration integer,
    price    integer,
    first_id text
  );
exception when duplicate_object then null;
end
$$;

create or replace function public.services_total(p_ids text[])
returns public.services_pick
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  max_services constant integer := 4; -- MAX_SERVICES в src/schedule.js
  n integer := coalesce(cardinality(p_ids), 0);
  r public.services_pick;
begin
  if n < 1 or n > max_services then
    raise exception 'Выберите от 1 до % услуг', max_services;
  end if;
  if array_position(p_ids, null) is not null then
    raise exception 'Услуга не найдена';
  end if;
  if (select count(distinct x) from unnest(p_ids) x) <> n then
    raise exception 'Одна и та же услуга выбрана дважды';
  end if;

  select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'duration', s.duration, 'price', s.price)
                   order by s.sort, s.id),
         left(string_agg(s.name, ' + ' order by s.sort, s.id), 80),
         sum(s.duration)::int,
         sum(s.price)::int,
         (array_agg(s.id order by s.sort, s.id))[1]
    into r
    from public.services s
   where s.salon_id = public.current_salon_id() and s.id = any(p_ids);

  if coalesce(jsonb_array_length(r.items), 0) <> n then
    raise exception 'Услуга не найдена';
  end if;
  -- Те же границы, что у одной записи (bookings: duration ≤ 600,
  -- bookings_price_check).
  if r.duration > 600 then
    raise exception 'Слишком долго для одной записи — выберите меньше услуг';
  end if;
  if r.price > 99999 then
    raise exception 'Слишком большая сумма для одной записи — выберите меньше услуг';
  end if;
  return r;
end
$$;

revoke all on function public.services_total(text[]) from public, anon;
grant execute on function public.services_total(text[]) to authenticated;

-- ─── assert_client_slot(): то, что клиент вправе выбрать ─────────
--  Одно правило для новой заявки (guard_client_booking) и переноса
--  своей записи (reschedule_own_booking) — чтобы они не разошлись.
--  Возвращает услуги (services_total): цену и длительность берут из
--  прайса, а не от клиента. Исполнять напрямую не может никто (revoke
--  ниже) — только функции-владельцы (security definer), которые её вызывают.
drop function if exists public.assert_client_slot(text, date, integer);
create or replace function public.assert_client_slot(
  p_service_ids text[],
  p_day         date,
  p_start_min   integer
)
returns public.services_pick
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  svc       public.services_pick;
  st        public.settings;
  hours     jsonb;
  open_min  integer;
  close_min integer;
  today     date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  -- Салон — вызывающего: услуги и правила чужого салона не находятся.
  svc := public.services_total(p_service_ids);

  select * into st from public.settings s where s.salon_id = public.current_salon_id();
  if not found then
    raise exception 'Салон не настроен';
  end if;

  -- today - 1: список дней клиент строит по часам устройства, а у
  -- клиента западнее Тбилиси «сегодня» ещё вчерашнее по Тбилиси.
  if p_day < today - 1 or p_day > today + st.booking_days_ahead then
    raise exception 'День вне окна записи';
  end if;

  hours := public.hours_for_day(p_day);
  if hours is null or jsonb_typeof(hours) <> 'object' then
    raise exception 'В этот день мастер не принимает';
  end if;
  open_min  := extract(epoch from (hours ->> 'from')::time)::int / 60;
  close_min := extract(epoch from (hours ->> 'to')::time)::int / 60;
  if p_start_min < open_min
     or p_start_min + svc.duration > close_min
     or ((p_start_min - open_min) % st.slot_step_minutes <> 0
         and p_start_min % st.slot_step_minutes <> 0) then
    raise exception 'Такого времени нет в расписании';
  end if;

  return svc;
end
$$;

revoke all on function public.assert_client_slot(text[], date, integer) from public, anon, authenticated;

create or replace function public.guard_client_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_per_hour constant integer := 30;
  svc       public.services_pick;
  ids       text[];
  prof      public.profiles;
begin
  if new.source <> 'client' then
    return new;
  end if;

  -- Заявка — только от аккаунта, вошедшего через Telegram. Политика
  -- bookings_insert_client проверяет то же, но после триггера; здесь —
  -- чтобы имя и юзернейм взять из проверенного профиля.
  select * into prof from public.profiles p where p.id = auth.uid();
  if not found or not public.is_telegram_user() then
    raise exception 'Войдите через Telegram' using errcode = '42501';
  end if;

  -- Салон заявки — салон аккаунта, а не то, что прислал клиент.
  new.salon_id := prof.salon_id;

  -- Из присланного берутся только id услуг: services = [{id}, …].
  -- Бандл до нескольких услуг (лежит в кэше Telegram) шлёт один
  -- service_id — это та же заявка из одной услуги.
  if jsonb_typeof(new.services) = 'array' and jsonb_array_length(new.services) > 0 then
    select array_agg(e ->> 'id') into ids from jsonb_array_elements(new.services) e;
  else
    ids := array[new.service_id];
  end if;
  svc := public.assert_client_slot(ids, new.day, new.start_min);

  -- Лок — чтобы параллельные вставки не прошли потолок все разом,
  -- посчитав одно и то же число. Потолок — свой у каждого салона.
  perform pg_advisory_xact_lock(hashtext('bookings:client-rate:' || prof.salon_id));
  if (select count(*) from public.bookings b
       where b.salon_id = prof.salon_id
         and b.source = 'client'
         and b.created_at > now() - interval '1 hour') >= max_per_hour then
    raise exception 'Слишком много заявок — попробуйте позже';
  end if;

  new.services        := svc.items;
  new.service_id      := svc.first_id;
  new.duration        := svc.duration;
  new.price           := svc.price;
  new.service_name    := svc.label;
  new.status          := 'new';
  new.user_id         := auth.uid();
  new.cancelled_by    := '';
  new.cancel_seen     := false;
  new.client_id       := null; -- выставит link_booking_client()
  -- Имя и юзернейм — из профиля (проверенный initData, см. api/auth),
  -- а не из тела запроса: то, что прислал клиент, игнорируется.
  new.client_name     := left(btrim(concat_ws(' ', nullif(prof.first_name, ''), nullif(prof.last_name, ''))), 128);
  new.client_username := left(prof.telegram_username, 64);
  new.comment         := left(btrim(coalesce(new.comment, '')), 1000);
  new.created_at      := now();
  new.updated_at      := now();
  return new;
end
$$;

drop trigger if exists bookings_guard_client on public.bookings;
create trigger bookings_guard_client
  before insert on public.bookings
  for each row execute function public.guard_client_booking();

-- ─── Привязка заявки к клиенту ───────────────────────────────────
--  Аноним не имеет и не должен иметь доступа к clients (там телефон
--  и заметка мастера) — привязка идёт через security definer триггер
--  на INSERT bookings, тем же приёмом, что и busy_slots ниже:
--  RLS обходится в одном контролируемом месте, а не открывается клиенту
--  напрямую. Заявка из мини-аппа несёт user_id (аккаунт клиента, его
--  ставит guard_client_booking()) — клиент ищется только по нему; нет
--  такого — заводим нового (юзернейм занят другим клиентом — без него).
--  Клиента, которого мастер завела раньше, по юзернейму НЕ подхватываем,
--  см. комментарий в теле. Имя — из профиля Telegram (guard_client_booking).
--  Строки без user_id (мастер завела сама) — как раньше: по юзернейму,
--  потом по точному имени среди клиентов без юзернейма.
--
--  Имя уже известного клиента НЕ перезаписывается телеграмным: мастер
--  переименовывает клиентов в кабинете, и следующая заявка не должна
--  откатывать её правку. Телеграмное имя берётся, только если своего
--  ещё нет.
--
--  Запись, которую заводит сам мастер (create_master_booking ниже),
--  приходит уже с client_id — её не перепривязываем: совпадение по
--  имени могло бы увести её к однофамильцу. Аноним source = 'master'
--  подставить не может (см. политику bookings_insert_client).
create or replace function public.link_booking_client()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_id bigint;
begin
  if new.source = 'master' and new.client_id is not null then
    return new;
  end if;

  -- Строка чужого салона от вошедшего (например, source = 'master' от
  -- клиента — guard_client_booking её не чистит): не трогаем clients
  -- того салона вовсе, пусть её отвергнет RLS. Иначе триггер успел бы
  -- поработать с чужими клиентами до отказа, а 409 (внешний ключ) против
  -- 403 выдавал бы, есть ли аккаунт с таким id в чужом салоне.
  -- service role и SQL-редактор (без JWT) салон называют сами.
  if coalesce(auth.jwt() ->> 'role', '') in ('anon', 'authenticated')
     and new.salon_id is distinct from public.current_salon_id() then
    return new;
  end if;

  if new.user_id is not null then
    -- Только по аккаунту. НЕ по telegram_username: даже проверенный
    -- юзернейм владелец может сменить, а освободившийся займёт другой
    -- человек. Привязка «чужого» клиента к своему аккаунту отдала бы
    -- через bookings_select_own все записи, которые мастер потом заведёт
    -- этому клиенту (create_master_booking копирует clients.user_id), и
    -- право отменять и переносить их.
    -- Клиенты — только салона этой записи (security definer: RLS здесь
    -- не действует, фильтр явный).
    select id into found_id from public.clients
     where salon_id = new.salon_id and user_id = new.user_id;
    if found_id is null then
      insert into public.clients (salon_id, name, telegram_username, user_id)
      values (new.salon_id, new.client_name, new.client_username, new.user_id)
      -- юзернейм уже занят клиентом с другим аккаунтом — заводим без него
      on conflict (salon_id, telegram_username) where telegram_username <> ''
      do nothing
      returning id into found_id;
      if found_id is null then
        insert into public.clients (salon_id, name, user_id)
        values (new.salon_id, new.client_name, new.user_id)
        returning id into found_id;
      end if;
    else
      update public.clients
         set name = case when name = '' then new.client_name else name end
       where id = found_id;
    end if;
    new.client_id = found_id;
    return new;
  end if;

  if new.client_username <> '' then
    insert into public.clients (salon_id, name, telegram_username)
    values (new.salon_id, new.client_name, new.client_username)
    on conflict (salon_id, telegram_username) where telegram_username <> ''
    do update set name = case
      when public.clients.name = '' then excluded.name
      else public.clients.name
    end
    returning id into found_id;
  elsif new.client_name <> '' then
    select id into found_id from public.clients
      where salon_id = new.salon_id and telegram_username = '' and name = new.client_name
      limit 1;
    if found_id is null then
      insert into public.clients (salon_id, name) values (new.salon_id, new.client_name)
      returning id into found_id;
    end if;
  end if;

  new.client_id = found_id;
  return new;
end
$$;

drop trigger if exists bookings_link_client on public.bookings;
create trigger bookings_link_client
  before insert on public.bookings
  for each row execute function public.link_booking_client();

-- ═══════════════════════════════════════════════════════════════
--  RLS: контент салона читают вошедшие этого салона, пишет только его
--  мастер. Другой салон не виден никому (см. «Салоны» выше).
--
--  Политика select — по салону, а не using (active): админка ходит
--  через того же клиента, и скрытая услуга обязана оставаться видимой,
--  иначе её название не найдётся для прошлой записи.
-- ═══════════════════════════════════════════════════════════════

-- ─── Кто вошёл: аутентификация ───────────────────────────────────
--  Роль authenticated — не то же самое, что «клиент мини-аппа»:
--  Anonymous Sign-ins и e-mail-регистрация (если их включить в дашборде)
--  тоже выдают authenticated. Поэтому каждое право клиента проверяет
--  is_telegram_user(), а каждое право мастера — is_master() поверх неё.
--
--  telegram_id в app_metadata JWT пишет только Edge Function api/auth
--  (admin API, service role): сам пользователь app_metadata не меняет.
--  Совпадение с profiles.telegram_id привязывает сессию к аккаунту,
--  который вошёл через проверенный initData.
create or replace function public.jwt_telegram_id()
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when (auth.jwt() -> 'app_metadata' ->> 'telegram_id') ~ '^[0-9]{1,19}$'
      then (auth.jwt() -> 'app_metadata' ->> 'telegram_id')::bigint
  end
$$;

create or replace function public.is_telegram_user()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'authenticated'
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (
       select 1 from public.profiles p
        where p.id = auth.uid()
          and p.telegram_id = public.jwt_telegram_id()
     )
$$;

grant execute on function public.jwt_telegram_id()  to anon, authenticated;
grant execute on function public.is_telegram_user() to anon, authenticated;

-- ─── is_master(): авторизация мастера ────────────────────────────
--  Вошёл через Telegram И роль 'master' в profiles. Роль читается из
--  базы на каждый запрос, а не из JWT: снятая роль действует сразу.
--
--  ⚠️ Роль мастера выдаётся руками, в SQL-редакторе. Мастер сначала один
--  раз открывает кабинет из Telegram — так появляется её строка (с ролью
--  'user', кабинет скажет «Нет доступа»), — затем:
--    update public.profiles set role = 'master'
--     where telegram_id = <Telegram user id мастера>
--       and salon_id = <id салона мастера>;
--  и открывает кабинет заново. Свой id мастер узнаёт у @userinfobot.
--  salon_id — всегда, и для салона 1 тоже: если у неё есть аккаунт и в
--  чужом салоне (записывается к другому мастеру клиенткой), запрос без
--  него сделал бы её мастером и ТОГО салона — со всеми его клиентами
--  (у человека аккаунт в каждом салоне, где он входил, см. «Салоны»).
--  Никакой запрос из приложения роль не меняет: у authenticated нет
--  политик записи в profiles, а функция входа роль не пишет.
--
--  В политиках вызывается как (select public.is_master()) — так Postgres
--  считает её один раз на запрос, а не на каждую строку. security
--  invoker: свою строку profiles вызывающий читает сам (profiles_select_own).
create or replace function public.is_master()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select public.is_telegram_user()
     and exists (
       select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'master'
     )
$$;

grant execute on function public.is_master() to anon, authenticated;

-- ─── profiles: каждый видит только свою строку, не пишет никто ──────
--  Пишет только service role (Edge Function api/auth), она RLS
--  обходит. Ни insert-, ни update-, ни delete-политик нет — и права на
--  запись отозваны целиком: поднять себе роль нельзя ни запросом, ни
--  «первой строкой» до функции входа.
alter table public.profiles enable row level security;

drop policy if exists profiles_select_own  on public.profiles;
drop policy if exists profiles_insert_self on public.profiles;

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));

revoke insert, update, delete, truncate on public.profiles from anon, authenticated;

-- ─── Согласия на обработку персональных данных (152-ФЗ, ст. 9) ──────
--  Доказательство согласия: кто (Telegram id), на какую редакцию политики
--  (supabase/functions/_shared/consent.js) и когда. Пишет только
--  api/auth (service role) — ДО того, как заведёт аккаунт: без строки
--  на текущую редакцию функция отвечает 403 consent_required и ничего не
--  сохраняет.
--  Ключ — telegram_id, а не auth.users.id: строка должна пережить удаление
--  аккаунта и клиента (delete_client), иначе после отзыва согласия нечем
--  подтвердить, что до отзыва обработка была законной. Ни читать, ни
--  писать её не может никто, кроме service role.
--  Согласие — на салон (salon_id): оператор ПДн — мастер салона, и
--  согласие, данное одному мастеру, не разрешает обработку другому. Вход в
--  новый салон снова показывает экран согласия. Без FK на salons: строка
--  переживает и удаление салона (owner_purge_salon). salon_id null — строки
--  до согласий по салонам, чей аккаунт уже удалён: салон неизвестен, они
--  остаются как доказательство и ни к какому салону не подходят.
create table if not exists public.consents (
  telegram_id bigint      not null,
  salon_id    smallint,
  version     text        not null,
  accepted_at timestamptz not null default now(),
  constraint consents_tg_salon_version_uq unique nulls not distinct (telegram_id, salon_id, version)
);

-- Базы с согласиями «на всю базу» (primary key (telegram_id, version)):
-- салон — тот, где у этого Telegram id аккаунт (до согласий по салонам
-- аккаунт был ровно один). Один раз — пока жив старый ключ: позже у
-- человека может быть несколько салонов, и угадывать было бы нечем.
alter table public.consents add column if not exists salon_id smallint;
do $$
begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.consents'::regclass and conname = 'consents_pkey') then
    update public.consents c set salon_id = p.salon_id
      from public.profiles p
     where p.telegram_id = c.telegram_id and c.salon_id is null;
    alter table public.consents drop constraint consents_pkey;
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.consents'::regclass
                    and conname = 'consents_tg_salon_version_uq') then
    alter table public.consents
      add constraint consents_tg_salon_version_uq unique nulls not distinct (telegram_id, salon_id, version);
  end if;
end
$$;

alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;

alter table public.settings    enable row level security;
alter table public.services    enable row level security;
alter table public.days_off    enable row level security;
alter table public.days_open   enable row level security;
alter table public.info_blocks enable row level security;

-- Контент салона читают вошедшие этого салона (клиенты и мастер), пишет
-- его мастер. Анониму — ничего: до салонов прайс был публичным, теперь
-- анонимный запрос не знает, чей прайс ему нужен, и мини-апп читает
-- контент только после входа.
do $$
declare t text;
begin
  foreach t in array array['settings', 'services', 'days_off', 'days_open', 'info_blocks'] loop
    execute format('drop policy if exists %I_select_public on public.%I', t, t);
    execute format('drop policy if exists %I_select_salon  on public.%I', t, t);
    execute format('drop policy if exists %I_insert_auth   on public.%I', t, t);
    execute format('drop policy if exists %I_update_auth   on public.%I', t, t);
    execute format('drop policy if exists %I_delete_auth   on public.%I', t, t);

    execute format(
      'create policy %I_select_salon on public.%I for select to authenticated '
      'using (salon_id = (select public.current_salon_id()))', t, t);
    execute format(
      'create policy %I_insert_auth on public.%I for insert to authenticated '
      'with check ((select public.is_master()) and salon_id = (select public.current_salon_id()))', t, t);
    execute format(
      'create policy %I_update_auth on public.%I for update to authenticated '
      'using ((select public.is_master()) and salon_id = (select public.current_salon_id())) '
      'with check ((select public.is_master()) and salon_id = (select public.current_salon_id()))', t, t);
    execute format(
      'create policy %I_delete_auth on public.%I for delete to authenticated '
      'using ((select public.is_master()) and salon_id = (select public.current_salon_id()))', t, t);
  end loop;
end
$$;

-- ═══════════════════════════════════════════════════════════════
--  bookings — иначе, чем остальные таблицы: зарегистрироваться может
--  кто угодно, и открытый select отдал бы имена и комментарии всех
--  клиентов любому. Читает и правит все записи только мастер (кабинет);
--  клиент мини-аппа вставляет свою заявку, читает свои строки
--  (user_id = auth.uid()) и отменяет свою запись (cancel_own_booking).
-- ═══════════════════════════════════════════════════════════════

alter table public.bookings enable row level security;

drop policy if exists bookings_select_auth  on public.bookings;
drop policy if exists bookings_insert_anon  on public.bookings;
drop policy if exists bookings_insert_auth  on public.bookings;
drop policy if exists bookings_update_auth  on public.bookings;
drop policy if exists bookings_delete_auth  on public.bookings;

-- Мастер — все записи СВОЕГО салона, и только их.
create policy bookings_select_auth on public.bookings
  for select to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()));

-- Клиент видит только свои строки — те, что оставил со своего аккаунта.
-- Это не «select для authenticated» целиком (тот отдал бы любому
-- зарегистрировавшемуся чужие имена и комментарии): user_id ставит сервер
-- (guard_client_booking), подделать его нельзя. В строке нет ничего,
-- кроме того, что клиент прислал сам, и решения мастера по ней;
-- комментарии мастера о клиенте — в client_comments, туда доступа нет.
drop policy if exists bookings_select_own on public.bookings;
-- salon_id — с запасом: аккаунт и так в одном салоне, а запись с его
-- user_id в другом салоне не примет bookings_user_fkey.
create policy bookings_select_own on public.bookings
  for select to authenticated
  using (user_id = (select auth.uid()) and salon_id = (select public.current_salon_id()));

drop policy if exists bookings_insert_client on public.bookings;

-- Клиент мини-аппа создаёт только свою собственную новую заявку —
-- не может подделать статус "ok" или дату задним числом. Дата — по
-- Тбилиси, а не current_date (в базе это UTC), и с запасом в один день:
-- у клиента западнее Тбилиси «сегодня» по часам устройства — ещё
-- вчерашнее по Тбилиси (то же правило в guard_client_booking(), который
-- чистит и проверяет остальное в строке).
-- Мини-апп теперь только для вошедших, так что политика — для
-- authenticated (раньше anon). Политики складываются через OR:
-- bookings_insert_auth мастера рядом работает как прежде.
-- user_id проверяется по строке ПОСЛЕ before-триггеров, то есть после
-- того, как guard_client_booking() записал туда auth.uid().
create policy bookings_insert_client on public.bookings
  for insert to authenticated
  with check (
    status = 'new' and source = 'client'
    and user_id = (select auth.uid())
    and salon_id = (select public.current_salon_id())
    and day >= (now() at time zone 'Asia/Tbilisi')::date - 1
    and (select public.is_telegram_user())
  );

create policy bookings_insert_auth on public.bookings
  for insert to authenticated
  with check ((select public.is_master()) and salon_id = (select public.current_salon_id()));

create policy bookings_update_auth on public.bookings
  for update to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()))
  with check ((select public.is_master()) and salon_id = (select public.current_salon_id()));

create policy bookings_delete_auth on public.bookings
  for delete to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()));

-- ─── Устаревшие функции по client_token ──────────────────────────
--  booking_status(uuid[]) и cancel_own_booking(uuid) связывали заявку с
--  копией на устройстве клиента. Теперь клиент читает свои строки сам
--  (bookings_select_own), а отменяет по id — ниже.
drop function if exists public.booking_status(uuid[]);
drop function if exists public.cancel_own_booking(uuid);

-- ─── cancel_own_booking(): клиент отменяет свою запись ──────────────
--  Update-политику клиенту не даём: она открыла бы все колонки строки
--  (статус "ok", день, цену). Здесь security definer меняет ровно три
--  колонки — status, cancelled_by, cancel_seen — и только в строке, чей
--  user_id совпадает с вызывающим. Мастер видит отмену в «Заявках» →
--  «Отмены», окно освобождается для других клиентов.
--  Чужая или несуществующая запись — ошибка 42501 (PostgREST: 403), одна
--  и та же для обоих случаев, чтобы по ответу нельзя было перебрать
--  чужие id. Уже отменённую или прошедшую свою запись не трогаем
--  (повторный тап — не ошибка, а false).
create or replace function public.cancel_own_booking(p_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  if not public.is_telegram_user() then
    raise exception 'Войдите через Telegram' using errcode = '42501';
  end if;

  select * into bk from public.bookings b where b.id = p_id for update;
  if not found or bk.user_id is distinct from auth.uid()
     or bk.salon_id is distinct from public.current_salon_id() then
    raise exception 'Нет доступа к этой записи' using errcode = '42501';
  end if;
  -- today - 1 — то же правило, что у вставки (bookings_insert_client).
  if bk.status not in ('new', 'ok')
     or bk.day < (now() at time zone 'Asia/Tbilisi')::date - 1 then
    return false;
  end if;

  update public.bookings b
     set status = 'cancelled',
         cancelled_by = 'client',
         cancel_seen = false
   where b.id = p_id;
  return true;
end
$$;

-- Функции по умолчанию исполняемы для public — сужаем явно.
revoke all on function public.cancel_own_booking(bigint) from public, anon;
grant execute on function public.cancel_own_booking(bigint) to authenticated;

-- ─── reschedule_own_booking(): клиент переносит свою запись ─────────
--  Тот же приём, что у cancel_own_booking: update-политики у клиента
--  нет, функция меняет ровно день/время (и производные от услуги) в
--  СВОЕЙ строке — user_id из строки, а не из аргумента, id чужой записи
--  даёт 42501 (403).
--  Новое время проверяет assert_client_slot — то же правило, что у новой
--  заявки. Перенос возвращает запись в «Заявки» (status 'new'): даже
--  подтверждённую мастер подтверждает заново, пересечения с чужими
--  заявками, как и у новой заявки, разбирает она. Услуги — те же (все из
--  bookings.services), длительность — текущая из прайса (под неё
--  проверяется окно), а цена — прежняя, со строки: услуги не поменялись,
--  значит, и уговор (мастер могла поставить свою цену, не по прайсу) —
--  как у update_master_booking с тем же набором.
--  Возвращает строку целиком — клиенту можно читать свою строку и так
--  (bookings_select_own).
create or replace function public.reschedule_own_booking(
  p_id        bigint,
  p_day       date,
  p_start_min integer
)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  bk  public.bookings;
  svc public.services_pick;
  ids text[];
begin
  if not public.is_telegram_user() then
    raise exception 'Войдите через Telegram' using errcode = '42501';
  end if;

  select * into bk from public.bookings b where b.id = p_id for update;
  if not found or bk.user_id is distinct from auth.uid()
     or bk.salon_id is distinct from public.current_salon_id() then
    raise exception 'Нет доступа к этой записи' using errcode = '42501';
  end if;
  if bk.status not in ('new', 'ok')
     or bk.day < (now() at time zone 'Asia/Tbilisi')::date - 1 then
    raise exception 'Эту запись уже нельзя перенести';
  end if;
  select array_agg(e ->> 'id') into ids from jsonb_array_elements(bk.services) e;
  if ids is null then
    ids := array[bk.service_id];
  end if;
  -- Услугу удалили из прайса: id в снимке остался, а в services его нет
  -- (у одной услуги — и service_id обнулился).
  if array_position(ids, null) is not null
     or (select count(*) from public.services s
          where s.salon_id = bk.salon_id and s.id = any(ids)) <> cardinality(ids) then
    raise exception 'Этой услуги больше нет — отмените запись и запишитесь заново';
  end if;

  svc := public.assert_client_slot(ids, p_day, p_start_min);

  update public.bookings b
     set day          = p_day,
         start_min    = p_start_min,
         services     = svc.items,
         service_id   = svc.first_id,
         duration     = svc.duration,
         price        = bk.price,
         service_name = svc.label,
         status       = 'new',
         cancelled_by = '',
         cancel_seen  = false
   where b.id = p_id
  returning * into bk;
  return bk;
end
$$;

revoke all on function public.reschedule_own_booking(bigint, date, integer) from public, anon;
grant execute on function public.reschedule_own_booking(bigint, date, integer) to authenticated;

-- ═══════════════════════════════════════════════════════════════
--  Напоминания о записи — бот клиента пишет ему сам
--
--  Единственное место, где сервер пишет клиенту без его действия.
--  pg_cron (supabase/reminders-cron.sql) раз в несколько минут дёргает
--  Edge Function send-reminders, та берёт подошедшие записи через
--  claim_due_reminders() и шлёт sendMessage от бота клиента на
--  profiles.telegram_id. Токен бота живёт только в секретах функции,
--  в базу он не попадает.
--
--  Напоминание — только о ПОДТВЕРЖДЁННОЙ записи (status = 'ok') клиента
--  мини-аппа (user_id не пуст): у заявки время ещё не согласовано, а у
--  клиентов, которых мастер завела сама, нет Telegram-аккаунта в базе.
-- ═══════════════════════════════════════════════════════════════

-- Начало записи как момент времени: day/start_min — тбилисские дата и
-- минуты (см. busy_slots), now() — UTC.
create or replace function public.booking_starts_at(p_day date, p_start_min integer)
returns timestamptz
language sql
immutable
security invoker
set search_path = ''
as $$
  select (p_day + make_interval(mins => p_start_min)) at time zone 'Asia/Tbilisi'
$$;

-- Ищем только среди подтверждённых и ещё не напомненных.
create index if not exists bookings_reminder_due_idx
  on public.bookings (day, start_min)
  where status = 'ok' and reminded_at is null and user_id is not null;

-- ─── claim_due_reminders(): записи, о которых пора напомнить ──────
--  Окно — (now + 30 мин, now + settings.reminder_hours]: о записи,
--  которая начнётся меньше чем через полчаса, напоминать уже поздно.
--  Запись, подтверждённую позже, чем за reminder_hours, напомнят сразу.
--
--  Отметка reminded_at ставится ЗДЕСЬ, до отправки, в том же update,
--  что выбирает строки (for update skip locked): два наложившихся
--  запуска не возьмут одну запись дважды. Временная ошибка Telegram —
--  release_reminder() возвращает запись в очередь.
--
--  Только service role (Edge Function): клиенту и мастеру не нужно, а
--  ответ несёт telegram_id.
--
--  Все салоны за один вызов, у каждого своё reminder_hours; salon_id в
--  ответе — чтобы функция отправила напоминание ботом этого салона
--  (секрет SALON_BOTS), а не чужим.
--  drop: у функции сменился состав колонок ответа (salon_id), а create or
--  replace тип ответа не меняет.
drop function if exists public.claim_due_reminders(integer);
create or replace function public.claim_due_reminders(p_limit integer default 50)
returns table (
  booking_id   bigint,
  telegram_id  bigint,
  first_name   text,
  day          date,
  start_min    integer,
  service_name text,
  master_name  text,
  address      text,
  landmark     text,
  salon_id     smallint
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  today date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  return query
  with due as (
    select b.id
      from public.bookings b
      join public.profiles p on p.id = b.user_id
      join public.settings st on st.salon_id = b.salon_id
      -- Отключённый салон (консоль владельцев) не напоминает.
      join public.salons sa on sa.id = b.salon_id and sa.disabled_at is null
     where b.status = 'ok'
       and b.reminded_at is null
       and st.reminder_hours > 0
       and p.reminders
       and p.bot_unreachable_at is null
       -- day — для индекса; точная граница — по моменту начала ниже.
       and b.day between today and today + 4
       and public.booking_starts_at(b.day, b.start_min) > now() + interval '30 minutes'
       and public.booking_starts_at(b.day, b.start_min) <= now() + make_interval(hours => st.reminder_hours)
     order by b.day, b.start_min, b.id
     limit greatest(1, least(p_limit, 200))
     for update of b skip locked
  ), claimed as (
    update public.bookings b
       set reminded_at = now()
      from due
     where b.id = due.id
    returning b.id, b.salon_id, b.user_id, b.day, b.start_min, b.service_name
  )
  select c.id, p.telegram_id, p.first_name, c.day, c.start_min, c.service_name,
         st.master_name, st.address, st.landmark, c.salon_id
    from claimed c
    join public.profiles p on p.id = c.user_id
    join public.settings st on st.salon_id = c.salon_id
   order by c.day, c.start_min, c.id;
end
$$;

-- ─── release_reminder(): не дошло — попробовать в следующий раз ─────
--  Для временных ошибок (сеть, 429, 5xx Telegram). Только если запись
--  всё ещё та же: отметку, сброшенную переносом, трогать незачем.
create or replace function public.release_reminder(p_id bigint)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.bookings set reminded_at = null
   where id = p_id and reminded_at is not null
$$;

-- ─── mark_bot_unreachable(): Telegram ответил 403 ──────────────────
--  Бот заблокирован или ему не разрешали писать. Без отметки каждый
--  запуск снова получал бы 403 на каждую запись этого клиента.
--  Только в салоне p_salon: 403 ответил бот ЭТОГО салона, а бот другого
--  салона, где у того же человека тоже аккаунт, может писать ему дальше.
create or replace function public.mark_bot_unreachable(p_salon smallint, p_telegram_id bigint)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.profiles set bot_unreachable_at = now()
   where salon_id = p_salon and telegram_id = p_telegram_id and bot_unreachable_at is null
$$;

-- Прежняя форма без салона — только пока задеплоены api/send-reminders,
-- которые её зовут; удалить следующим прогоном после их деплоя
-- (.claude/plans/multi-salon-account.plan.md, Task 6). Помечает все
-- аккаунты человека — как и раньше, когда аккаунт был один.
create or replace function public.mark_bot_unreachable(p_telegram_id bigint)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.profiles set bot_unreachable_at = now()
   where telegram_id = p_telegram_id and bot_unreachable_at is null
$$;

revoke all on function public.claim_due_reminders(integer)  from public, anon, authenticated;
revoke all on function public.release_reminder(bigint)      from public, anon, authenticated;
revoke all on function public.mark_bot_unreachable(smallint, bigint) from public, anon, authenticated;
revoke all on function public.mark_bot_unreachable(bigint)  from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer)  to service_role;
grant execute on function public.release_reminder(bigint)      to service_role;
grant execute on function public.mark_bot_unreachable(smallint, bigint) to service_role;
grant execute on function public.mark_bot_unreachable(bigint)  to service_role;

-- ─── set_reminders(): клиент включает и выключает напоминания ─────
--  Писать в profiles клиенту нельзя вовсе (см. RLS profiles) — эта
--  функция меняет ровно одну колонку в строке вызывающего. Включение
--  заодно снимает отметку «бот недоступен»: клиент только что разрешил
--  боту писать (requestWriteAccess в мини-аппе). Если нет — следующая
--  отправка снова получит 403 и поставит её обратно.
create or replace function public.set_reminders(p_enabled boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_telegram_user() then
    raise exception 'Войдите через Telegram' using errcode = '42501';
  end if;
  update public.profiles
     set reminders = coalesce(p_enabled, true),
         bot_unreachable_at = case when coalesce(p_enabled, true) then null else bot_unreachable_at end
   where id = auth.uid();
  return coalesce(p_enabled, true);
end
$$;

revoke all on function public.set_reminders(boolean) from public, anon;
grant execute on function public.set_reminders(boolean) to authenticated;

-- ═══════════════════════════════════════════════════════════════
--  clients — как bookings: телефон и комментарии мастера не должны
--  светиться анониму. anon-политик нет вовсе. Мастер читает, правит
--  и заводит клиентов («Новый клиент» в кабинете); удалять строку
--  напрямую не может никто — у клиента есть история записей. Удаляет
--  клиента только delete_client() — вместе с его записями.
-- ═══════════════════════════════════════════════════════════════

alter table public.clients enable row level security;

drop policy if exists clients_select_auth on public.clients;
drop policy if exists clients_insert_auth on public.clients;
drop policy if exists clients_update_auth on public.clients;

create policy clients_select_auth on public.clients
  for select to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()));

create policy clients_insert_auth on public.clients
  for insert to authenticated
  with check ((select public.is_master()) and salon_id = (select public.current_salon_id()));

create policy clients_update_auth on public.clients
  for update to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()))
  with check ((select public.is_master()) and salon_id = (select public.current_salon_id()));

-- ─── client_comments: только мастер ─────────────────────────────

alter table public.client_comments enable row level security;

drop policy if exists client_comments_select_auth on public.client_comments;
drop policy if exists client_comments_insert_auth on public.client_comments;
drop policy if exists client_comments_delete_auth on public.client_comments;

-- Комментарий к клиенту чужого салона не примет client_comments_client_fkey.
create policy client_comments_select_auth on public.client_comments
  for select to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()));

create policy client_comments_insert_auth on public.client_comments
  for insert to authenticated
  with check ((select public.is_master()) and salon_id = (select public.current_salon_id()));

create policy client_comments_delete_auth on public.client_comments
  for delete to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()));

-- ─── client_invites: приглашение клиента в мини-апп ─────────────
--  Карточку, которую мастер завела сама, нельзя привязать к аккаунту по
--  юзернейму со стороны клиента (см. link_booking_client: юзернейм
--  меняют и занимают другие). Вместо этого клиенту приходит приглашение
--  от бота с кнопками «Принять» / «Отклонить» (create_client_invite и
--  bot_* ниже, Edge Functions api/invite и api/bot): бот пишет сам,
--  если клиент уже в приложении, иначе мастер шлёт ему в чат ссылку
--  t.me/<бот>?start=c_<код>. Код знает только тот, кому его отправили.
--
--  Код — 32 hex-символа (gen_random_uuid без дефисов: 122 случайных
--  бита), одноразовый: принятый, отклонённый, просроченный или
--  заменённый новым больше не работает. Удаление карточки уносит её коды.
--  telegram_id — кто ответил в боте; принявший без аккаунта получает
--  карточку при первом входе в приложение (profiles_claim_invites).
--  Читает мастер (статус в «Клиенты»), пишут только функции ниже.
create table if not exists public.client_invites (
  code        text primary key check (code ~ '^[0-9a-f]{32}$'),
  salon_id    smallint not null default public.current_salon_id() references public.salons(id),
  client_id   bigint not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days',
  accepted_at timestamptz,
  declined_at timestamptz,
  telegram_id bigint,
  constraint client_invites_client_fkey foreign key (salon_id, client_id)
    references public.clients (salon_id, id) on delete cascade
);
alter table public.client_invites add column if not exists telegram_id bigint;

create index if not exists client_invites_salon_telegram_idx
  on public.client_invites (salon_id, telegram_id)
  where telegram_id is not null;

create index if not exists client_invites_salon_client_idx
  on public.client_invites (salon_id, client_id, created_at desc);

alter table public.client_invites enable row level security;
revoke all on public.client_invites from anon, authenticated;
grant select on public.client_invites to authenticated;

drop policy if exists client_invites_select_master on public.client_invites;
create policy client_invites_select_master on public.client_invites
  for select to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()));

-- ─── client_app_match(): есть ли в приложении аккаунт с этим юзернеймом ─
--  Для «Клиент уже в приложении — бот пришлёт приглашение»: профили
--  мастеру не видны (profiles_select_own), поэтому security definer, но
--  наружу — только да/нет и только мастеру своего салона. Регистр не
--  важен: Telegram юзернеймы его не различает.
create or replace function public.client_app_match(p_salon smallint, p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_username, '') <> ''
     and p_salon = public.current_salon_id()
     and public.is_master()
     and exists (
       select 1 from public.profiles p
        where p.salon_id = p_salon
          and p.role = 'user'
          and lower(p.telegram_username) = lower(p_username)
     )
$$;

revoke all on function public.client_app_match(smallint, text) from public, anon;
grant execute on function public.client_app_match(smallint, text) to authenticated;

-- ─── client_stats: клиенты + производные показатели для «Клиенты» ─
--  security_invoker = on — задан ЯВНО: по умолчанию вьюха в Postgres
--  исполняется от владельца и обходит RLS, а Supabase по default
--  privileges выдаёт anon select на каждую новую вьюху в public —
--  вместе это отдало бы телефоны всех клиентов по публичному ключу.
--  С invoker вьюха наследует RLS clients/bookings: мастер видит клиентов
--  своего салона, все остальные — ничего.
--
--  visit_count / last_visit_at — только ПРОШЕДШИЕ записи (визит, а не
--  заявка), по местному времени салона: day/start_min хранятся как
--  тбилисские дата и минуты, а now() — в UTC.
--  favorite_service_id — самая частая услуга среди ПОДТВЕРЖДЁННЫХ
--  записей клиента (прошлых и будущих; неразобранная заявка — ещё не
--  выбор клиента); название берётся текущее, из services.
--  ::int — та же причина, что у services.price integer, а не numeric:
--  PostgREST отдаёт numeric/bigint-агрегаты строкой JSON.
--
--  drop, а не create or replace: replace не умеет убирать колонку
--  (note) и менять состав колонок.
drop view if exists public.client_stats;
create view public.client_stats
  with (security_invoker = on) as
  select
    c.id,
    c.name,
    c.telegram_username,
    c.phone,
    c.channel,
    c.created_at,
    -- Карточка привязана к аккаунту мини-аппа: её записи клиент видит в
    -- «Мои записи». Сам user_id кабинету не нужен.
    c.user_id is not null as in_app,
    -- Не привязана, но аккаунт с её юзернеймом в приложении есть —
    -- приглашение ему пришлёт сам бот (Edge Function api/invite).
    c.user_id is null and public.client_app_match(c.salon_id, c.telegram_username) as app_match,
    -- Последнее приглашение, пока карточка не привязана: 'pending' —
    -- ждёт подтверждения клиента, 'accepted' — принял в боте, но в
    -- приложение ещё не входил, 'declined', 'expired'; иначе null.
    case
      when c.user_id is not null or inv.created_at is null then null
      when inv.declined_at is not null then 'declined'
      when inv.accepted_at is not null then 'accepted'
      when inv.expires_at < now() then 'expired'
      else 'pending'
    end as invite_status,
    v.visit_count,
    v.last_visit_at,
    fav.service_id as favorite_service_id,
    s.name as favorite_service_name
  from public.clients c
  left join lateral (
    select count(*)::int as visit_count, max(b.day) as last_visit_at
    from public.bookings b
    where b.client_id = c.id
      and b.status = 'ok' -- неподтверждённая заявка — не визит
      and b.day + make_interval(mins => b.start_min)
          < (now() at time zone 'Asia/Tbilisi')
  ) v on true
  left join lateral (
    select b2.service_id
    from public.bookings b2
    where b2.client_id = c.id and b2.service_id is not null and b2.status = 'ok'
    group by b2.service_id
    order by count(*) desc, max(b2.day) desc
    limit 1
  ) fav on true
  left join lateral (
    select i.created_at, i.expires_at, i.accepted_at, i.declined_at
    from public.client_invites i
    where i.salon_id = c.salon_id and i.client_id = c.id
    order by i.created_at desc
    limit 1
  ) inv on true
  left join public.services s on s.salon_id = c.salon_id and s.id = fav.service_id;

revoke all on public.client_stats from anon;
grant select on public.client_stats to authenticated;

-- ─── free_slots(): свободные старты под услугу, для «Новой записи» ─
--  Считается на сервере, а не в кабинете: там же, где проверяет
--  create_master_booking(), — одно правило на показ и на запись.
--  Старт подходит, если вся услуга [t, t + duration):
--    • укладывается в рабочие часы даты (hours_for_day: график дня
--      недели, days_off, days_open);
--    • не пересекает ни одну запись и ни одно закрытое окошко
--      (у закрытого окошка длина — шаг сетки, как в busy_slots);
--    • не в прошлом (сегодня — строго позже текущего времени);
--    • стоит на сетке settings.slot_step_minutes от начала рабочего
--      дня — той же, что строки панели «День», иначе «Записать» в
--      свободной строке предлагал бы время, которого нет в списке.
--  security invoker: читает bookings под RLS вызывающего, поэтому
--  исполнять её может только authenticated (см. revoke ниже).
--
--  p_exclude_id — запись, которую переносят: её собственное время не
--  должно считаться занятым (иначе сдвинуть запись на полчаса нельзя).
--  drop перед create: у функции сменился список аргументов, а create
--  or replace завёл бы вторую перегрузку рядом со старой.
--  Услуг может быть несколько — одним окном подряд, длина — их сумма
--  (как у services_total()).
drop function if exists public.free_slots(date, text);
drop function if exists public.free_slot_counts(date, integer, text, bigint);
drop function if exists public.free_slots(date, text, bigint);
create or replace function public.free_slots(
  p_day         date,
  p_service_ids text[],
  p_exclude_id  bigint default null
)
returns table (start_min integer)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  local_now timestamp := now() at time zone 'Asia/Tbilisi';
  sid       smallint := public.current_salon_id();
  wh        jsonb;
  hours     jsonb;
  dur       integer;
  step      integer;
  open_min  integer;
  close_min integer;
  now_min   integer;
begin
  -- Под RLS клиента функция видела бы только его записи и посчитала бы
  -- занятое свободным — не ошибка безопасности, но и не его функция.
  if not public.is_master() then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;

  -- RLS и так оставит мастеру только её салон; фильтр явный — так
  -- функция не зависит от политик каждой таблицы.
  select st.working_hours, st.slot_step_minutes into wh, step
    from public.settings st where st.salon_id = sid;
  -- Не все услуги нашлись — свободного времени под них нет.
  select case when count(distinct sv.id) = coalesce(cardinality(p_service_ids), 0)
              then sum(sv.duration)::int end
    into dur
    from public.services sv
   where sv.salon_id = sid and sv.id = any(p_service_ids);
  if wh is null or dur is null or p_day < local_now::date then
    return;
  end if;
  hours := public.hours_for_day(p_day);
  if hours is null or jsonb_typeof(hours) <> 'object' then
    return;
  end if;

  open_min  := extract(epoch from (hours ->> 'from')::time)::int / 60;
  close_min := extract(epoch from (hours ->> 'to')::time)::int / 60;
  now_min   := case when p_day = local_now::date
                 then extract(epoch from local_now::time)::int / 60
                 else -1 end;

  return query
    select g.m
    from generate_series(open_min, close_min - dur, step) as g(m)
    where g.m > now_min
      and not exists (
        select 1 from public.bookings b
        where b.salon_id = sid
          and b.day = p_day
          and b.status <> 'cancelled'
          and b.id is distinct from p_exclude_id
          and b.start_min < g.m + dur
          and g.m < b.start_min + b.duration
      )
      and not exists (
        select 1 from public.blocked_slots x
        where x.salon_id = sid
          and x.day = p_day
          and x.start_min < g.m + dur
          and g.m < x.start_min + step
      )
    order by g.m;
end
$$;

revoke all on function public.free_slots(date, text[], bigint) from public, anon;
grant execute on function public.free_slots(date, text[], bigint) to authenticated;

-- ─── free_slot_counts(): сколько свободных стартов в каждом дне ────
--  Для шага «Выберите день» листа записи: список из трёх недель с
--  «свободно окошек: N» — одним запросом, а не двадцатью одним. Считает
--  та же free_slots(), так что число всегда совпадает со списком времени
--  на следующем шаге. p_days ограничен, чтобы случайный огромный
--  диапазон не превратился в тяжёлый запрос.
create or replace function public.free_slot_counts(
  p_from        date,
  p_days        integer,
  p_service_ids text[],
  p_exclude_id  bigint default null
)
returns table (day date, free_count integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select d::date,
         (select count(*)::int
            from public.free_slots(d::date, p_service_ids, p_exclude_id))
  from generate_series(
    p_from,
    p_from + (least(greatest(p_days, 1), 62) - 1),
    interval '1 day'
  ) as d
  order by 1
$$;

revoke all on function public.free_slot_counts(date, integer, text[], bigint) from public, anon;
grant execute on function public.free_slot_counts(date, integer, text[], bigint) to authenticated;

-- ─── create_master_booking(): мастер записывает клиента сама ──────
--  Одна транзакция на «клиент + запись»: новый клиент из «Новый
--  клиент» не должен остаться сиротой, если слот успели занять.
--  Запись сразу подтверждённая (status 'ok', source 'master') — в
--  «Заявки» она не попадает. Время перепроверяется по free_slots()
--  под advisory-локом дня: две вкладки кабинета не запишут двоих на
--  одно окно. (Заявка клиента лок не берёт — её мастер и так
--  разбирает руками.)
--  p_price — цена, о которой мастер договорилась с клиентом (бывает не
--  по прайсу); null — сумма по прайсу (services_total). Пределы — те же,
--  что у bookings_price_check и validatePrice() в src/admin/api.js.
--  Старые версии удаляются: иначе они остались бы перегрузками (без
--  телеграма, канала и комментария; без цены).
drop function if exists public.create_master_booking(bigint, text, text, text, date, integer);
drop function if exists public.create_master_booking(bigint, text, text, text, text, text, date, integer, text);
drop function if exists public.create_master_booking(bigint, text, text, text, text, text[], date, integer, text);
create or replace function public.create_master_booking(
  p_client_id    bigint,
  p_new_name     text,
  p_new_phone    text,
  p_new_telegram text,
  p_new_channel  text,
  p_service_ids  text[],
  p_day          date,
  p_start_min    integer,
  p_comment      text,
  p_price        integer default null
)
returns bigint
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  sid    smallint := public.current_salon_id();
  svc    public.services_pick;
  cl     public.clients;
  new_id bigint;
begin
  -- RLS (clients, bookings) и так не пустит не-мастера, но явная
  -- проверка — первая: 403 вместо «Клиент не найден», и функция не
  -- полагается на то, что каждая её таблица закрыта политикой.
  if not public.is_master() then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;

  if p_price is not null and (p_price < 0 or p_price > 99999) then
    raise exception 'Цена — от 0 до 99 999 ₽';
  end if;

  svc := public.services_total(p_service_ids);

  -- Лок дня — свой у каждого салона: у разных мастеров разные окна.
  perform pg_advisory_xact_lock(hashtext('bookings:' || sid || ':' || p_day::text));
  if not exists (
    select 1 from public.free_slots(p_day, p_service_ids) f
    where f.start_min = p_start_min
  ) then
    raise exception 'Это время уже занято — выберите другое';
  end if;

  if p_client_id is not null then
    select * into cl from public.clients c where c.salon_id = sid and c.id = p_client_id;
    if not found then
      raise exception 'Клиент не найден — обновите страницу';
    end if;
  else
    if coalesce(btrim(p_new_name), '') = '' then
      raise exception 'Укажите имя клиента.';
    end if;
    insert into public.clients (salon_id, name, phone, telegram_username, channel)
      values (
        sid,
        btrim(p_new_name),
        coalesce(btrim(p_new_phone), ''),
        regexp_replace(coalesce(btrim(p_new_telegram), ''), '^@+', ''),
        coalesce(p_new_channel, '')
      )
      returning * into cl;
  end if;

  -- user_id — аккаунт клиента, если он есть: по нему клиент видит запись
  -- в «Мои записи» (bookings_select_own). Без него запись, которую мастер
  -- добавила клиенту из мини-аппа, ему не видна.
  insert into public.bookings (
    salon_id, day, start_min, duration, price, service_id, service_name, services,
    client_name, client_username, comment, status, source, client_id, user_id
  ) values (
    sid, p_day, p_start_min, svc.duration, coalesce(p_price, svc.price), svc.first_id, svc.label, svc.items,
    cl.name, cl.telegram_username, left(coalesce(btrim(p_comment), ''), 1000),
    'ok', 'master', cl.id, cl.user_id
  )
  returning id into new_id;

  return new_id;
end
$$;

revoke all on function public.create_master_booking(bigint, text, text, text, text, text[], date, integer, text, integer)
  from public, anon;
grant execute on function public.create_master_booking(bigint, text, text, text, text, text[], date, integer, text, integer)
  to authenticated;

-- ─── update_master_booking(): правка записи из листа «Изменить» ───
--  Одним вызовом: данные клиента (имя/телефон/телеграм), смена клиента
--  на другого или нового, услуга, перенос, комментарий — и запись
--  становится подтверждённой (сохранение заявки = её подтверждение).
--  Одна транзакция по той же причине, что у create_master_booking:
--  новый клиент не должен остаться сиротой, если новое время заняли.
--
--  Время перепроверяется, только если поменялись день, старт или
--  услуга, — и без самой этой записи (p_exclude_id в free_slots):
--  иначе нельзя было бы сдвинуть запись на полчаса в пределах её же
--  окна. Если услуги те же (тот же набор id), цена и длительность
--  остаются прежними — это то, что уже согласовано с клиентом (см.
--  денормализацию выше).
--  p_client_channel = null — канал клиента не трогаем (форма правки
--  его не показывает).
--  p_price — новая цена записи (мастер договорилась о другой); null —
--  как выше: тот же набор услуг — прежняя, другой — по прайсу.
drop function if exists public.update_master_booking(bigint, bigint, text, text, text, text, text, date, integer, text);
drop function if exists public.update_master_booking(bigint, bigint, text, text, text, text, text[], date, integer, text);
create or replace function public.update_master_booking(
  p_id              bigint,
  p_client_id       bigint,
  p_client_name     text,
  p_client_phone    text,
  p_client_telegram text,
  p_client_channel  text,
  p_service_ids     text[],
  p_day             date,
  p_start_min       integer,
  p_comment         text,
  p_price           integer default null
)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  sid      smallint := public.current_salon_id();
  bk       public.bookings;
  svc      public.services_pick;
  cl       public.clients;
  nm       text := coalesce(btrim(p_client_name), '');
  tgu      text := regexp_replace(coalesce(btrim(p_client_telegram), ''), '^@+', '');
  same_svc boolean;
  moved    boolean;
begin
  if not public.is_master() then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;

  if nm = '' then
    raise exception 'Укажите имя клиента.';
  end if;
  if p_price is not null and (p_price < 0 or p_price > 99999) then
    raise exception 'Цена — от 0 до 99 999 ₽';
  end if;

  svc := public.services_total(p_service_ids);

  perform pg_advisory_xact_lock(hashtext('bookings:' || sid || ':' || p_day::text));
  select * into bk from public.bookings b where b.salon_id = sid and b.id = p_id for update;
  if not found then
    raise exception 'Запись не найдена — обновите страницу';
  end if;
  -- Отменённую запись сохранение «Изменить» не воскрешает: клиент уже
  -- видит у себя «отменена».
  if bk.status = 'cancelled' then
    raise exception 'Запись уже отменена — обновите страницу';
  end if;

  -- Порядок не важен: снимок лежит в порядке прайса на момент записи.
  same_svc := (select array_agg(e ->> 'id' order by e ->> 'id') from jsonb_array_elements(bk.services) e)
              is not distinct from
              (select array_agg(x order by x) from unnest(p_service_ids) x);
  moved := bk.day <> p_day
        or bk.start_min <> p_start_min
        or not same_svc;
  if moved and not exists (
    select 1 from public.free_slots(p_day, p_service_ids, p_id) f
    where f.start_min = p_start_min
  ) then
    raise exception 'Это время уже занято — выберите другое';
  end if;
  -- Время не менялось, но сохранение подтверждает заявку: она не должна
  -- лечь поверх уже подтверждённой записи (две заявки клиентов на одно
  -- окно — обычное дело, см. CLAUDE.md).
  if not moved and bk.status <> 'ok' and exists (
    select 1 from public.bookings o
    where o.salon_id = bk.salon_id
      and o.day = bk.day
      and o.id <> bk.id
      and o.status = 'ok'
      and o.start_min < bk.start_min + bk.duration
      and bk.start_min < o.start_min + o.duration
  ) then
    raise exception 'На это время уже есть подтверждённая запись — выберите другое';
  end if;

  if p_client_id is null then
    insert into public.clients (salon_id, name, phone, telegram_username, channel)
      values (sid, nm, coalesce(btrim(p_client_phone), ''), tgu, coalesce(p_client_channel, ''))
      returning * into cl;
  else
    update public.clients c
       set name = nm,
           phone = coalesce(btrim(p_client_phone), ''),
           telegram_username = tgu,
           channel = coalesce(p_client_channel, c.channel)
     where c.salon_id = sid and c.id = p_client_id
     returning * into cl;
    if not found then
      raise exception 'Клиент не найден — обновите страницу';
    end if;
  end if;

  update public.bookings b set
    day             = p_day,
    start_min       = p_start_min,
    service_id      = case when same_svc then b.service_id   else svc.first_id end,
    services        = case when same_svc then b.services     else svc.items    end,
    service_name    = case when same_svc then b.service_name else svc.label    end,
    duration        = case when same_svc then b.duration     else svc.duration end,
    price           = coalesce(p_price, case when same_svc then b.price else svc.price end),
    client_id       = cl.id,
    -- Запись переходит к другому клиенту — и к его аккаунту (или ни к
    -- чьему); тот же клиент — аккаунт не трогаем.
    user_id         = case when bk.client_id is distinct from cl.id then cl.user_id else b.user_id end,
    client_name     = cl.name,
    client_username = cl.telegram_username,
    comment         = left(coalesce(btrim(p_comment), ''), 1000),
    status          = 'ok'
  where b.id = p_id;
end
$$;

revoke all on function public.update_master_booking(bigint, bigint, text, text, text, text, text[], date, integer, text, integer)
  from public, anon;
grant execute on function public.update_master_booking(bigint, bigint, text, text, text, text, text[], date, integer, text, integer)
  to authenticated;

-- Разово: записи, которые мастер завела клиентам с аккаунтом до того,
-- как create/update_master_booking начали ставить user_id, — клиент их
-- не видел. Повторный запуск ничего не меняет.
update public.bookings b
   set user_id = c.user_id
  from public.clients c
 where b.client_id = c.id
   and b.user_id is null
   and c.user_id is not null;

-- ─── approve_booking(): «Подтвердить» в «Заявках» ─────────────────
--  Раньше это был голый update status = 'ok' из кабинета — две
--  пересекающиеся заявки подтверждались обе. Теперь подтверждение
--  проверяет, что окно не занято другой ПОДТВЕРЖДЁННОЙ записью, под
--  тем же advisory-локом дня, что create/update_master_booking.
--  Повторное подтверждение — не ошибка.
create or replace function public.approve_booking(p_id bigint)
returns void
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  if not public.is_master() then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;

  select * into bk from public.bookings b
   where b.salon_id = public.current_salon_id() and b.id = p_id;
  if not found then
    raise exception 'Заявка не найдена — обновите страницу';
  end if;

  perform pg_advisory_xact_lock(hashtext('bookings:' || bk.salon_id || ':' || bk.day::text));
  select * into bk from public.bookings b where b.salon_id = bk.salon_id and b.id = p_id for update;
  if not found then
    raise exception 'Заявка не найдена — обновите страницу';
  end if;
  if bk.status = 'ok' then
    return;
  end if;
  if bk.status = 'cancelled' then
    raise exception 'Клиент уже отменил эту заявку — обновите страницу';
  end if;

  if exists (
    select 1 from public.bookings o
    where o.salon_id = bk.salon_id
      and o.day = bk.day
      and o.id <> bk.id
      and o.status = 'ok'
      and o.start_min < bk.start_min + bk.duration
      and bk.start_min < o.start_min + o.duration
  ) then
    raise exception 'На это время уже есть подтверждённая запись — перенесите заявку через «Изменить»';
  end if;

  update public.bookings b set status = 'ok' where b.id = p_id;
end
$$;

revoke all on function public.approve_booking(bigint) from public, anon;
grant execute on function public.approve_booking(bigint) to authenticated;

-- ─── delete_client(): «Удалить клиента» вместе со всем, что к нему ─
--  привязано. Записи (прошлые, будущие и неподтверждённые заявки) и
--  комментарии уходят в той же транзакции, что и карточка. Каскадом
--  по внешнему ключу этого не сделать: bookings.client_id — on delete
--  set null, и так и должно остаться для всех прочих путей, иначе
--  записи тихо пропадали бы из расписания.
--
--  security definer: прямого delete-права на clients нет ни у кого
--  (см. RLS clients выше) — удалить клиента можно только так, целиком,
--  а не оставив его записи сиротами. Исполнять может только
--  authenticated, как и остальные функции мастера.
--
--  Идемпотентна: уже удалённый клиент — не ошибка, а нули в ответе
--  (второй тап или вторая вкладка кабинета).
--
--  Больше к клиенту ничего не привязано: visit_count, last_visit_at и
--  любимая услуга — это вьюха client_stats, она пересчитывается сама.
create or replace function public.delete_client(p_id bigint)
returns table (bookings_deleted integer, comments_deleted integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  sid smallint := public.current_salon_id();
  nb  integer := 0;
  nc  integer := 0;
begin
  -- security definer обходит RLS — право проверяем сами, как политики:
  -- мастер, и клиент — её салона. Клиент чужого салона — как несуществующий
  -- (нули): по ответу не узнать, есть ли такой id у другого мастера.
  if not public.is_master() then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;

  -- Блокировка строки: заявка, которую link_booking_client() сейчас
  -- привязывает к этому клиенту, дождётся конца транзакции и не
  -- проскочит мимо удаления.
  perform 1 from public.clients c where c.salon_id = sid and c.id = p_id for update;
  if not found then
    return query select 0, 0;
    return;
  end if;

  delete from public.bookings b where b.salon_id = sid and b.client_id = p_id;
  get diagnostics nb = row_count;
  delete from public.client_comments cm where cm.salon_id = sid and cm.client_id = p_id;
  get diagnostics nc = row_count;
  delete from public.clients c where c.salon_id = sid and c.id = p_id;

  return query select nb, nc;
end
$$;

revoke all on function public.delete_client(bigint) from public, anon;
grant execute on function public.delete_client(bigint) to authenticated;

-- ═══════════════════════════════════════════════════════════════
--  Карточка клиента и его аккаунт мини-аппа
--
--  Записи карточки клиент видит в «Мои записи», только если у карточки
--  есть аккаунт (clients.user_id → bookings.user_id). Заявка из мини-аппа
--  находит карточку только по аккаунту (link_booking_client), поэтому
--  карточку, которую мастер завела сама, привязывают:
--    • триггер clients_link_account — мастер сохраняет карточку с
--      @юзернеймом, и аккаунт с ним в её салоне уже есть (клиент уже
--      входил): привязка сразу. Это решение мастера в момент, когда она
--      знает, кого записывает; со стороны клиента по юзернейму не
--      привязывается ничего;
--    • приглашение (client_invites) — клиент сам подтверждает в боте
--      кнопкой «Принять». Аккаунт есть (карточка появилась раньше него) —
--      бот пишет ему сам (Edge Function api/invite); аккаунта нет —
--      мастер шлёт ссылку на бота, бот присылает то же приглашение после
--      «Запустить» (api/bot). Принявший без аккаунта получает карточку
--      при первом входе в приложение (триггер profiles_claim_invites).
--  Если у аккаунта уже есть своя карточка (оставлял заявки), она
--  вливается в карточку мастера: записи, комментарии, пустые поля.
-- ═══════════════════════════════════════════════════════════════

-- ─── attach_client_account(): привязать карточку к аккаунту ─────
--  Общая часть bot_answer_client_invite и profiles_claim_invites; сама
--  права не проверяет и никому не выдана. Записи карточки получают user_id через
--  триггер clients_account_to_bookings.
create or replace function public.attach_client_account(p_salon smallint, p_client_id bigint, p_uid uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  own public.clients;
begin
  select * into own from public.clients c
   where c.salon_id = p_salon and c.user_id = p_uid and c.id <> p_client_id
   for update;
  if found then
    -- Сначала снять с неё аккаунт и юзернейм: оба уникальны.
    update public.clients c set user_id = null, telegram_username = '' where c.id = own.id;
    update public.bookings b set client_id = p_client_id
     where b.salon_id = p_salon and b.client_id = own.id;
    update public.client_comments cm set client_id = p_client_id
     where cm.salon_id = p_salon and cm.client_id = own.id;
    delete from public.clients c where c.id = own.id;
  end if;

  update public.clients c
     set user_id           = p_uid,
         name              = case when c.name = '' then coalesce(own.name, '') else c.name end,
         phone             = case when c.phone = '' then coalesce(own.phone, '') else c.phone end,
         telegram_username = case when c.telegram_username = ''
                                  then coalesce(own.telegram_username, '') else c.telegram_username end
   where c.salon_id = p_salon and c.id = p_client_id;

  update public.client_invites i set accepted_at = now()
   where i.salon_id = p_salon and i.client_id = p_client_id
     and i.accepted_at is null and i.declined_at is null;
end
$$;

revoke all on function public.attach_client_account(smallint, bigint, uuid) from public, anon, authenticated;

-- ─── Триггеры clients: привязка при сохранении мастером ─────────
--  before insert / update юзернейма: если сохраняет мастер (не заявка
--  клиента — у link_booking_client свой путь, только по аккаунту),
--  карточка ещё без аккаунта, а в салоне ровно один аккаунт с этим
--  юзернеймом и без своей карточки — он и есть. Аккаунт со своей
--  карточкой не трогаем: это слияние двух карточек, на него соглашается
--  сам клиент — приглашением от бота (client_stats.app_match).
--  security definer — читать чужие profiles; салон фильтруется явно.
create or replace function public.clients_link_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ids uuid[];
begin
  if new.user_id is not null or new.telegram_username = ''
     or new.salon_id is distinct from public.current_salon_id()
     or not public.is_master() then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.telegram_username is not distinct from old.telegram_username then
    return new;
  end if;
  select array_agg(p.id) into ids
    from public.profiles p
   where p.salon_id = new.salon_id
     and p.role = 'user'
     and lower(p.telegram_username) = lower(new.telegram_username)
     and not exists (select 1 from public.clients c where c.user_id = p.id);
  if cardinality(ids) = 1 then
    new.user_id := ids[1];
  end if;
  return new;
end
$$;

drop trigger if exists clients_link_account on public.clients;
create trigger clients_link_account
  before insert or update of telegram_username on public.clients
  for each row execute function public.clients_link_account();

--  after update: карточка получила аккаунт — её записи тоже (так они
--  появляются у клиента в «Мои записи»). Одно место на все пути:
--  триггер выше и attach_client_account.
create or replace function public.clients_account_to_bookings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.bookings b set user_id = new.user_id
   where b.salon_id = new.salon_id and b.client_id = new.id
     and b.user_id is distinct from new.user_id;
  return new;
end
$$;

drop trigger if exists clients_account_to_bookings on public.clients;
-- Без «of user_id»: такой триггер смотрит на список SET запроса, а
-- user_id ставит триггер clients_link_account выше — в SET его нет.
create trigger clients_account_to_bookings
  after update on public.clients
  for each row
  when (new.user_id is not null and new.user_id is distinct from old.user_id)
  execute function public.clients_account_to_bookings();

-- ─── create_client_invite(): код приглашения для карточки ───────
--  Только карточке без аккаунта и с юзернеймом: по нему бот находит
--  клиента в приложении, а мастер — чат с ним для ссылки. Зовёт Edge
--  Function api/invite с JWT мастера. Прежние неотвеченные коды
--  карточки удаляются — работает только последний.
create or replace function public.create_client_invite(p_client_id bigint)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  sid  smallint := public.current_salon_id();
  cl       public.clients;
  new_code text := replace(gen_random_uuid()::text, '-', '');
begin
  if not public.is_master() then
    raise exception 'Нет доступа' using errcode = '42501';
  end if;
  select * into cl from public.clients c where c.salon_id = sid and c.id = p_client_id for update;
  if not found then
    raise exception 'Клиент не найден — обновите страницу';
  end if;
  if cl.user_id is not null then
    raise exception 'Клиент уже в приложении';
  end if;
  if cl.telegram_username = '' then
    raise exception 'Укажите Telegram клиента — приглашение уходит ему в чат';
  end if;

  delete from public.client_invites i
   where i.salon_id = sid and i.client_id = cl.id and i.accepted_at is null;
  insert into public.client_invites (code, salon_id, client_id) values (new_code, sid, cl.id);
  return new_code;
end
$$;

revoke all on function public.create_client_invite(bigint) from public, anon;
grant execute on function public.create_client_invite(bigint) to authenticated;

-- ─── Приглашение в боте: только service role ────────────────────
--  Зовут Edge Functions api/bot (вебхук: /start c_<код> и кнопки) и
--  api/invite (бот пишет клиенту, который уже в приложении). Салон —
--  тот, чей бот получил апдейт; telegram_id — from.id из апдейта Telegram
--  (вебхук проверен секретом салона). У anon и authenticated прав нет.

-- bot_client_invite(): что показать по коду. status: 'open' — можно
-- принять; 'accepted' — этот же Telegram уже принял; 'invalid' — код
-- неверный, чужого салона, отклонён, просрочен, заменён или принят
-- другим (тогда остальные поля пусты).
create or replace function public.bot_client_invite(p_salon smallint, p_code text, p_telegram_id bigint)
returns table (status text, master_name text, client_name text, bookings jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  inv public.client_invites;
  cl  public.clients;
begin
  select * into inv from public.client_invites i where i.salon_id = p_salon and i.code = p_code;
  if found then
    select * into cl from public.clients c where c.salon_id = p_salon and c.id = inv.client_id;
  end if;
  if inv.code is null or cl.id is null then
    status := 'invalid';
  elsif inv.accepted_at is not null and inv.telegram_id = p_telegram_id then
    status := 'accepted';
  elsif inv.accepted_at is not null or inv.declined_at is not null
        or inv.expires_at < now() or cl.user_id is not null then
    status := 'invalid';
  else
    status := 'open';
  end if;
  if status = 'invalid' then
    return next;
    return;
  end if;

  select s.master_name into master_name from public.settings s where s.salon_id = p_salon;
  client_name := cl.name;
  select coalesce(jsonb_agg(jsonb_build_object(
           'day', b.day, 'start_min', b.start_min, 'service_name', b.service_name)
           order by b.day, b.start_min), '[]'::jsonb)
    into bookings
    from public.bookings b
   where b.salon_id = p_salon and b.client_id = cl.id
     and b.status in ('new', 'ok')
     and b.day >= (now() at time zone 'Asia/Tbilisi')::date;
  return next;
end
$$;

-- bot_answer_client_invite(): «Принять» / «Отклонить». Ответ:
--   'linked'      — принял, аккаунт этого салона уже есть: карточка его;
--   'pending'     — принял, аккаунта ещё нет: карточка станет его при
--                   первом входе в приложение (profiles_claim_invites);
--   'already'     — этот же Telegram уже принял (повторное нажатие);
--   'declined'    — отклонил, код больше не работает;
--   'invalid'     — как у bot_client_invite, ничего не изменилось.
--  Аккаунт ищется только в салоне p_salon: аккаунт того же человека в
--  другом салоне (там он, например, мастер) сюда не относится — в этом
--  салоне ему заводится свой при первом входе ('pending').
create or replace function public.bot_answer_client_invite(
  p_salon smallint, p_code text, p_telegram_id bigint, p_accept boolean
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  inv  public.client_invites;
  cl   public.clients;
  prof public.profiles;
begin
  select * into inv from public.client_invites i
   where i.salon_id = p_salon and i.code = p_code
   for update;
  if found then
    select * into cl from public.clients c
     where c.salon_id = p_salon and c.id = inv.client_id
     for update;
  end if;
  if inv.code is null or cl.id is null then
    return 'invalid';
  end if;
  if inv.accepted_at is not null and inv.telegram_id = p_telegram_id then
    return case when p_accept then 'already' else 'invalid' end;
  end if;
  if inv.accepted_at is not null or inv.declined_at is not null
     or inv.expires_at < now() or cl.user_id is not null then
    return 'invalid';
  end if;

  if not p_accept then
    update public.client_invites i set declined_at = now(), telegram_id = p_telegram_id
     where i.code = inv.code;
    return 'declined';
  end if;

  select * into prof from public.profiles p
   where p.salon_id = p_salon and p.telegram_id = p_telegram_id;
  -- Аккаунт мастера этого салона клиентом не становится.
  if prof.id is not null and prof.role <> 'user' then
    return 'invalid';
  end if;

  update public.client_invites i set accepted_at = now(), telegram_id = p_telegram_id
   where i.code = inv.code;
  if prof.id is null then
    return 'pending';
  end if;
  perform public.attach_client_account(p_salon, cl.id, prof.id);
  return 'linked';
end
$$;

-- bot_invite_recipient(): кому бот может написать приглашение сам —
-- аккаунт салона с юзернеймом карточки (ровно один, клиент, сам
-- запускал бота — иначе Telegram не даст написать). Ни строки — писать
-- некому, мастер шлёт ссылку (api/invite отвечает sent: false).
create or replace function public.bot_invite_recipient(p_code text)
returns table (salon_id smallint, telegram_id bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select i.salon_id, min(p.telegram_id)
    from public.client_invites i
    join public.clients c on c.salon_id = i.salon_id and c.id = i.client_id
    join public.profiles p
      on p.salon_id = i.salon_id
     and p.role = 'user'
     and c.telegram_username <> ''
     and lower(p.telegram_username) = lower(c.telegram_username)
   where i.code = p_code
     and i.accepted_at is null and i.declined_at is null and i.expires_at >= now()
     and c.user_id is null
     and p.bot_unreachable_at is null
   group by i.salon_id
  having count(*) = 1
$$;

revoke all on function public.bot_client_invite(smallint, text, bigint) from public, anon, authenticated;
revoke all on function public.bot_answer_client_invite(smallint, text, bigint, boolean) from public, anon, authenticated;
revoke all on function public.bot_invite_recipient(text) from public, anon, authenticated;
grant execute on function public.bot_client_invite(smallint, text, bigint) to service_role;
grant execute on function public.bot_answer_client_invite(smallint, text, bigint, boolean) to service_role;
grant execute on function public.bot_invite_recipient(text) to service_role;

-- ─── profiles_claim_invites(): принял в боте — карточка при входе ─
--  Клиент нажал «Принять», но аккаунта у него ещё не было ('pending'):
--  аккаунт заводит api/auth при первом входе (после согласия на
--  обработку данных), и карточка из принятого приглашения становится
--  его. Аккаунт — один, карточка — тоже одна: первая принятая.
create or replace function public.profiles_claim_invites()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  card bigint;
begin
  if new.role <> 'user' then
    return new;
  end if;
  select i.client_id into card
    from public.client_invites i
    join public.clients c on c.salon_id = i.salon_id and c.id = i.client_id
   where i.salon_id = new.salon_id
     and i.telegram_id = new.telegram_id
     and i.accepted_at is not null and i.declined_at is null
     and c.user_id is null
   order by i.accepted_at
   limit 1;
  if card is not null then
    -- Сбой привязки не должен ломать вход (триггер — внутри api/auth):
    -- карточка останется «принял — ждём входа», мастер это увидит.
    begin
      perform public.attach_client_account(new.salon_id, card, new.id);
    exception when others then
      raise warning 'profiles_claim_invites: %', sqlerrm;
    end;
  end if;
  return new;
end
$$;

drop trigger if exists profiles_claim_invites on public.profiles;
create trigger profiles_claim_invites
  after insert or update of salon_id on public.profiles
  for each row execute function public.profiles_claim_invites();

-- ─── blocked_slots: читает салон (это часть доступности), пишет мастер ──

alter table public.blocked_slots enable row level security;

drop policy if exists blocked_slots_select_public on public.blocked_slots;
drop policy if exists blocked_slots_select_salon  on public.blocked_slots;
drop policy if exists blocked_slots_insert_auth   on public.blocked_slots;
drop policy if exists blocked_slots_delete_auth   on public.blocked_slots;

create policy blocked_slots_select_salon on public.blocked_slots
  for select to authenticated using (salon_id = (select public.current_salon_id()));

create policy blocked_slots_insert_auth on public.blocked_slots
  for insert to authenticated
  with check ((select public.is_master()) and salon_id = (select public.current_salon_id()));

create policy blocked_slots_delete_auth on public.blocked_slots
  for delete to authenticated
  using ((select public.is_master()) and salon_id = (select public.current_salon_id()));

-- ─── busy_slots: занятость без персональных данных ───────────────
--  Вьюха отдаёт только day/start_min/duration — ни имён, ни цены,
--  ни комментариев. Через неё клиент мини-аппа видит занятость: чужие
--  заявки и закрытые мастером окошки, — не получая доступа к самой
--  таблице bookings. security_invoker = off здесь обязателен: вьюха
--  исполняется от владельца и потому обходит RLS bookings, который
--  анониму select не даёт (и не должен давать).
--
--  ⚠️ У строк из blocked_slots duration = 0 — «окошко» без длительности.
--  Клиент (serverBusyFor в src/schedule.js) подставляет вместо нуля шаг
--  сетки: интервал нулевой длины не перекрыл бы ничего, и закрытый слот
--  остался бы кликабельным.
--  Прошлое отрезано в самой вьюхе: клиенту оно не нужно, а без фильтра
--  анонимный ключ читал бы всю историю занятости салона.
--  Отменённые записи окно не занимают.
--  Только салон вызывающего: RLS bookings вьюха обходит, поэтому фильтр
--  по current_salon_id() — здесь, в ней самой. Аноним видит пустоту.
create or replace view public.busy_slots
  with (security_invoker = off) as
  select day, start_min, duration from public.bookings
    where salon_id = public.current_salon_id()
      and day >= (now() at time zone 'Asia/Tbilisi')::date
      and status <> 'cancelled'
  union all
  select day, start_min, 0 as duration from public.blocked_slots
    where salon_id = public.current_salon_id()
      and day >= (now() at time zone 'Asia/Tbilisi')::date;

grant select on public.busy_slots to anon, authenticated;

-- ═══════════════════════════════════════════════════════════════
--  Сид — значения из прежнего src/data.js дословно, чтобы после
--  миграции приложение выглядело ровно так же, как до неё.
--  on conflict do nothing: файл можно выполнять повторно. Всё — салону 1
--  (salons выше); новые салоны заводит supabase/add-salon.sql.
-- ═══════════════════════════════════════════════════════════════

insert into public.settings (
  salon_id, master_name, master_username, master_phone,
  slot_step_minutes, booking_days_ahead, min_lead_minutes,
  working_hours_text, address, landmark, transport, map_url,
  working_hours, time_of_day
) values (
  1,
  'Владислава',
  'vseees',
  '+995 555 12 34 56',
  30, 14, 120,
  'Пн–Ср 10:00–19:00, Чт–Пт 10:00–20:00, Сб 11:00–17:00, Вс — выходной',
  'Тбилиси, ул. Пример, 12, кв. 5',
  'Второй этаж, домофон 5, код 1234. Ориентир — аптека на углу.',
  '10 минут пешком от станции метро Руставели',
  'https://maps.google.com/?q=41.7151,44.8271',
  '{"0": null,
    "1": {"from": "10:00", "to": "19:00"},
    "2": {"from": "10:00", "to": "19:00"},
    "3": {"from": "10:00", "to": "19:00"},
    "4": {"from": "10:00", "to": "20:00"},
    "5": {"from": "10:00", "to": "20:00"},
    "6": {"from": "11:00", "to": "17:00"}}'::jsonb,
  '[{"id": "morning",   "label": "Утро (10:00–13:00)"},
    {"id": "afternoon", "label": "День (13:00–17:00)"},
    {"id": "evening",   "label": "Вечер (17:00–20:00)"},
    {"id": "any",       "label": "Любое время"}]'::jsonb
)
on conflict (salon_id) do nothing;

insert into public.services (salon_id, id, emoji, name, price, duration, note, sort) values
  (1, 'manicure',     '💅', 'Маникюр комбинированный', 1500,  90, 'Снятие, форма, уход за кутикулой', 10),
  (1, 'manicure_gel', '✨', 'Маникюр + гель-лак',      2200, 120, 'Покрытие в один тон',              20),
  (1, 'pedicure',     '🦶', 'Педикюр',                 2500, 120, '',                                 30),
  (1, 'design',       '🎨', 'Дизайн (за 1 ноготь)',     150,  15, 'Добавляется к основной услуге',    40)
on conflict (salon_id, id) do nothing;

insert into public.days_off (salon_id, day) values
  (1, '2026-01-01'),
  (1, '2026-01-07')
on conflict (salon_id, day) do nothing;

insert into public.info_blocks (salon_id, emoji, title, body, sort)
select 1, * from (values
  ('⏰', 'Опоздания',     'Пожалуйста, предупредите, если опаздываете. При опоздании больше чем на 15 минут запись может быть отменена.', 10),
  ('❌', 'Отмена записи', 'Отменяйте запись не позднее чем за 3 часа — иначе время пропадает.', 20),
  ('💳', 'Оплата',        'Наличными или переводом на карту.', 30),
  ('🧒', 'Дети и гости',  'К сожалению, кабинет маленький — приходите, пожалуйста, одни.', 40),
  ('🩺', 'Здоровье',      'Если есть грибок, порезы или воспаления — напишите мне заранее.', 50)
) as seed(emoji, title, body, sort)
where not exists (select 1 from public.info_blocks where salon_id = 1);

-- ═══════════════════════════════════════════════════════════════
--  Консоль владельцев мини-аппа (owner.html → /api/owner)
--
--  Единственное место, которое читает ВСЕ салоны сразу. Владельцы —
--  те, кто держит этот деплой и подключает мастеров; их Telegram id —
--  в public.owners (ниже). Вход — свой бот (OWNER_BOT_TOKEN), сессии
--  Supabase у владельца нет.
--
--  Только service role (маршрут api/owner) и только счётчики: имя и
--  логин мастера из settings/profiles, число клиентов и записей. Ни
--  имён, ни контактов, ни комментариев клиентов здесь нет — не
--  добавляйте их: это новая цель обработки ПДн (152-ФЗ).
--
--  months — только месяцы, где записи были ([{month: 'ГГГГ-ММ', …}]),
--  по дню записи (не по дню заявки), последние p_months месяцев по
--  Тбилиси, включая текущий. Пустые месяцы дописывает _shared/owner.js.
--  visits — подтверждённые, которые уже начались; отмены — по
--  cancelled_by (пусто у старых строк — считаем мастером).
-- ═══════════════════════════════════════════════════════════════

-- ─── Владельцы консоли ──────────────────────────────────────────
--  Telegram id тех, кому api/owner отдаёт сводку. Глобальная таблица,
--  не салонная: владелец видит все салоны. Только service role — как
--  public.consents: RLS включён, политик нет, у anon/authenticated нет
--  прав вовсе. Ни мастер, ни клиент, ни add-master владельца не заводят:
--  только SQL Editor. Пустая таблица — консоль не пускает никого (403).
--
--  Добавить владельца (id — у @userinfobot в Telegram):
--    insert into public.owners (telegram_id, note) values (123456789, 'Имя');
--  Убрать: delete from public.owners where telegram_id = 123456789;
create table if not exists public.owners (
  telegram_id bigint primary key check (telegram_id > 0),
  note        text not null default '' check (length(note) <= 100),
  created_at  timestamptz not null default now()
);
alter table public.owners enable row level security;
revoke all on public.owners from anon, authenticated;

-- drop: состав колонок ответа сменился (disabled_at, master_*), а create
-- or replace тип ответа не меняет.
drop function if exists public.owner_overview(integer);
create or replace function public.owner_overview(p_months integer default 12)
returns table (
  salon_id        smallint,
  slug            text,
  created_at      timestamptz,
  master_name     text,
  master_username text,
  masters         jsonb,
  client_count    integer,
  last_booking_at timestamptz,
  months          jsonb,
  disabled_at     timestamptz,
  -- Владелец указал Telegram id мастера / этот id уже вошёл мастером.
  -- Сам id наружу не уходит.
  master_expected boolean,
  master_joined   boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with span as (
    select (m.cur - make_interval(months => greatest(1, least(coalesce(p_months, 12), 36)) - 1))::date as first,
           (m.cur + interval '1 month')::date as stop
      from (select date_trunc('month', now() at time zone 'Asia/Tbilisi')::date as cur) m
  ), agg as (
    select b.salon_id,
           to_char(b.day, 'YYYY-MM') as month,
           count(*)::int                                                      as total,
           count(*) filter (where b.status = 'new')::int                      as pending,
           count(*) filter (where b.status = 'ok')::int                       as confirmed,
           count(*) filter (where b.status = 'ok'
                              and public.booking_starts_at(b.day, b.start_min) <= now())::int as visits,
           count(*) filter (where b.status = 'cancelled' and b.cancelled_by = 'client')::int  as cancelled_client,
           count(*) filter (where b.status = 'cancelled' and b.cancelled_by <> 'client')::int as cancelled_master,
           count(*) filter (where b.source = 'client')::int                   as from_client,
           count(*) filter (where b.source = 'master')::int                   as from_master
      from public.bookings b, span
     where b.day >= span.first and b.day < span.stop
     group by b.salon_id, to_char(b.day, 'YYYY-MM')
  )
  select s.id,
         s.slug,
         s.created_at,
         coalesce(st.master_name, ''),
         coalesce(st.master_username, ''),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'username',      p.telegram_username,
                    'first_name',    p.first_name,
                    'last_name',     p.last_name,
                    'last_login_at', p.last_login_at)
                  order by p.created_at, p.id)
             from public.profiles p
            where p.salon_id = s.id and p.role = 'master'
         ), '[]'::jsonb),
         (select count(*)::int from public.clients c where c.salon_id = s.id),
         (select max(b.created_at) from public.bookings b where b.salon_id = s.id),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'month', a.month, 'total', a.total, 'pending', a.pending,
                    'confirmed', a.confirmed, 'visits', a.visits,
                    'cancelled_client', a.cancelled_client, 'cancelled_master', a.cancelled_master,
                    'from_client', a.from_client, 'from_master', a.from_master)
                  order by a.month)
             from agg a
            where a.salon_id = s.id
         ), '[]'::jsonb),
         s.disabled_at,
         s.master_telegram_id is not null,
         exists (select 1 from public.profiles p
                  where p.salon_id = s.id and p.role = 'master'
                    and p.telegram_id = s.master_telegram_id)
    from public.salons s
    left join public.settings st on st.salon_id = s.id
   order by s.id
$$;

revoke all on function public.owner_overview(integer) from public, anon, authenticated;
grant execute on function public.owner_overview(integer) to service_role;

-- ─── Журнал действий владельцев ─────────────────────────────────
--  Кто и когда подключил, отключил, включил, удалил салон. Пишут сами
--  owner_* в той же транзакции, что и действие. telegram_id null —
--  не консоль (npm run add-master, SQL Editor). salon_id без внешнего
--  ключа: строка переживает удаление салона. Только service role.
create table if not exists public.owner_actions (
  id          bigint generated always as identity primary key,
  telegram_id bigint,
  action      text not null,
  salon_id    smallint not null,
  slug        text not null,
  details     jsonb not null default '{}'::jsonb,
  at          timestamptz not null default now()
);
alter table public.owner_actions drop constraint if exists owner_actions_action_check;
alter table public.owner_actions add constraint owner_actions_action_check
  check (action in ('create', 'set_master', 'disable', 'enable', 'purge', 'set_bots', 'master_link'));
alter table public.owner_actions enable row level security;
revoke all on public.owner_actions from anon, authenticated;

-- ─── profiles_grant_master(): роль мастера при первом входе ───────
--  Владелец (или add-master) записал salons.master_telegram_id — этот
--  Telegram id, войдя в ЭТОТ салон, сразу получает 'master'. Салон
--  аккаунта ставит только api/auth после проверки подписи ботом салона,
--  так что роль не уйдёт ни в другой салон, ни к тому, кто id подделал.
--  before: profiles_claim_invites (after) видит уже 'master' и карточку
--  клиента мастеру не привязывает.
create or replace function public.profiles_grant_master()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  want bigint;
begin
  if new.role <> 'user' then
    return new;
  end if;
  -- for share по id, а не по совпадению telegram_id: незакоммиченный
  -- owner_set_master держит строку салона — ждём его и читаем уже новое
  -- значение. С условием на master_telegram_id в where строка со старым
  -- значением (null) не попала бы под блокировку вовсе, и вход прошёл бы
  -- мимо: owner_set_master свой update profiles сделал до этого insert,
  -- а триггер больше не сработал бы — роль потерялась бы.
  select s.master_telegram_id into want
    from public.salons s
   where s.id = new.salon_id
     for share;
  if want = new.telegram_id then
    new.role := 'master';
  end if;
  return new;
end
$$;

drop trigger if exists profiles_grant_master on public.profiles;
create trigger profiles_grant_master
  before insert or update of salon_id on public.profiles
  for each row execute function public.profiles_grant_master();

-- ─── owner_create_salon(): новый салон с настройками по умолчанию ──
--  Салон и строка settings (график пн–пт 10–19 — тот же, что
--  DEFAULT_WORKING_HOURS в scripts/master-config.mjs) одной транзакцией.
--  id — из salons_id_seq: id удалённого салона не повторяется.
--  Боты — отдельным шагом (owner_set_salon_bots). Занятый slug — 23505.
--  → id салона.
create or replace function public.owner_create_salon(
  p_slug               text,
  p_master_name        text,
  p_master_telegram_id bigint default null,
  p_by                 bigint default null
)
returns smallint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  sid  smallint;
  name text := btrim(coalesce(p_master_name, ''));
begin
  if coalesce(p_slug, '') !~ '^[a-z0-9][a-z0-9-]{1,31}$' then
    raise exception 'slug: a–z 0–9 -, 2–32 символа' using errcode = '22023';
  end if;
  if length(name) not between 1 and 40 then
    raise exception 'имя мастера: от 1 до 40 символов' using errcode = '22023';
  end if;
  if p_master_telegram_id is not null and p_master_telegram_id <= 0 then
    raise exception 'Telegram id: положительное число' using errcode = '22023';
  end if;

  -- id — из salons_id_seq (см. блок «Салоны»): никогда не повторяется,
  -- в том числе после удаления салона. id, вставленные мимо неё (тесты,
  -- SQL Editor), пропускаем — последовательность только идёт вперёд.
  loop
    sid := nextval('public.salons_id_seq');
    exit when not exists (select 1 from public.salons s where s.id = sid);
  end loop;
  insert into public.salons (id, slug, master_telegram_id)
  values (sid, p_slug, p_master_telegram_id);
  insert into public.settings (salon_id, master_name, working_hours, time_of_day)
  values (sid, name,
    '{"0": null,
      "1": {"from": "10:00", "to": "19:00"},
      "2": {"from": "10:00", "to": "19:00"},
      "3": {"from": "10:00", "to": "19:00"},
      "4": {"from": "10:00", "to": "19:00"},
      "5": {"from": "10:00", "to": "19:00"},
      "6": null}'::jsonb,
    '[{"id": "morning",   "label": "Утро (10:00–13:00)"},
      {"id": "afternoon", "label": "День (13:00–17:00)"},
      {"id": "evening",   "label": "Вечер (17:00–20:00)"},
      {"id": "any",       "label": "Любое время"}]'::jsonb);

  insert into public.owner_actions (telegram_id, action, salon_id, slug)
  values (p_by, 'create', sid, p_slug);
  return sid;
end
$$;

-- ─── owner_set_master(): чей Telegram id станет мастером салона ────
--  Если этот id уже вошёл в салон — роль сразу; иначе при первом входе
--  (profiles_grant_master). null — снять ожидание (выданную роль не
--  трогает). Нет салона — false.
create or replace function public.owner_set_master(
  p_id                 smallint,
  p_master_telegram_id bigint,
  p_by                 bigint default null
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.salons;
begin
  if p_master_telegram_id is not null and p_master_telegram_id <= 0 then
    raise exception 'Telegram id: положительное число' using errcode = '22023';
  end if;
  update public.salons set master_telegram_id = p_master_telegram_id
   where id = p_id
  returning * into s;
  if not found then
    return false;
  end if;
  if p_master_telegram_id is not null then
    update public.profiles set role = 'master'
     where salon_id = p_id and telegram_id = p_master_telegram_id and role <> 'master';
  end if;
  insert into public.owner_actions (telegram_id, action, salon_id, slug)
  values (p_by, 'set_master', s.id, s.slug);
  return true;
end
$$;

-- ─── owner_set_salon_disabled(): «Отключить» / «Включить» ─────────
--  Ничего не удаляет: см. salons.disabled_at. Нет салона — false.
--  Повтор (уже отключён) — true, отметка времени остаётся первой.
create or replace function public.owner_set_salon_disabled(
  p_id       smallint,
  p_disabled boolean,
  p_by       bigint default null
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s public.salons;
begin
  update public.salons
     set disabled_at = case when p_disabled then coalesce(disabled_at, now()) end
   where id = p_id
  returning * into s;
  if not found then
    return false;
  end if;
  insert into public.owner_actions (telegram_id, action, salon_id, slug)
  values (p_by, case when p_disabled then 'disable' else 'enable' end, s.id, s.slug);
  return true;
end
$$;

-- ─── owner_purge_salon(): «Удалить навсегда» ──────────────────────
--  Всё салона одной транзакцией: записи, клиенты, комментарии,
--  приглашения, расписание, услуги, настройки, аккаунты (auth.users —
--  profiles уходят каскадом) и сам салон. Остаются только согласия
--  (public.consents — по Telegram id, как и после delete_client) и
--  строка журнала. Отказы — коды, которые api/owner переводит в ответ:
--    P0002 — нет салона; 55000 — салон не отключён (сначала «Отключить»);
--    22000 — slug не совпал (подтверждение); 42501 — салон 1 (его
--    заново посеял бы schema.sql).
--  Токены ботов салона в Vault удаляются вместе с ним; вебхук у бота
--  снимает api/owner (до вызова). Запись в старом секрете SALON_BOTS
--  остаётся — её убирают там руками (консоль показывает такие записи).
create or replace function public.owner_purge_salon(
  p_id   smallint,
  p_slug text,
  p_by   bigint default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s     public.salons;
  nb    integer;
  nc    integer;
  na    integer;
  -- Не «users»: в delete from auth.users совпало бы с именем таблицы.
  uids  uuid[];
begin
  select * into s from public.salons where id = p_id for update;
  if not found then
    raise exception 'салона нет' using errcode = 'P0002';
  end if;
  if s.id = 1 then
    raise exception 'салон 1 не удаляется' using errcode = '42501';
  end if;
  if s.disabled_at is null then
    raise exception 'сначала отключите салон' using errcode = '55000';
  end if;
  if s.slug is distinct from p_slug then
    raise exception 'slug не совпал' using errcode = '22000';
  end if;

  select coalesce(array_agg(p.id), '{}') into uids from public.profiles p where p.salon_id = s.id;

  delete from public.bookings        where salon_id = s.id;
  get diagnostics nb = row_count;
  delete from public.client_comments where salon_id = s.id;
  delete from public.client_invites  where salon_id = s.id;
  delete from public.clients         where salon_id = s.id;
  get diagnostics nc = row_count;
  delete from public.blocked_slots   where salon_id = s.id;
  delete from public.days_off        where salon_id = s.id;
  delete from public.days_open       where salon_id = s.id;
  delete from public.info_blocks     where salon_id = s.id;
  delete from public.services        where salon_id = s.id;
  delete from public.settings        where salon_id = s.id;
  delete from auth.users u           where u.id = any (uids);
  get diagnostics na = row_count;
  -- Аккаунт без auth.users не бывает (каскад), но на всякий случай.
  delete from public.profiles        where salon_id = s.id;
  perform public.salon_bot_secrets_drop(s.id);
  delete from public.salons          where id = s.id;
  -- id, вставленный мимо последовательности, тоже больше не выдаём.
  perform setval('public.salons_id_seq',
                 greatest(s.id, (select last_value from public.salons_id_seq)));

  insert into public.owner_actions (telegram_id, action, salon_id, slug, details)
  values (p_by, 'purge', s.id, s.slug,
          jsonb_build_object('bookings', nb, 'clients', nc, 'accounts', na));
  return jsonb_build_object('bookings', nb, 'clients', nc, 'accounts', na);
end
$$;

-- ═══════════════════════════════════════════════════════════════
--  Боты салона в Supabase Vault — подключает консоль владельцев
--
--  Токены ботов клиента и кабинета и secret_token вебхука бота клиента
--  лежат в vault.secrets (зашифрованы ключом проекта; в дампе — шифртекст)
--  под именами salon_bot:<id салона>:client|cabinet|webhook. Здесь —
--  только ссылки на них и то, что о ботах можно показать: id бота (число
--  до «:» в токене), логин, итог настройки в Telegram. Пишет только
--  owner_set_salon_bots (api/owner после getMe), читают только
--  salon_bot_tokens* (Edge Functions). Всё — service role: RLS включён,
--  политик нет, у anon/authenticated прав нет. Токен расшифрует любой,
--  у кого есть service-role ключ, — как и раньше секрет функций SALON_BOTS
--  (тот же ключ читает и все данные клиентов); в логи, ответы консоли и
--  owner_actions токены не попадают.
--
--  Один бот — один салон: id бота уникален среди ВСЕХ ботов всех салонов
--  (клиент одного не может быть кабинетом другого) — проверка в
--  owner_set_salon_bots под advisory-блокировкой, плюс unique на колонках.
--  Салоны без строки здесь ещё читают секрет SALON_BOTS (_shared/server.ts).
-- ═══════════════════════════════════════════════════════════════

create extension if not exists supabase_vault;

create table if not exists public.salon_bot_secrets (
  salon_id         smallint primary key references public.salons (id) on delete cascade,
  client_bot_id    bigint not null unique check (client_bot_id > 0),
  client_username  text not null default '' check (length(client_username) <= 64),
  cabinet_bot_id   bigint unique check (cabinet_bot_id > 0),
  cabinet_username text not null default '' check (length(cabinet_username) <= 64),
  -- Итог настройки в Telegram (вебхук, кнопки меню, команды): null — не
  -- проводилась (перенос из SALON_BOTS), true — всё ок, false — setup_error.
  setup_ok         boolean,
  setup_error      text not null default '' check (length(setup_error) <= 300),
  setup_at         timestamptz,
  updated_at       timestamptz not null default now(),
  check (cabinet_bot_id is null or cabinet_bot_id <> client_bot_id)
);
alter table public.salon_bot_secrets enable row level security;
revoke all on public.salon_bot_secrets from anon, authenticated;

-- ─── Секреты Vault по имени (внутреннее, не RPC) ─────────────────
--  Поиск по имени, а не по сохранённому id: повторный запуск и
--  оборванная транзакция не оставят секрет-сироту с занятым именем.
create or replace function public.salon_bot_secret_put(p_name text, p_value text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  sid uuid;
begin
  -- Только свои имена: чужие секреты Vault (cron и т. п.) не трогаем.
  if coalesce(p_name, '') !~ '^salon_bot:[0-9]+:(client|cabinet|webhook)$' then
    raise exception 'не имя секрета бота салона' using errcode = '22023';
  end if;
  select s.id into sid from vault.secrets s where s.name = p_name;
  if sid is null then
    perform vault.create_secret(p_value, p_name);
  else
    perform vault.update_secret(sid, p_value, p_name);
  end if;
end
$$;

create or replace function public.salon_bot_secret_get(p_name text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  -- Только свои имена: другие секреты Vault (cron и т. п.) отсюда не читаются.
  select d.decrypted_secret from vault.decrypted_secrets d
   where d.name = p_name
     and p_name ~ '^salon_bot:[0-9]+:(client|cabinet|webhook)$'
$$;

-- Всё о ботах салона: строка и секреты. Зовёт owner_purge_salon.
create or replace function public.salon_bot_secrets_drop(p_id smallint)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets s where s.name like 'salon_bot:' || p_id || ':%';
  delete from public.salon_bot_secrets b where b.salon_id = p_id;
end
$$;

-- ─── owner_set_salon_bots(): подключить или заменить ботов ─────────
--  Зовёт api/owner ПОСЛЕ getMe по каждому токену (бот существует, логин
--  и id — от Telegram). p_cabinet пустой — кабинет открывается ботом
--  клиента (прежний бот кабинета убирается). p_webhook_secret — новый
--  secret_token; если бот клиента не сменился, остаётся прежний (вебхук
--  уже на нём — замена кабинета вебхук не трогает). Логин бота клиента
--  идёт и в settings.client_bot_username (ссылки-приглашения клиентам).
--  p_owner_bot_id — id бота консоли: его в салон взять нельзя.
--  Ответ — jsonb { status }:
--    'ok'        — сохранено; + client_changed (вебхук ставить заново),
--                  old_client_bot_id (прежний бот клиента, чтобы снять
--                  с него вебхук) — или null;
--    'not_found' — салона нет; 'bot_taken' — бот уже у другого салона;
--    'owner_bot' — это бот консоли владельцев.
--  Неверный формат — 22023. Журнал — owner_actions 'set_bots' с логинами
--  ботов, без токенов.
create or replace function public.owner_set_salon_bots(
  p_id               smallint,
  p_client           text,
  p_client_username  text,
  p_cabinet          text,
  p_cabinet_username text,
  p_webhook_secret   text,
  p_owner_bot_id     bigint,
  p_by               bigint default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s          public.salons;
  old        public.salon_bot_secrets;
  client_id  bigint;
  cabinet_id bigint;
  -- Как TOKEN в _shared/salon-bots.js (настоящие — 35 символов после «:»).
  token_re   constant text := '^[0-9]{1,19}:[A-Za-z0-9_-]{1,100}$';
  user_re    constant text := '^[A-Za-z0-9_]{0,64}$';
begin
  if coalesce(p_client, '') !~ token_re then
    raise exception 'токен бота клиента' using errcode = '22023';
  end if;
  if coalesce(p_cabinet, '') <> '' and p_cabinet !~ token_re then
    raise exception 'токен бота кабинета' using errcode = '22023';
  end if;
  -- Как SECRET в _shared/salon-bots.js: перенос из SALON_BOTS сохраняет
  -- прежний secret_token (вебхук уже на нём); новые — 43 символа.
  -- (Длина отдельно: в регулярках Postgres повтор не больше 255.)
  if coalesce(p_webhook_secret, '') !~ '^[A-Za-z0-9_-]+$' or length(p_webhook_secret) > 256 then
    raise exception 'secret_token вебхука' using errcode = '22023';
  end if;
  if coalesce(p_client_username, '') !~ user_re or coalesce(p_cabinet_username, '') !~ user_re then
    raise exception 'логин бота' using errcode = '22023';
  end if;

  client_id  := split_part(p_client, ':', 1)::bigint;
  cabinet_id := nullif(split_part(coalesce(p_cabinet, ''), ':', 1), '')::bigint;
  -- Тот же бот — значит, отдельного бота кабинета нет.
  if cabinet_id = client_id then
    cabinet_id := null;
  end if;
  if client_id = p_owner_bot_id or cabinet_id = p_owner_bot_id then
    return jsonb_build_object('status', 'owner_bot');
  end if;

  -- Один подключающий за раз: проверка «бот свободен» и запись — без гонки.
  perform pg_advisory_xact_lock(hashtext('salon_bot_secrets'));

  select * into s from public.salons where id = p_id for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if exists (
    select 1 from public.salon_bot_secrets b
     where b.salon_id <> p_id
       and (b.client_bot_id in (client_id, cabinet_id) or b.cabinet_bot_id in (client_id, cabinet_id))
  ) then
    return jsonb_build_object('status', 'bot_taken');
  end if;

  select * into old from public.salon_bot_secrets b where b.salon_id = p_id;

  perform public.salon_bot_secret_put('salon_bot:' || p_id || ':client', p_client);
  if cabinet_id is null then
    delete from vault.secrets v where v.name = 'salon_bot:' || p_id || ':cabinet';
  else
    perform public.salon_bot_secret_put('salon_bot:' || p_id || ':cabinet', p_cabinet);
  end if;
  if old.salon_id is null or old.client_bot_id <> client_id then
    perform public.salon_bot_secret_put('salon_bot:' || p_id || ':webhook', p_webhook_secret);
  end if;

  insert into public.salon_bot_secrets as b
    (salon_id, client_bot_id, client_username, cabinet_bot_id, cabinet_username,
     setup_ok, setup_error, setup_at, updated_at)
  values
    (p_id, client_id, coalesce(p_client_username, ''), cabinet_id,
     case when cabinet_id is null then '' else coalesce(p_cabinet_username, '') end,
     null, '', null, now())
  on conflict (salon_id) do update
    set client_bot_id    = excluded.client_bot_id,
        client_username  = excluded.client_username,
        cabinet_bot_id   = excluded.cabinet_bot_id,
        cabinet_username = excluded.cabinet_username,
        setup_ok         = null,
        setup_error      = '',
        setup_at         = null,
        updated_at       = now();

  if coalesce(p_client_username, '') <> '' then
    update public.settings st set client_bot_username = p_client_username where st.salon_id = p_id;
  end if;

  insert into public.owner_actions (telegram_id, action, salon_id, slug, details)
  values (p_by, 'set_bots', s.id, s.slug,
          jsonb_build_object('client', coalesce(p_client_username, ''),
                             'cabinet', case when cabinet_id is null then '' else coalesce(p_cabinet_username, '') end));

  return jsonb_build_object(
    'status', 'ok',
    'client_changed', old.salon_id is null or old.client_bot_id <> client_id,
    'old_client_bot_id', case when old.client_bot_id <> client_id then old.client_bot_id end);
end
$$;

-- ─── owner_bot_setup_result(): итог настройки ботов в Telegram ────
--  api/owner после setWebhook / setChatMenuButton / setMyCommands. Нет
--  строки (салон ещё на SALON_BOTS) — ничего, false.
create or replace function public.owner_bot_setup_result(p_id smallint, p_ok boolean, p_error text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.salon_bot_secrets b
     set setup_ok = p_ok,
         setup_error = case when p_ok then '' else left(coalesce(p_error, ''), 300) end,
         setup_at = now()
   where b.salon_id = p_id;
  return found;
end
$$;

-- ─── salon_bot_tokens(): токены ботов салона для Edge Functions ──
--  По slug или по id (ровно одно из двух). Ни строки — у салона нет
--  ботов в Vault (функции тогда смотрят в SALON_BOTS). cabinet — '' без
--  отдельного бота кабинета.
drop function if exists public.salon_bot_tokens(text, smallint);
create or replace function public.salon_bot_tokens(p_slug text default null, p_id smallint default null)
returns table (salon_id smallint, slug text, client text, cabinet text, webhook_secret text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.slug,
         public.salon_bot_secret_get('salon_bot:' || s.id || ':client'),
         case when b.cabinet_bot_id is null then ''
              else coalesce(public.salon_bot_secret_get('salon_bot:' || s.id || ':cabinet'), '') end,
         coalesce(public.salon_bot_secret_get('salon_bot:' || s.id || ':webhook'), '')
    from public.salons s
    join public.salon_bot_secrets b on b.salon_id = s.id
   where (p_slug is not null and s.slug = p_slug)
      or (p_slug is null and s.id = p_id)
$$;

-- ═══════════════════════════════════════════════════════════════
--  Ссылка для мастера: t.me/<бот клиента>?start=m_<код>
--
--  Владелец не знает числового Telegram id мастера — и не должен. Консоль
--  выдаёт одноразовую ссылку (7 дней); мастер открывает её, бот клиента
--  получает "/start m_<код>" (api/bot) и bot_claim_master записывает её
--  from.id в salons.master_telegram_id — дальше как owner_set_master:
--  роль сразу или при первом входе (profiles_grant_master). Новая ссылка
--  отменяет прежнюю неиспользованную. Только service role.
-- ═══════════════════════════════════════════════════════════════
create table if not exists public.master_claims (
  code        text primary key check (code ~ '^[0-9a-f]{32}$'),
  salon_id    smallint not null references public.salons (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  claimed_at  timestamptz,
  telegram_id bigint
);
create index if not exists master_claims_salon_idx on public.master_claims (salon_id);
alter table public.master_claims enable row level security;
revoke all on public.master_claims from anon, authenticated;

-- owner_create_master_claim(): новый код (прежний неиспользованный — в
-- корзину). Нет салона — null.
create or replace function public.owner_create_master_claim(p_id smallint, p_by bigint default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  s        public.salons;
  new_code text := replace(gen_random_uuid()::text, '-', '');
begin
  select * into s from public.salons where id = p_id for update;
  if not found then
    return null;
  end if;
  delete from public.master_claims c where c.salon_id = p_id and c.claimed_at is null;
  insert into public.master_claims (code, salon_id) values (new_code, p_id);
  insert into public.owner_actions (telegram_id, action, salon_id, slug)
  values (p_by, 'master_link', s.id, s.slug);
  return new_code;
end
$$;

-- bot_claim_master(): мастер открыла ссылку. Ответ:
--   'claimed'     — Telegram id записан, роль — сразу или при первом входе;
--   'already'     — этот же Telegram уже открывал эту ссылку;
--   'invalid'     — кода нет, он чужого салона, просрочен, заменён или
--                   уже использован другим.
--  Салон — тот, чей бот получил апдейт (вебхук проверен его секретом).
--  Аккаунт того же человека в другом салоне (там он клиент) не мешает:
--  роль ставится только на его аккаунт в p_salon.
create or replace function public.bot_claim_master(p_salon smallint, p_code text, p_telegram_id bigint)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  c    public.master_claims;
begin
  if p_telegram_id is null or p_telegram_id <= 0 then
    return 'invalid';
  end if;
  select * into c from public.master_claims m
   where m.salon_id = p_salon and m.code = p_code
   for update;
  if not found then
    return 'invalid';
  end if;
  if c.claimed_at is not null then
    return case when c.telegram_id = p_telegram_id then 'already' else 'invalid' end;
  end if;
  if c.expires_at < now() then
    return 'invalid';
  end if;
  update public.master_claims m set claimed_at = now(), telegram_id = p_telegram_id
   where m.code = c.code;
  -- Как owner_set_master: id — в салон, уже вошедший — роль сразу.
  update public.salons s set master_telegram_id = p_telegram_id where s.id = p_salon;
  update public.profiles p set role = 'master'
   where p.salon_id = p_salon and p.telegram_id = p_telegram_id and p.role <> 'master';
  insert into public.owner_actions (telegram_id, action, salon_id, slug, details)
  select null, 'set_master', s.id, s.slug, '{"via": "link"}'::jsonb
    from public.salons s where s.id = p_salon;
  return 'claimed';
end
$$;

-- Внутренние помощники — и service role их напрямую не зовёт (по умолчанию
-- Supabase даёт ей execute на всё в public): только из функций выше.
revoke all on function public.salon_bot_secret_put(text, text)  from public, anon, authenticated, service_role;
revoke all on function public.salon_bot_secret_get(text)        from public, anon, authenticated, service_role;
revoke all on function public.salon_bot_secrets_drop(smallint)  from public, anon, authenticated, service_role;
revoke all on function public.owner_set_salon_bots(smallint, text, text, text, text, text, bigint, bigint)
  from public, anon, authenticated;
revoke all on function public.owner_bot_setup_result(smallint, boolean, text) from public, anon, authenticated;
revoke all on function public.salon_bot_tokens(text, smallint)            from public, anon, authenticated;
revoke all on function public.owner_create_master_claim(smallint, bigint) from public, anon, authenticated;
revoke all on function public.bot_claim_master(smallint, text, bigint)    from public, anon, authenticated;
-- Только то, что зовут Edge Functions; put/get/drop — изнутри функций выше.
grant execute on function public.owner_set_salon_bots(smallint, text, text, text, text, text, bigint, bigint)
  to service_role;
grant execute on function public.owner_bot_setup_result(smallint, boolean, text) to service_role;
grant execute on function public.salon_bot_tokens(text, smallint)            to service_role;
grant execute on function public.owner_create_master_claim(smallint, bigint) to service_role;
grant execute on function public.bot_claim_master(smallint, text, bigint)    to service_role;

revoke all on function public.owner_create_salon(text, text, bigint, bigint)   from public, anon, authenticated;
revoke all on function public.owner_set_master(smallint, bigint, bigint)        from public, anon, authenticated;
revoke all on function public.owner_set_salon_disabled(smallint, boolean, bigint) from public, anon, authenticated;
revoke all on function public.owner_purge_salon(smallint, text, bigint)         from public, anon, authenticated;
grant execute on function public.owner_create_salon(text, text, bigint, bigint)   to service_role;
grant execute on function public.owner_set_master(smallint, bigint, bigint)        to service_role;
grant execute on function public.owner_set_salon_disabled(smallint, boolean, bigint) to service_role;
grant execute on function public.owner_purge_salon(smallint, text, bigint)         to service_role;

-- ─── app_config: адрес мини-аппа для ботов ──────────────────────
--  Одна строка на деплой. client_app_url — каталог, где лежат index.html
--  и admin.html (https://…/), без ?salon: салон добавляет сервер. Пишет
--  api/owner, когда консоль владельцев (открытая по https) жмёт «Боты
--  мастера» или «Повторить», — консоль знает свой адрес, сервер нет.
--  Читают api/bot, send-reminders и api/owner: кнопки «Открыть запись» /
--  «Мои записи» и кнопки меню ботов. Секрет CLIENT_APP_URL, если задан,
--  важнее. Только service role, как owners.
create table if not exists public.app_config (
  id             boolean primary key default true check (id),
  client_app_url text not null default ''
                 check (client_app_url = '' or (client_app_url ~ '^https://[^\s?#]+/$' and length(client_app_url) <= 300)),
  updated_at     timestamptz not null default now()
);
alter table public.app_config enable row level security;
revoke all on public.app_config from anon, authenticated;

-- ─── Триггерные функции — не RPC ────────────────────────────────
--  Supabase по умолчанию даёт anon/authenticated execute на всё в public,
--  и триггерные функции видны как /rest/v1/rpc/…. Вызвать их так нельзя
--  (Postgres отвечает ошибкой), а триггер право execute при срабатывании
--  не проверяет — убираем, чтобы в API не торчали security definer.
revoke all on function public.guard_client_booking()   from public, anon, authenticated;
revoke all on function public.link_booking_client()    from public, anon, authenticated;
revoke all on function public.reset_booking_reminder() from public, anon, authenticated;
revoke all on function public.set_booking_created_by() from public, anon, authenticated;
revoke all on function public.touch_updated_at()       from public, anon, authenticated;
revoke all on function public.profiles_grant_master()  from public, anon, authenticated;

-- ─── Кэш схемы PostgREST ────────────────────────────────────────
--  Новая функция (cancel_own_booking) и новая колонка не видны через REST,
--  пока PostgREST не перечитает схему. Supabase обычно делает это сам,
--  но при повторном прогоне файла на живой базе дешевле сказать явно —
--  иначе первый вызов rpc() вернёт «function not found».
notify pgrst, 'reload schema';
