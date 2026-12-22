import { ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type ChartColor = 'income' | 'expense' | 'planned' | 'main' | 'rest' | 'extra';

/** Šířka plochy grafu; popisky a body se počítají v bodech obrazovky, ne zvětšením obrázku. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

export function Legend({ items }: { items: { label: string; color: ChartColor }[] }) {
  return (
    <ul className="nd-legend">
      {items.map((i) => (
        <li key={i.label}>
          <span className={`nd-key nd-key--${i.color}`} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Řádek nad grafem: hodnoty vybraného sloupce nebo bodu a cesta ke konkrétním záznamům. */
export function Readout({ title, values, to }: { title: string; values: { label: string; value: string; color?: ChartColor }[]; to?: string }) {
  return (
    <div className="nd-readout">
      <span className="nd-readout__title">{title}</span>
      <span className="nd-readout__values">
        {values.map((v) => (
          <span key={v.label}>
            {v.color && <span className={`nd-key nd-key--${v.color}`} aria-hidden />}
            <strong>{v.value}</strong> {v.label}
          </span>
        ))}
      </span>
      {to && (
        <Link className="nd-link" to={to}>
          Záznamy <ChevronRight size={14} aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** Stejná data jako tabulka, pro čtečky obrazovky a pro přesná čísla. */
export function ChartTable({ head, rows }: { head: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return (
    <details className="nd-more">
      <summary>Jako tabulka</summary>
      <div className="nd-table-wrap" tabIndex={0} role="group" aria-label="Tabulka">
        <table className="nd-charttable">
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                {r.cells.map((c, i) => (i === 0 ? <th key={i} scope="row">{c}</th> : <td key={i}>{c}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
