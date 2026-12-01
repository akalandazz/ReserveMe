// Управление мастерами в консоли владельцев: «Новый мастер», «Подключение»
// (боты мастера по токенам, их настройка в Telegram, ссылка для мастера)
// и «Управление» (отключить / включить / удалить навсегда).
// Запросы — onAction(action, payload) из OwnerApp.jsx → /api/owner
// (api.js); ответ { ok, code, field }. Токены ботов уходят только в теле
// set_bots и после сохранения из полей стираются; сервер их не возвращает.

import { useEffect, useId, useState } from "react";
import { actionErrorText } from "./api.js";
import { dayLabel, num } from "./format.js";
import { appUrls, botFor } from "./salon.js";
import { hapticSuccess, openChat, shareLink } from "./tg.js";

// Как SLUG в supabase/functions/_shared/salon-bots.js (сервер проверит ещё раз).
const SLUG = /^[a-z0-9][a-z0-9-]{1,31}$/;
const NAME_MAX = 40;
const DIGITS = /^\d+$/;
// Салон 1 удалить нельзя — его заново посеял бы schema.sql (owner_purge_salon).
const MAIN_SALON = 1;

/* ─── Новый мастер ───────────────────────────────────────────── */

export function NewMaster({ onCreate, backButton }) {
  const id = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tgId, setTgId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const valid =
    name.trim().length >= 1 &&
    name.trim().length <= NAME_MAX &&
    SLUG.test(slug.trim()) &&
    (!tgId.trim() || DIGITS.test(tgId.trim()));

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    const res = await onCreate({
      slug: slug.trim(),
      masterName: name.trim(),
      masterTelegramId: tgId.trim() ? Number(tgId.trim()) : null,
    });
    // Удача — OwnerApp уже открыл карточку нового мастера.
    if (!res.ok) {
      setBusy(false);
      setError(actionErrorText(res.code, res.field));
    }
  };

  return (
    <main className="page page-detail">
      {backButton}
      <header className="title-bar">
        <div>
          <h1>Новый мастер</h1>
          <p className="sub">Салон с графиком по умолчанию. Дальше — токены ботов мастера и ссылка для неё.</p>
        </div>
      </header>

      <form onSubmit={submit} noValidate>
        <div className="group form">
          <div className="field-row">
            <label className="field-label" htmlFor={`${id}-name`}>
              Имя мастера
            </label>
            <input
              id={`${id}-name`}
              className="field"
              value={name}
              maxLength={NAME_MAX}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field-row">
            <label className="field-label" htmlFor={`${id}-slug`}>
              Адрес
            </label>
            <input
              id={`${id}-slug`}
              className="field"
              value={slug}
              maxLength={32}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby={`${id}-slug-hint`}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
            />
            <p className="field-hint" id={`${id}-slug-hint`}>
              Латиница, цифры и «-». Попадает в адрес мини-аппа: ?salon={slug.trim() || "…"}. Потом не меняется.
            </p>
          </div>
          <div className="field-row">
            <label className="field-label" htmlFor={`${id}-tg`}>
              Telegram id мастера
            </label>
            <input
              id={`${id}-tg`}
              className="field"
              value={tgId}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              aria-describedby={`${id}-tg-hint`}
              onChange={(e) => setTgId(e.target.value.replace(/\s/g, ""))}
            />
            <p className="field-hint" id={`${id}-tg-hint`}>
              Необязательно: проще выдать мастеру ссылку — после подключения ботов, в карточке мастера.
            </p>
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary" disabled={!valid || busy} aria-busy={busy}>
          {busy ? "Создаём…" : "Создать"}
        </button>
      </form>
    </main>
  );
}

/* ─── Подключение ────────────────────────────────────────────── */

