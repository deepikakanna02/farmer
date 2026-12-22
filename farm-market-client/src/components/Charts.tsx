import { useState } from 'react';
import { monthName } from '../lib/format';
import type { Series } from '../types';

// Checked with a colour-blindness validator, in this order. "Other" is grey on purpose.
const COLORS = ['#2b7a43', '#c9820f', '#3f6fc0', '#c24a2e'];
const OTHER = '#8b948c';
const colorOf = (series: Series[], i: number) => (series[i].label === 'Other' ? OTHER : COLORS[i % COLORS.length]);

/** Rounds up to 1, 2, 2.5 or 5 times a power of ten, so the axis has clean numbers. */
export function niceMax(max: number) {
  if (max <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 2.5, 4, 5, 10].find((n) => n * power >= max) || 10) * power;
}

type ColumnProps = { title: string; months: string[]; series: Series[]; names?: Record<string, string>; format: (n: number) => string; axis: (n: number) => string };

/** Stacked columns. The legend switches series on and off; a colour always stays with its series. */
export function MonthChart({ title, months, series, names = {}, format, axis }: ColumnProps) {
  const [off, setOff] = useState<string[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const nameOf = (label: string) => names[label] || label;
  const shown = series.map((s, i) => ({ ...s, color: colorOf(series, i), on: !off.includes(s.label) }));
  const totals = months.map((_, m) => shown.reduce((sum, s) => sum + (s.on ? s.values[m] : 0), 0));
  const top = niceMax(Math.max(...totals, 0));
  const toggle = (label: string) => setOff((list) => (list.includes(label) ? list.filter((l) => l !== label) : [...list, label]));

  return (
    <figure className="chart">
      <figcaption>
        <h2>{title}</h2>
        <div className="legend" role="group" aria-label="Show or hide">
          {shown.map((s) => (
            <button key={s.label} type="button" aria-pressed={s.on} onClick={() => toggle(s.label)}>
              <i style={{ background: s.on ? s.color : 'transparent', borderColor: s.color }} />{nameOf(s.label)}
            </button>
          ))}
        </div>
      </figcaption>
      <div className="plot" onPointerLeave={() => setActive(null)}>
        {[1, 0.75, 0.5, 0.25, 0].map((part) => (
          <div key={part} className="grid-line" style={{ bottom: `${part * 100}%` }}><span>{axis(top * part)}</span></div>
        ))}
        <div className="columns">
          {months.map((month, m) => (
            <button
              key={month} type="button" className={active !== null && active !== m ? 'column dim' : 'column'}
              aria-label={`${monthName(month)}: ${format(totals[m])}`}
              onPointerEnter={() => setActive(m)} onFocus={() => setActive(m)} onBlur={() => setActive(null)}
            >
              <span className="stack" style={{ animationDelay: `${m * 40}ms` }}>
                {shown.map((s) => <i key={s.label} style={{ height: `${s.on ? (s.values[m] / top) * 100 : 0}%`, background: s.color }} data-empty={!s.on || !s.values[m] || undefined} />)}
              </span>
              <span className="month">{monthName(month)}</span>
            </button>
          ))}
        </div>
        {active !== null && (
          <div className="tooltip" style={{ left: `${((active + 0.5) / months.length) * 100}%` }} data-side={active >= months.length / 2 ? 'left' : 'right'}>
            <small>{monthName(months[active])}</small>
            <b>{format(totals[active])}</b>
            {shown.filter((s) => s.on && s.values[active]).map((s) => (
              <span key={s.label}><i style={{ background: s.color }} />{format(s.values[active])} <em>{nameOf(s.label)}</em></span>
            ))}
          </div>
        )}
      </div>
      <details className="as-table">
        <summary>Show as a table</summary>
        <table>
          <thead><tr><th scope="col">Month</th>{series.map((s) => <th key={s.label} scope="col">{nameOf(s.label)}</th>)}</tr></thead>
          <tbody>{months.map((month, m) => <tr key={month}><th scope="row">{monthName(month)}</th>{series.map((s) => <td key={s.label}>{format(s.values[m])}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

/** Horizontal bars with the value at the end. Nothing is hidden, so it needs no tooltip to be read. */
export function BarList({ title, rows, format }: { title: string; rows: { label: string; value: number; note?: string }[]; format: (n: number) => string }) {
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <figure className="chart">
      <figcaption><h2>{title}</h2></figcaption>
      <ul className="bars">
        {rows.map((r) => (
          <li key={r.label} title={r.note}>
            <span>{r.label}</span><b>{format(r.value)}</b>
            <i><i style={{ transform: `scaleX(${r.value / top})` }} /></i>
          </li>
        ))}
      </ul>
    </figure>
  );
}
