import type { ReactNode } from 'react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components';
import { formatMoney } from '../lib/money';
import type { ChartColor } from './Chart';

export interface BarRow {
  key: string;
  icon?: ReactNode;
  label: string;
  detail?: string;
  value: number;
  /** Celek, vůči kterému se pruh plní. Bez něj se řádky poměřují s největším. */
  of?: number;
  to?: string;
}

/** Seřazené vodorovné pruhy. Každý řádek otevře záznamy, ze kterých vznikl. */
export function Bars({ rows, color = 'main', first = 6 }: { rows: BarRow[]; color?: ChartColor; first?: number }) {
  const [all, setAll] = useState(false);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <>
      <ul className="nd-bars">
        {(all ? rows : rows.slice(0, first)).map((r) => {
          const body = (
            <>
              <span className="nd-bars__head">
                {r.icon}
                <span className="nd-bars__label">{r.label}</span>
                <strong>{formatMoney(r.value)}</strong>
              </span>
              <span className="nd-bars__track" data-of={r.of !== undefined || undefined}>
                {r.value > 0 && <span className={`nd-key--${color}`} style={{ width: `max(2px, ${Math.min(100, (Math.max(0, r.value) / (r.of ?? max)) * 100)}%)` }} />}
              </span>
              {r.detail && <span className="nd-bars__detail">{r.detail}</span>}
            </>
          );
          return (
            <li key={r.key}>
              {r.to ? (
                <Link to={r.to} className="nd-bars__row">
                  {body}
                </Link>
              ) : (
                <div className="nd-bars__row">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > first && !all && <Button onClick={() => setAll(true)}>Ukázat všech {rows.length}</Button>}
    </>
  );
}

/** Jeden celek rozdělený na části. Názvy a částky jsou vždy vypsané v legendě. */
export function SplitBar({ label, parts }: { label: string; parts: { label: string; value: number; color: ChartColor; to: string }[] }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0);
  const share = (v: number) => Math.round((v / total) * 100);
  return (
    <div className="nd-parts">
      {total > 0 && (
        <div className="nd-parts__bar" role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${share(Math.max(0, p.value))} %`).join(', ')}`}>
          {parts.map((p) => (p.value > 0 ? <span key={p.label} className={`nd-key--${p.color}`} style={{ flexGrow: p.value }}>{share(p.value) >= 12 && `${share(p.value)} %`}</span> : null))}
        </div>
      )}
      <ul className="nd-parts__legend">
        {parts.map((p) => (
          <li key={p.label}>
            <Link to={p.to}>
              <span className={`nd-key nd-key--${p.color}`} aria-hidden />
              <span>{p.label}</span>
              <strong>{formatMoney(p.value)}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
