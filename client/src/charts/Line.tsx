import { useState, type KeyboardEvent } from 'react';
import { formatMoney } from '../lib/money';
import { axisLabel, everyNth, niceTicks } from '../lib/scale';
import { ChartTable, Readout, useWidth } from './Chart';

export interface LinePoint {
  key: string;
  short: string;
  title: string;
  value: number;
  to: string;
}
const HEIGHT = 180;

/** Vývoj jedné hodnoty v čase. Prstem nebo myší se vybírá nejbližší bod, na klávesnici šipkami. */
export function LineChart({ label, unit, points }: { label: string; unit: string; points: LinePoint[] }) {
  const [plot, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);
  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const low = ticks[0]!;
  const top = ticks.at(-1)!;
  const x = (i: number) => (points.length === 1 ? width / 2 : 5 + (i / (points.length - 1)) * (width - 10));
  const y = (v: number) => HEIGHT - ((v - low) / (top - low)) * HEIGHT;
  const at = Math.min(picked ?? points.length - 1, points.length - 1);
  const active = points[at]!;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
  const nth = everyNth(points.length, width, 48);

  const pick = (clientX: number) => {
    const box = plot.current!.getBoundingClientRect();
    const i = Math.round(((clientX - box.left - 5) / Math.max(1, width - 10)) * (points.length - 1));
    setPicked(Math.max(0, Math.min(points.length - 1, i)));
  };
  const keys = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setPicked(Math.max(0, Math.min(points.length - 1, at + move)));
  };

  return (
    <div className="nd-chart">
      <Readout title={active.title} to={active.to} values={[{ label: unit, value: formatMoney(active.value) }]} />
      <div className="nd-plot" style={{ height: HEIGHT }}>
        {ticks.map((t) => (
          <span key={t} className="nd-plot__tick" style={{ bottom: `${((t - low) / (top - low)) * 100}%` }} aria-hidden>
            <span>{axisLabel(t, Math.max(top, -low))}</span>
          </span>
        ))}
        <div
          ref={plot}
          className="nd-line"
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={points.length - 1}
          aria-valuenow={at}
          aria-valuetext={`${active.title}: ${formatMoney(active.value)}`}
          onPointerDown={(e) => pick(e.clientX)}
          onPointerMove={(e) => pick(e.clientX)}
          onKeyDown={keys}
        >
          {width > 0 && (
            <svg width={width} height={HEIGHT} aria-hidden>
              <path className="nd-line__area" d={`${path}L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} />
              <path className="nd-line__path" d={path} />
              <line className="nd-line__cross" x1={x(at)} x2={x(at)} y1={0} y2={HEIGHT} />
              <circle className="nd-line__dot" cx={x(at)} cy={y(active.value)} r={5} />
            </svg>
          )}
          {points.map((p, i) => (i % nth === 0 ? <span key={p.key} className="nd-line__label" style={{ left: x(i) }}>{p.short}</span> : null))}
        </div>
      </div>
      <ChartTable head={['Den', label]} rows={points.map((p) => ({ key: p.key, cells: [p.title, formatMoney(p.value)] }))} />
    </div>
  );
}
