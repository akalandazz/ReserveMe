// Консоль владельцев мини-аппа: список мастеров, карточка мастера и
// «Новый мастер». Данные и действия — /api/owner (api.js) по подписанному
// initData бота консоли; ответ действия — сразу новая сводка. Подключить,
// отключить, включить, удалить мастера, его боты и ссылка — manage.jsx.
// Навигация — экраны в состоянии, без роутера; нативная
// BackButton (или своя кнопка в браузере) возвращает к списку. Токены ботов
// мастера принимает только форма в manage.jsx; сюда они не возвращаются.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { actionErrorText, errorCopy, fetchOverview, ownerAction } from "./api.js";
import { Manage, NewMaster, Setup } from "./manage.jsx";
import { setupDone } from "./salon.js";
import { MonthChart, Sparkline } from "./charts.jsx";
import {
  dayLabel,
  deltaLabel,
  deltaTone,
  monthIn,
  monthShort,
  monthShortYear,
  monthTo,
  monthYear,
  num,
  sinceLabel,
  timeLabel,
} from "./format.js";
import { HAS_TG_BACK, haptic, initData, initTelegram, openChat, tg } from "./tg.js";
import { initTheme } from "./theme.js";

const SPARK_MONTHS = 6;
// Цвет аватара — по id салона, не по месту в списке: сортировка его не перекрашивает.
const HUES = 8;

