// Управление мастерами в консоли владельцев: «Новый мастер», «Подключение»
// (что ещё не сделано: боты в SALON_BOTS, роль мастера, адреса мини-аппов)
// и «Управление» (отключить / включить / удалить навсегда).
// Запросы — onAction(action, payload) из OwnerApp.jsx → /api/owner
// (api.js); ответ { ok, code, field }. Токенов ботов консоль не берёт:
// их кладут в секрет SALON_BOTS (npm run add-master или Dashboard).

import { useId, useState } from "react";
import { actionErrorText } from "./api.js";
import { num } from "./format.js";
import { appUrls } from "./salon.js";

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
          <p className="sub">Салон с графиком по умолчанию. Боты подключаются отдельно — консоль подскажет как.</p>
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
              Необязательно. Число от @userinfobot — с ним роль мастера выдастся сама при первом входе в кабинет.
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
  return (
    <>
      <h2 className="section-head">Подключение</h2>
      <ul className="group" aria-label="Подключение">
        <Check
          ok={s.bots.client}
          title="Бот клиента"
          okText="есть в SALON_BOTS"
          todoText="нет в SALON_BOTS — вход в салон не работает"
        />
        <Check
          ok={s.bots.webhook}
          title="Вебхук бота клиента"
          okText="webhook_secret задан"
          todoText="нет webhook_secret — бот не отвечает клиентам"
        />
        <Check ok title="Бот кабинета" okText={s.bots.cabinet ? "отдельный бот" : "тот же, что бот клиента"} />
        <MasterCheck salon={s} hasMaster={hasMaster} onAction={onAction} />
      </ul>
      {!(s.bots.client && s.bots.webhook) && (
        <p className="footnote">
          Токены ботов консоль не принимает: добавьте салон «{s.slug}» в секрет SALON_BOTS —{" "}
          <span className="code">npm run add-master</span> или Dashboard → Edge Functions → Secrets.
        </p>
      )}

      <h2 className="section-head">Адреса для @BotFather</h2>
      <dl className="group urls">
        <div className="url">
          <dt>Мини-апп клиента</dt>
          <dd className="code">{urls.client}</dd>
        </div>
        <div className="url">
          <dt>Кабинет</dt>
          <dd className="code">{urls.cabinet}</dd>
        </div>
      </dl>
    </>
  );
}

function Check({ ok, title, okText, todoText, children }) {
  return (
    <li className="row static check">
      <span className={ok ? "mark ok" : "mark todo"} aria-hidden="true">
        {ok ? "✓" : "!"}
      </span>
      <span className="row-main">
        <span className="row-title">{title}</span>
        <span className="row-sub wrap">
          <span className="sr-only">{ok ? "готово: " : "не готово: "}</span>
          {ok ? okText : todoText}
        </span>
        {children}
      </span>
    </li>
  );
}

function MasterCheck({ salon: s, hasMaster, onAction }) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [tgId, setTgId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const text = hasMaster
    ? "выдана"
    : s.masterExpected
      ? "выдастся при первом входе мастера в кабинет"
      : "Telegram id мастера не указан";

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
            {s.masterExpected ? "Указать другой id" : "Указать Telegram id"}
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