export function Setup({ salon: s, onAction }) {
  const urls = appUrls(s.slug);
  const hasMaster = s.masters.length > 0;
  const b = s.bots;
  const [replacing, setReplacing] = useState(false);
  const showForm = !b.client || replacing;
  const at = (u) => (u ? `@${u}` : "");

  return (
    <>
      <h2 className="section-head">Подключение</h2>
      <ul className="group" aria-label="Подключение">
        <Check
          ok={b.client}
          title="Бот клиента"
          okText={b.source === "vault" ? at(b.clientUsername) || "подключён" : "в секрете SALON_BOTS — перенесите в консоль"}
          todoText="не подключён — клиенты и мастер не смогут войти"
        />
        {b.client && (
          <Check
            ok
            title="Бот кабинета"
            okText={b.cabinet ? at(b.cabinetUsername) || "отдельный бот" : "тот же, что бот клиента"}
          />
        )}
        {b.client && <SyncCheck salon={s} onAction={onAction} />}
        {b.client && !replacing && (
          <li className="row static">
            <button type="button" className="text-btn inline" onClick={() => setReplacing(true)}>
              Заменить токены ботов
            </button>
          </li>
        )}
        <MasterCheck salon={s} hasMaster={hasMaster} onAction={onAction} />
      </ul>

      {showForm && <BotsForm salon={s} onAction={onAction} onCancel={b.client ? () => setReplacing(false) : null} />}

      <h2 className="section-head">Адреса мини-аппов</h2>
      <dl className="group urls">
        <AppUrl title="Мини-апп клиента" url={urls.client} bot={botFor(b, "client")} what="мини-аппа клиента" />
        <AppUrl title="Кабинет" url={urls.cabinet} bot={botFor(b, "cabinet")} what="кабинета" />
      </dl>
      <p className="footnote">
        Кнопки меню ботов консоль настраивает на эти адреса сама. Клиенты и мастер открывают мини-апп через бота —
        просто по адресу в браузере он не откроется.
      </p>
    </>
  );
}

function AppUrl({ title, url, bot, what }) {
  return (
    <div className="url">
      <dt>{title}</dt>
      <dd>
        <CopyField text={url} label={`Скопировать адрес ${what}`} />
      </dd>
      {bot && (
        <dd className="url-actions">
          <button type="button" className="btn-small" aria-label={`Открыть бота @${bot}`} onClick={() => openChat(bot)}>
            Открыть бота
          </button>
        </dd>
      )}
    </div>
  );
}

/**
 * Текст и кнопка-иконка «скопировать» рядом. Скопировалось — иконка
 * становится галочкой, а по самому тексту проходит подсветка: видно, что
 * именно ушло в буфер. Буфер недоступен — ничего не меняется, текст и так
 * на экране (его можно выделить).
 */
function CopyField({ text, label, className = "" }) {
  const [copied, setCopied] = useState(false);
  // Каждое копирование — новый ключ текста: анимация подсветки начинается заново.
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied, flash]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setFlash((n) => n + 1);
      setCopied(true);
      hapticSuccess();
    } catch {
      setCopied(false);
    }
  };

  return (
    <span className="copy-line">
      <span key={flash} className={`code copy-text ${copied ? "is-copied" : ""} ${className}`.trim()}>
        {text}
      </span>
      <button
        type="button"
        className="btn-icon copy-btn"
        aria-label={label}
        data-copied={copied ? "true" : "false"}
        onClick={copy}
      >
        <CopyIcon />
        <CheckIcon />
      </button>
      <span className="sr-only" role="status">
        {copied ? "Скопировано" : ""}
      </span>
    </span>
  );
}

function CopyIcon() {
  return (
    <svg className="copy-icon" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M13 4.6V4.5A1.5 1.5 0 0 0 11.5 3h-6A2.5 2.5 0 0 0 3 5.5v6A1.5 1.5 0 0 0 4.5 13h.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg className="check-icon" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="m4.5 10.5 3.5 3.5 7.5-8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength="1"
      />
    </svg>
  );
}

function Check({ ok, wait, title, okText, todoText, children }) {
  const mark = wait ? "mark wait" : ok ? "mark ok" : "mark todo";
  return (
    <li className="row static check">
      <span className={mark} aria-hidden="true">
        {wait ? "…" : ok ? "✓" : "!"}
      </span>
      <span className="row-main">
        <span className="row-title">{title}</span>
        <span className="row-sub wrap">
          <span className="sr-only">{wait ? "не проверено: " : ok ? "готово: " : "не готово: "}</span>
          {ok ? okText : todoText}
        </span>
        {children}
      </span>
    </li>
  );
}

