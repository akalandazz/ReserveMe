// Графики консоли — HTML, без библиотеки: столбцы растут от одной базовой
// линии, верх скруглён на 4px, между сегментами — зазор 2px цвета фона.
//
// Sparkline — тренд в строке мастера (числа рядом, поэтому aria-hidden).
// MonthChart — 12 месяцев одного мастера: визиты / предстоят / заявки;
// касание столбца выбирает месяц, его раскладка — в легенде над графиком.
// Таблица месяцев под графиком — его текстовая версия.

import { useState } from "react";
import { BOOKINGS, monthShort, monthYear, num, plural } from "./format.js";

/** Значения → высоты столбцов, %. Ноль — пустой столбец (видна только база). */
export function Sparkline({ values }) {
  const max = Math.max(1, ...values);
  return (
    <span className="spark" aria-hidden="true">
      {values.map((v, i) => (
        <i
          key={i}
          className={i === values.length - 1 ? "cur" : undefined}
          data-zero={v === 0 ? "" : undefined}
          style={v ? { height: `${Math.max(14, (v / max) * 100)}%` } : undefined}
        />
      ))}
    </span>
  );
}

/** Ближайший «круглый» верх шкалы: 1, 2, 5 × 10ⁿ (и 4, 6, 8 для частых значений). */
function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

const SERIES = [
  { key: "visits", label: "Визиты", cls: "s-visits" },
  { key: "upcoming", label: "Предстоят", cls: "s-upcoming" },
  { key: "pending", label: "Заявки", cls: "s-pending" },
];

const partsOf = (m) => ({ visits: m.visits, upcoming: Math.max(0, m.confirmed - m.visits), pending: m.pending });

export function MonthChart({ months }) {
  const [sel, setSel] = useState(months.length - 1);
  const top = niceMax(Math.max(...months.map((m) => m.bookings)));
  const mid = top / 2;
  const m = months[Math.min(sel, months.length - 1)];
  const parts = partsOf(m);

  return (
    <div className="chart">
      <div className="chart-head">
        <p className="readout">
          <span className="readout-month">{monthYear(m.month)}</span>
          <span className="readout-value">
            {num(m.bookings)} {plural(m.bookings, BOOKINGS)}
          </span>
        </p>
        <ul className="legend">
          {SERIES.map((s) => (
            <li key={s.key}>
              <i className={`swatch ${s.cls}`} aria-hidden="true" />
              {s.label} <b>{num(parts[s.key])}</b>
            </li>
          ))}
          <li className="legend-cancel">
            Отменено <b>{num(m.cancelled)}</b>
          </li>
        </ul>
      </div>

      <div className="plot">
        <div className="grid" aria-hidden="true">
          <span style={{ bottom: "100%" }}>{num(top)}</span>
          {Number.isInteger(mid) && <span style={{ bottom: "50%" }}>{num(mid)}</span>}
          <span className="base" style={{ bottom: 0 }}>0</span>
        </div>
        <div className="cols" role="group" aria-label="Записи по месяцам">
          {months.map((x, i) => {
            const p = partsOf(x);
            return (
              <button
                key={x.month}
                type="button"
                className="col"
                aria-pressed={i === sel}
                aria-label={`${monthYear(x.month)}: ${x.bookings} ${plural(x.bookings, BOOKINGS)}, визитов ${p.visits}, предстоят ${p.upcoming}, заявок ${p.pending}, отменено ${x.cancelled}`}
                onClick={() => setSel(i)}
              >
                <span className="track">
                  {x.bookings > 0 && (
                    <span className="stack" style={{ height: `${(x.bookings / top) * 100}%` }}>
                      {SERIES.map((s) =>
                        p[s.key] > 0 ? <span key={s.key} className={`seg ${s.cls}`} style={{ flexGrow: p[s.key] }} /> : null
                      )}
                    </span>
                  )}
                </span>
                <span className="col-label">{monthShort(x.month)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
