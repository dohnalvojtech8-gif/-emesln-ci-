import { useState } from 'react';
import { formatMoney } from '../lib/money';
import { axisLabel, everyNth, niceTicks } from '../lib/scale';
import { ChartTable, Legend, Readout, useWidth, type ChartColor } from './Chart';

export interface ColumnSeries {
  label: string;
  color: ChartColor;
  /** Kreslí se na předchozí řadu, například naplánované nad zaplaceným. */
  stacked?: boolean;
}
export interface ColumnPoint {
  key: string;
  /** Krátký popisek pod sloupcem. */
  short: string;
  /** Celý název úseku. */
  title: string;
  values: number[];
  /** Záznamy, ze kterých sloupec vznikl. */
  to?: string;
}

const HEIGHT = 180;

/** Sloupce po dnech, týdnech nebo měsících. Klepnutí vybere sloupec a nabídne jeho záznamy. */
export function Columns({ label, series, points, total }: { label: string; series: ColumnSeries[]; points: ColumnPoint[]; total: { title: string; to?: string } }) {
  const [plot, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);

  // Skupina = sloupec vedle sloupce, v ní případně patra.
  const groups: number[][] = [];
  series.forEach((s, i) => (s.stacked && groups.length ? groups.at(-1)!.push(i) : groups.push([i])));
  const heights = points.map((p) => groups.map((g) => g.reduce((a, i) => a + Math.max(0, p.values[i]!), 0)));
  const ticks = niceTicks(0, Math.max(0, ...heights.flat()));
  const top = ticks.at(-1)!;
  const nth = everyNth(points.length, width, 44);
  const active = points.find((p) => p.key === (hovered ?? picked));
  const sums = series.map((_, i) => points.reduce((a, p) => a + p.values[i]!, 0));
  const shown = active?.values ?? sums;

  return (
    <div className="nd-chart">
      <Readout
        title={active?.title ?? total.title}
        to={active?.to ?? total.to}
        values={series.map((s, i) => ({ label: s.label.toLowerCase(), color: s.color, value: formatMoney(shown[i]!) })).filter((_, i) => !series[i]!.stacked || sums[i] !== 0)}
      />
      <div className="nd-plot" style={{ height: HEIGHT }} role="group" aria-label={label}>
        {ticks.map((t) => (
          <span key={t} className="nd-plot__tick" style={{ bottom: `${(t / top) * 100}%` }} aria-hidden>
            <span>{axisLabel(t, top)}</span>
          </span>
        ))}
        <div ref={plot} className="nd-columns" onPointerLeave={() => setHovered(null)}>
          {points.map((p, n) => (
            <button
              key={p.key}
              type="button"
              className="nd-column"
              aria-pressed={picked === p.key}
              data-active={active?.key === p.key || undefined}
              aria-label={`${p.title}: ${series.map((s, i) => `${s.label.toLowerCase()} ${formatMoney(p.values[i]!)}`).join(', ')}`}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(p.key)}
              onFocus={() => setHovered(p.key)}
              onBlur={() => setHovered(null)}
              onClick={() => {
                setHovered(null);
                setPicked(picked === p.key ? null : p.key);
              }}
            >
              {groups.map((g, gi) => (
                <span key={gi} className="nd-column__stack">
                  {[...g].reverse().map((i) => (p.values[i]! > 0 ? <span key={i} className={`nd-column__bar nd-key--${series[i]!.color}`} style={{ height: `max(2px, ${(p.values[i]! / top) * 100}%)` }} /> : null))}
                </span>
              ))}
              {n % nth === 0 && <span className="nd-column__label">{p.short}</span>}
            </button>
          ))}
        </div>
      </div>
      {series.length > 1 && <Legend items={series.filter((s, i) => !s.stacked || sums[i] !== 0)} />}
      <ChartTable head={['Období', ...series.map((s) => s.label)]} rows={points.map((p) => ({ key: p.key, cells: [p.title, ...p.values.map((v) => formatMoney(v))] }))} />
    </div>
  );
}