/** Токены ботов от мастера: бот клиента обязателен, бот кабинета — нет. */
function BotsForm({ salon: s, onAction, onCancel }) {
  const id = useId();
  const [client, setClient] = useState("");
  const [cabinet, setCabinet] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const TOKEN = /^\d{1,19}:[A-Za-z0-9_-]{1,100}$/;
  const valid = TOKEN.test(client.trim()) && (!cabinet.trim() || TOKEN.test(cabinet.trim()));

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    const res = await onAction("set_bots", { salonId: s.id, client: client.trim(), cabinet: cabinet.trim() });
    setBusy(false);
    if (res.ok) {
      // Токены в полях больше не нужны — не держим их на экране.
      setClient("");
      setCabinet("");
      onCancel?.();
    } else setError(actionErrorText(res.code, res.field));
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Боты мастера">
      <div className="group form">
        <div className="field-row">
          <label className="field-label" htmlFor={`${id}-client`}>
            Токен бота клиента
          </label>
          <input
            id={`${id}-client`}
            className="field"
            type="password"
            value={client}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={`${id}-client-hint`}
            onChange={(e) => setClient(e.target.value.replace(/\s/g, ""))}
          />
          <p className="field-hint" id={`${id}-client-hint`}>
            Бот, через который клиенты записываются. Мастер создаёт его в @BotFather и присылает токен.
          </p>
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor={`${id}-cabinet`}>
            Токен бота кабинета
          </label>
          <input
            id={`${id}-cabinet`}
            className="field"
            type="password"
            value={cabinet}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={`${id}-cabinet-hint`}
            onChange={(e) => setCabinet(e.target.value.replace(/\s/g, ""))}
          />
          <p className="field-hint" id={`${id}-cabinet-hint`}>
            Необязательно. Без него кабинет мастера открывается ботом клиента.
          </p>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="footnote">
        Консоль проверит токены в Telegram, сохранит их зашифрованными и сама настроит ботов: вебхук, кнопки меню и
        команды.
      </p>
      <div className="confirm-actions form-actions">
        <button type="submit" className="btn-primary" disabled={!valid || busy} aria-busy={busy}>
          {busy ? "Подключаем…" : "Подключить ботов"}
        </button>
        {onCancel && (
          <button type="button" className="btn-small" disabled={busy} onClick={onCancel}>
            Отмена
          </button>
        )}
      </div>
    </form>
  );
}

/** Итог настройки ботов в Telegram и «Повторить». */
function SyncCheck({ salon: s, onAction }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const b = s.bots;
  // Боты из SALON_BOTS: вебхук настраивали руками — проверить не можем.
  const unknown = b.setupOk === null;
  const text =
    b.setupOk === true
      ? "вебхук, кнопки меню и команды"
      : b.setupOk === false
        ? b.setupError || "не удалась"
        : b.source === "vault"
          ? "ещё не проводилась"
          : "настраивали вручную";

  const sync = async () => {
    setBusy(true);
    setError("");
    const res = await onAction("sync_bots", { salonId: s.id });
    setBusy(false);
    if (!res.ok) setError(actionErrorText(res.code, res.field));
  };

  return (
    <Check ok={b.setupOk === true} wait={unknown} title="Настройка в Telegram" okText={text} todoText={text}>
      {b.setupOk !== true && (
        <button type="button" className="text-btn inline" disabled={busy} aria-busy={busy} onClick={sync}>
          {busy ? "Настраиваем…" : b.setupOk === false ? "Повторить" : "Настроить"}
        </button>
      )}
      {error && (
        <p className="form-error inline-error" role="alert">
          {error}
        </p>
      )}
    </Check>
  );
}

function MasterCheck({ salon: s, hasMaster, onAction }) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [tgId, setTgId] = useState("");
  const [busy, setBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [error, setError] = useState("");
  const link = s.masterLink;

  const text = hasMaster
    ? "выдана"
    : s.masterExpected
      ? "мастер известна — роль выдастся при первом входе в кабинет"
      : link
        ? "ждём, когда мастер откроет ссылку"
        : "выдайте мастеру ссылку";

  const newLink = async () => {
    setLinkBusy(true);
    setError("");
    const res = await onAction("master_link", { salonId: s.id });
    setLinkBusy(false);
    if (!res.ok) setError(actionErrorText(res.code, res.field));
  };

  const save = async (e) => {
    e.preventDefault();
    if (!DIGITS.test(tgId) || busy) return;
    setBusy(true);
    setError("");
    const res = await onAction("set_master", { salonId: s.id, masterTelegramId: Number(tgId) });
    setBusy(false);
    if (res.ok) {
      setEditing(false);
      setTgId("");
    } else setError(actionErrorText(res.code, res.field));
  };

  return (
    <Check ok={hasMaster || s.masterExpected} title="Роль мастера" okText={text} todoText={text}>
      {!hasMaster && s.bots.client && link && (
        <div className="master-link">
          {/* key: у новой ссылки своя отметка «скопировано» — старая к ней не относится. */}
          <CopyField key={link.url} text={link.url} label="Скопировать ссылку для мастера" className="link-url" />
          <span className="row-sub wrap">
            Одноразовая{link.expiresAt ? `, действует до ${dayLabel(link.expiresAt)}` : ""}. Мастер открывает её в
            Telegram и жмёт «Запустить».
          </span>
          <span className="confirm-actions">
            <button type="button" className="btn-small" onClick={() => shareLink(link.url, "Ваш кабинет мастера")}>
              Переслать
            </button>
          </span>
        </div>
      )}
      {!hasMaster && s.bots.client && (
        <button type="button" className="text-btn inline" disabled={linkBusy} aria-busy={linkBusy} onClick={newLink}>
          {linkBusy ? "Создаём…" : link ? "Новая ссылка" : "Ссылка для мастера"}
        </button>
      )}
      {!hasMaster && !s.bots.client && <span className="row-sub wrap">Ссылка — после подключения бота клиента.</span>}
      {error && !editing && (
        <p className="form-error inline-error" role="alert">
          {error}
        </p>
      )}
      {editing ? (
        <form className="inline-form" onSubmit={save} noValidate>
          <label className="sr-only" htmlFor={`${id}-tg`}>
            Telegram id мастера
          </label>
          <input
            id={`${id}-tg`}
            className="field"
            value={tgId}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            placeholder="Telegram id"
            onChange={(e) => setTgId(e.target.value.replace(/\s/g, ""))}
          />
          <button type="submit" className="btn-small" disabled={!DIGITS.test(tgId) || busy}>
            Сохранить
          </button>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </form>
      ) : (
        !hasMaster && (
          <button type="button" className="text-btn inline" onClick={() => setEditing(true)}>
            {s.masterExpected ? "Указать другой Telegram id" : "Или указать Telegram id"}
          </button>
        )
      )}
    </Check>
  );
}