export default function OwnerApp() {
  // status: loading | ready | error; data — последний удачный ответ.
  // Вне Telegram initData нет — сразу экран «Откройте из Telegram», без запроса.
  const [state, setState] = useState(() =>
    initData()
      ? { status: "loading", data: null, code: null, at: null, stale: false }
      : { status: "error", data: null, code: "no_telegram", at: null, stale: false }
  );
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const inflight = useRef(null);
  // Поколение данных: +1 после каждого удачного действия. Обновление,
  // начатое раньше, приносит сводку старше ответа действия — её не ставим
  // (иначе отключённый мастер на миг снова «включён», новый — пропадает).
  const generation = useRef(0);
  const listScroll = useRef(0);

  const load = useCallback(() => {
    // Общий запрос — только того же поколения: после действия «Обновить»
    // идёт заново, а не ждёт ответа, начатого до него.
    if (inflight.current?.gen === generation.current) return inflight.current.promise;
    const data = initData();
    if (!data) return Promise.resolve();
    const gen = generation.current;
    setBusy(true);
    const promise = fetchOverview(data)
      .then((res) => {
        if (gen !== generation.current) return;
        setState((prev) => {
          if (res.ok) return { status: "ready", data: res.data, code: null, at: new Date(), stale: false };
          // Не удалось обновить, но прошлый ответ есть — показываем его с пометкой.
          if (prev.data) return { ...prev, stale: true, code: res.code };
          return { status: "error", data: null, code: res.code, at: null, stale: false };
        });
      })
      .finally(() => {
        // Чужой (более новый) запрос не трогаем.
        if (inflight.current?.promise !== promise) return;
        inflight.current = null;
        setBusy(false);
      });
    inflight.current = { gen, promise };
    return promise;
  }, []);

  useEffect(() => {
    initTelegram();
    initTheme();
    // Первая загрузка — в микрозадаче: setBusy не зовётся синхронно из эффекта.
    queueMicrotask(load);
    // Консоль могла пролежать открытой — при возврате во вкладку перечитываем.
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  /**
   * Действие над салоном. Удача — ответ уже новая сводка: подставляем её и
   * переходим, куда ведёт действие (новый мастер — его карточка, удалённый —
   * список). → { ok, code, field } для формы.
   */
  const act = useCallback(async (action, payload) => {
    const data = initData();
    if (!data) return { ok: false, code: "no_telegram" };
    const res = await ownerAction(data, action, payload);
    if (!res.ok) return res;
    // До публикации: ответы обновлений, начатых раньше, теперь отбрасываются.
    generation.current += 1;
    setState({ status: "ready", data: res.data, code: null, at: new Date(), stale: false });
    if (action === "create") {
      setCreating(false);
      setOpenId(res.data.result?.salonId ?? null);
    } else if (action === "purge") {
      setOpenId(null);
    }
    return res;
  }, []);

  const back = useCallback(() => {
    setOpenId(null);
    setCreating(false);
  }, []);
  const inner = openId !== null || creating;

  // BackButton — три отдельных эффекта, как в src/App.jsx: подписка один раз,
  // видимость по экрану, hide() при размонтировании.
  useEffect(() => {
    const b = tg()?.BackButton;
    if (!HAS_TG_BACK || !b) return;
    b.onClick(back);
    return () => b.offClick(back);
  }, [back]);
  useEffect(() => {
    const b = tg()?.BackButton;
    if (!HAS_TG_BACK || !b) return;
    if (inner) b.show();
    else b.hide();
  }, [inner]);
  useEffect(() => () => tg()?.BackButton?.hide?.(), []);

  // Карточка открывается сверху, список возвращается туда, где был.
  useLayoutEffect(() => {
    window.scrollTo(0, inner ? 0 : listScroll.current);
  }, [inner, openId]);

  const open = (id) => {
    listScroll.current = window.scrollY;
    haptic();
    setOpenId(id);
  };
  const startCreate = () => {
    listScroll.current = window.scrollY;
    haptic();
    setCreating(true);
  };

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <ErrorScreen code={state.code} busy={busy} onRetry={load} />;

  const { data } = state;
  const salon = openId === null ? null : data.salons.find((s) => s.id === openId);
  const notice = state.stale ? <StaleNotice at={state.at} code={state.code} busy={busy} onRetry={load} /> : null;

  if (creating) return <NewMaster onCreate={(p) => act("create", p)} backButton={<BackLink onBack={back} />} />;
  if (salon) return <MasterDetail salon={salon} data={data} notice={notice} onBack={back} onAction={act} />;
  return (
    <MasterList
      data={data}
      at={state.at}
      busy={busy}
      notice={notice}
      onRefresh={load}
      onOpen={open}
      onCreate={startCreate}
      onAction={act}
    />
  );
}

/** Своя «‹ Мастера» — только вне Telegram (там нативная BackButton). */
function BackLink({ onBack }) {
  if (HAS_TG_BACK) return null;
  return (
    <button type="button" className="text-btn back-btn" onClick={onBack}>
      <ChevronIcon left />
      Мастера
    </button>
  );
}

/* ─── Список ─────────────────────────────────────────────────── */

function MasterList({ data, at, busy, notice, onRefresh, onOpen, onCreate, onAction }) {
  const cur = data.months[data.months.length - 1];
  const prev = data.months[data.months.length - 2];
  const t = data.totals;
  // Отключённые — в конце списка, остальные — по записям в этом месяце.
  const salons = [...data.salons].sort(
    (a, b) =>
      Number(Boolean(a.disabledAt)) - Number(Boolean(b.disabledAt)) ||
      b.thisMonth - a.thisMonth ||
      b.lastMonth - a.lastMonth ||
      a.name.localeCompare(b.name, "ru")
  );
  const orphans = data.orphanBots ?? [];

  return (
    <main className="page">
      <header className="title-bar">
        <div>
          <h1>Мастера</h1>
          <p className="sub">
            {cap(monthYear(cur))}
            {at && ` · обновлено в ${timeLabel(at)}`}
          </p>
        </div>
        <button type="button" className="text-btn" onClick={onRefresh} disabled={busy} aria-busy={busy}>
          <RefreshIcon spinning={busy} />
          Обновить
        </button>
      </header>
      {notice}

      <section className="stats" aria-label="Итоги месяца">
        <div className="stat">
          <p className="stat-label">Записей в {monthIn(cur)}</p>
          <p className="stat-value">{num(t.thisMonth)}</p>
          <Delta cur={t.thisMonth} last={t.lastMonth} d={t.delta} to={prev} />
        </div>
        <div className="stat">
          <p className="stat-label">Мастеров</p>
          <p className="stat-value">{num(t.salons)}</p>
          <p className="stat-meta">
            {num(t.active)} с записями в {monthIn(cur)}
            {t.disabled ? ` · ${num(t.disabled)} откл.` : ""}
          </p>
        </div>
      </section>

      <EnvImport slugs={data.envSalons ?? []} onAction={onAction} />

      {orphans.length > 0 && (
        <div className="notice notice-block" role="note">
          <p>
            В секрете SALON_BOTS остались боты без мастера: {orphans.map((s) => `«${s}»`).join(", ")}. Уберите их
            оттуда — иначе новый мастер с тем же адресом получит этих ботов.
          </p>
        </div>
      )}

      <h2 className="section-head">Все мастера · по записям в {monthIn(cur)}</h2>
      {salons.length === 0 ? (
        <div className="group empty">
          <p className="empty-title">Пока ни одного мастера</p>
          <p className="sub">Подключите первого — кнопкой ниже.</p>
        </div>
      ) : (
        <ul className="group">
          {salons.map((s) => (
            <li key={s.id} className={s.disabledAt ? "is-off" : undefined}>
              <button type="button" className="row" onClick={() => onOpen(s.id)}>
                <Avatar salon={s} />
                <span className="row-main">
                  <span className="row-title">{s.name}</span>
                  <span className="row-sub">{statusOf(s)}</span>
                </span>
                <Sparkline values={s.months.slice(-SPARK_MONTHS).map((m) => m.bookings)} />
                <span className="row-num">
                  <span className="row-count">{num(s.thisMonth)}</span>
                  <DeltaInline d={s.delta} />
                </span>
                <ChevronIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="group add-group">
        <button type="button" className="row action" onClick={onCreate}>
          <PlusIcon />
          Подключить мастера
        </button>
      </div>
      <p className="footnote">
        Записи считаются по дню визита, без отмен. Время — Тбилиси. Отключённые мастера в итоги не входят.
      </p>
    </main>
  );
}

/**
 * Боты части мастеров ещё в старом секрете SALON_BOTS: одна кнопка
 * переносит их в консоль (Vault) с теми же токенами — вход и вебхук
 * продолжают работать. После переноса секрет можно убрать.
 */
function EnvImport({ slugs, onAction }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!slugs.length) return null;
  const run = async () => {
    setBusy(true);
    setError("");
    const res = await onAction("import_env_bots", {});
    setBusy(false);
    if (!res.ok) setError(actionErrorText(res.code, res.field));
    else if (res.data.result?.failed?.length) {
      setError(`Не перенеслись: ${res.data.result.failed.map((f) => `«${f.slug}»`).join(", ")}.`);
    }
  };
  return (
    <div className="notice notice-block" role="note">
      <p>
        Боты {slugs.map((s) => `«${s}»`).join(", ")} ещё в секрете SALON_BOTS. Перенесите их в консоль — тогда
        ими можно управлять отсюда, а секрет — убрать.
      </p>
      <button type="button" className="text-btn" disabled={busy} aria-busy={busy} onClick={run}>
        {busy ? "Переносим…" : "Перенести"}
      </button>
      {error && (
        <p className="form-error inline-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Подпись под именем. Без имени мастера заголовок — slug, и второй раз его не пишем. */
function handleOf(s) {
  if (s.username) return `@${s.username}`;
  if (s.name !== s.slug) return s.slug;
  return s.masters.length ? "мастер без логина" : "нет мастера";
}

/** Подпись в списке: отключён / не подключён / логин. */
function statusOf(s) {
  if (s.disabledAt) return `отключён · ${handleOf(s)}`;
  if (!s.bots.client) return `боты не подключены · ${handleOf(s)}`;
  if (s.bots.setupOk === false) return `ошибка настройки ботов · ${handleOf(s)}`;
  if (!s.masters.length) return `мастер ещё не вошла · ${handleOf(s)}`;
  return handleOf(s);
}

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* ─── Карточка мастера ───────────────────────────────────────── */

function MasterDetail({ salon: s, data, notice, onBack, onAction }) {
  // Не всё подключено (или отключён) — «Подключение» сверху, иначе внизу.
  const done = setupDone(s);
  const cur = data.months[data.months.length - 1];
  const prev = data.months[data.months.length - 2];
  // Первый месяц, где была хоть одна запись (отменённые тоже), и суммы за окно.
  const first = s.months.find((m) => m.total > 0) ?? null;
  const sum = ["cancelledClient", "cancelledMaster", "fromClient", "fromMaster"].reduce(
    (acc, k) => ({ ...acc, [k]: s.months.reduce((n, m) => n + m[k], 0) }),
    {}
  );

  return (
    <main className="page page-detail">
      {!HAS_TG_BACK && (
        <button type="button" className="text-btn back-btn" onClick={onBack}>
          <ChevronIcon left />
          Мастера
        </button>
      )}
      <header className="profile">
        <Avatar salon={s} large />
        <div className="profile-text">
          <h1>{s.name}</h1>
          <p className="sub">
            {s.username ? (
              <button type="button" className="link" onClick={() => openChat(s.username)}>
                @{s.username}
              </button>
            ) : null}
            {s.username ? " · " : ""}
            <span className="code">{s.slug}</span>
            {s.createdAt ? ` · подключена ${sinceLabel(s.createdAt)}` : ""}
          </p>
          {s.disabledAt && <p className="badge-off">Отключён</p>}
        </div>
      </header>
      {notice}
      {!done && <Setup salon={s} onAction={onAction} />}

      <section className="stats stats-3" aria-label="Итоги">
        <div className="stat">
          <p className="stat-label">В {monthIn(cur)}</p>
          <p className="stat-value">{num(s.thisMonth)}</p>
          <Delta cur={s.thisMonth} last={s.lastMonth} d={s.delta} to={prev} short />
        </div>
        <div className="stat">
          <p className="stat-label">За 12 мес.</p>
          <p className="stat-value">{num(s.yearTotal)}</p>
          <p className="stat-meta">{first ? `с ${monthShortYear(first.month)}` : "записей не было"}</p>
        </div>
        <div className="stat">
          <p className="stat-label">Клиентов</p>
          <p className="stat-value">{num(s.clientCount)}</p>
        </div>
      </section>

      <h2 className="section-head">Записи за 12 месяцев</h2>
      <div className="group pad">
        <MonthChart months={s.months} />
      </div>

      <h2 className="section-head">По статусам</h2>
      <div className="group">
        <table className="months">
          <thead>
            <tr>
              <th scope="col">Месяц</th>
              <th scope="col">Записи</th>
              <th scope="col">Визиты</th>
              <th scope="col">Предстоят</th>
              <th scope="col">Заявки</th>
              <th scope="col">Отменено</th>
            </tr>
          </thead>
          <tbody>
            {tableRows(s.months).map((r) =>
              r.kind === "year" ? (
                <tr key={`y${r.year}`} className="year">
                  <th scope="rowgroup" colSpan={6}>
                    {r.year}
                  </th>
                </tr>
              ) : r.kind === "empty" ? (
                <tr key="empty" className="empty-row">
                  <td colSpan={6}>{r.text}</td>
                </tr>
              ) : (
                <tr key={r.m.month} className={r.m.month === cur ? "is-current" : undefined}>
                  <th scope="row">{monthShort(r.m.month)}</th>
                  {[r.m.bookings, r.m.visits, Math.max(0, r.m.confirmed - r.m.visits), r.m.pending, r.m.cancelled].map(
                    (v, i) => (
                      <td key={i} className={v === 0 ? "zero" : undefined}>
                        {num(v)}
                      </td>
                    )
                  )}
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>

      <h2 className="section-head">Кто отменял и откуда записи</h2>
      <dl className="group pairs">
        {[
          [sum.cancelledClient, "отменили клиенты"],
          [sum.cancelledMaster, "отменила мастер"],
          [sum.fromClient, "из приложения"],
          [sum.fromMaster, "записала мастер"],
        ].map(([v, label]) => (
          <div key={label} className="pair">
            <dt>{label}</dt>
            <dd>{num(v)}</dd>
          </div>
        ))}
      </dl>
      <p className="footnote">
        За 12 месяцев. Источник — по всем записям, включая {num(sum.cancelledClient + sum.cancelledMaster)}{" "}
        отменённых, поэтому сумма больше, чем «За 12 мес.».
      </p>

      <h2 className="section-head">Активность</h2>
      <ul className="group">
        {s.masters.length === 0 ? (
          <li className="row static">
            <span className="row-main">
              <span className="row-title">Роль мастера не выдана</span>
              <span className="row-sub">кабинет ещё не открывали или роль не назначена</span>
            </span>
          </li>
        ) : (
          s.masters.map((p, i) => (
            <li key={i} className="row static">
              <span className="row-main">
                <span className="row-title">{p.lastLoginAt ? dayLabel(p.lastLoginAt, data.now?.day) : "Ещё не входила"}</span>
                <span className="row-sub">
                  последний вход в кабинет
                  {s.masters.length > 1 ? ` · ${p.username ? `@${p.username}` : p.name || "без имени"}` : ""}
                </span>
              </span>
            </li>
          ))
        )}
        <li className="row static">
          <span className="row-main">
            <span className="row-title">{s.lastBookingAt ? dayLabel(s.lastBookingAt, data.now?.day) : "Записей ещё не было"}</span>
            <span className="row-sub">последняя запись создана</span>
          </span>
        </li>
      </ul>
      <p className="footnote">
        Записи — по дню визита, без отмен: визиты (подтверждены и уже прошли) + предстоят (подтверждены) + заявки
        (ждут мастера).
      </p>

      {done && <Setup salon={s} onAction={onAction} />}
      <Manage key={s.id} salon={s} onAction={onAction} />
    </main>
  );
}

/* ─── Мелкие части ───────────────────────────────────────────── */

function Avatar({ salon, large }) {
  const letter = (salon.name || salon.slug || "?").trim().charAt(0).toUpperCase();
  const hue = ((Math.max(1, salon.id) - 1) % HUES) + 1;
  return (
    <span className={large ? "avatar avatar-lg" : "avatar"} style={{ "--hue": `var(--cat-${hue})` }} aria-hidden="true">
      {letter}
    </span>
  );
}

/** «+22 (+23 %) к октябрю»: число и процент к прошлому месяцу; short — «к окт.». */
function Delta({ cur, last, d, to, short }) {
  const pct = deltaLabel(d);
  if (pct === null) return <p className="stat-meta">в {monthIn(to)} записей не было</p>;
  const diff = cur - last;
  const abs = diff === 0 ? "±0" : `${diff > 0 ? "+" : "−"}${num(Math.abs(diff))}`;
  return (
    <p className="stat-meta">
      <span className={`delta nw ${deltaTone(d)}`}>{d === 0 ? pct : `${abs} (${pct})`}</span>{" "}
      <span className="nw">к {short ? `${monthShort(to)}.` : monthTo(to)}</span>
    </p>
  );
}

/**
 * Строки таблицы «По статусам»: новые месяцы сверху, год — отдельной строкой,
 * а пустые месяцы до первой записи — одной строкой «до … записей не было».
 */
function tableRows(months) {
  const firstIdx = months.findIndex((m) => m.total > 0);
  if (firstIdx === -1) return [{ kind: "empty", text: "За 12 месяцев записей не было" }];
  const out = [];
  let year = null;
  for (let i = months.length - 1; i >= firstIdx; i--) {
    const y = months[i].month.slice(0, 4);
    if (y !== year) {
      out.push({ kind: "year", year: y });
      year = y;
    }
    out.push({ kind: "month", m: months[i] });
  }
  if (firstIdx > 0) {
    const f = months[firstIdx].month;
    out.push({ kind: "empty", text: `до ${monthShortYear(f)} записей не было` });
  }
  return out;
}

/** Под числом в строке: изменение к прошлому месяцу; без прошлого месяца — ничего. */
function DeltaInline({ d }) {
  const label = deltaLabel(d);
  if (label === null) return null;
  return <span className={`row-delta ${deltaTone(d)}`}>{label}</span>;
}

function StaleNotice({ at, code, busy, onRetry }) {
  const { text } = errorCopy(code);
  return (
    <div className="notice" role="status">
      <p>
        Не удалось обновить{at ? ` — данные на ${timeLabel(at)}` : ""}. {text}
      </p>
      <button type="button" className="text-btn" onClick={onRetry} disabled={busy}>
        Повторить
      </button>
    </div>
  );
}

function Loading() {
  return (
    <main className="page" aria-busy="true">
      <header className="title-bar">
        <div>
          <h1>Мастера</h1>
          <p className="sub">Загружаем…</p>
        </div>
      </header>
      <div className="stats" aria-hidden="true">
        <div className="stat skeleton" />
        <div className="stat skeleton" />
      </div>
      <div className="group skeleton-list" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="row static">
            <span className="avatar skeleton-dot" />
            <span className="row-main">
              <span className="bar w60" />
              <span className="bar w40" />
            </span>
          </div>
        ))}
      </div>
    </main>
  );
}

function ErrorScreen({ code, busy, onRetry }) {
  const copy = errorCopy(code);
  return (
    <main className="page page-center">
      <div className="group message">
        <h1 className="message-title">{copy.title}</h1>
        <p className="sub">{copy.text}</p>
        {copy.retry && (
          <button type="button" className="btn-primary" onClick={onRetry} disabled={busy}>
            {busy ? "Загружаем…" : "Повторить"}
          </button>
        )}
      </div>
    </main>
  );
}

function ChevronIcon({ left }) {
  return (
    <svg className={left ? "chev chev-left" : "chev"} width="8" height="13" viewBox="0 0 8 13" aria-hidden="true">
      <path d="M1.5 1.5 6.5 6.5l-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg className="icon plus" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 2.5v11M2.5 8h11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function RefreshIcon({ spinning }) {
  return (
    <svg className={spinning ? "icon spin" : "icon"} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2v3.5H10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