/* ─── Управление ─────────────────────────────────────────────── */

export function Manage({ salon: s, onAction }) {
  const id = useId();
  // null | "disable" | "purge"
  const [confirm, setConfirm] = useState(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (action, payload) => {
    setBusy(true);
    setError("");
    const res = await onAction(action, { salonId: s.id, ...payload });
    // purge — карточки больше нет, OwnerApp уже вернул к списку.
    if (action === "purge" && res.ok) return;
    setBusy(false);
    if (res.ok) {
      setConfirm(null);
      setTyped("");
    } else setError(actionErrorText(res.code, res.field));
  };

  const cancel = () => {
    setConfirm(null);
    setTyped("");
    setError("");
  };

  return (
    <>
      <h2 className="section-head">Управление</h2>
      <div className="group manage">
        {!s.disabledAt ? (
          confirm === "disable" ? (
            <div className="confirm" role="group" aria-label="Отключить мастера">
              <p>
                Мастер и её клиенты не смогут войти, бот ответит «запись недоступна», напоминания остановятся. Данные
                сохранятся — мастера можно включить обратно.
              </p>
              <div className="confirm-actions">
                <button type="button" className="btn-small danger" disabled={busy} onClick={() => run("disable")}>
                  {busy ? "Отключаем…" : "Отключить"}
                </button>
                <button type="button" className="btn-small" disabled={busy} onClick={cancel}>
                  Отмена
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="row action danger" onClick={() => setConfirm("disable")}>
              Отключить мастера
            </button>
          )
        ) : (
          <>
            <button type="button" className="row action" disabled={busy} onClick={() => run("enable")}>
              {busy && confirm === null ? "Включаем…" : "Включить мастера"}
            </button>
            {s.id === MAIN_SALON ? (
              <p className="row static manage-note">Основного мастера удалить нельзя — только отключить.</p>
            ) : confirm === "purge" ? (
              <form
                className="confirm"
                aria-label="Удалить навсегда"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  if (typed.trim() === s.slug && !busy) run("purge", { slug: s.slug });
                }}
              >
                <p>
                  Удалятся все данные мастера: {num(s.clientCount)} клиентов, все записи, аккаунты, услуги и настройки.
                  Это нельзя отменить.
                </p>
                <label className="field-label" htmlFor={`${id}-slug`}>
                  Введите адрес <span className="code">{s.slug}</span>, чтобы подтвердить
                </label>
                <input
                  id={`${id}-slug`}
                  className="field"
                  value={typed}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={(e) => setTyped(e.target.value)}
                />
                <div className="confirm-actions">
                  <button type="submit" className="btn-small danger" disabled={typed.trim() !== s.slug || busy}>
                    {busy ? "Удаляем…" : "Удалить навсегда"}
                  </button>
                  <button type="button" className="btn-small" disabled={busy} onClick={cancel}>
                    Отмена
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" className="row action danger" onClick={() => setConfirm("purge")}>
                Удалить навсегда…
              </button>
            )}
          </>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="footnote">
        {s.disabledAt
          ? "Отключён: вход, бот и напоминания не работают, данные целы. Удалить можно только отключённого мастера."
          : "Сначала отключение — его можно отменить. Удалить навсегда можно только отключённого мастера."}
      </p>
    </>
  );
}
