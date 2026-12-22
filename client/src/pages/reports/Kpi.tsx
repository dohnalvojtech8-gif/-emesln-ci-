import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatMoney } from '../../lib/money';

interface KpiProps {
  label: string;
  value: number;
  /** Hodnota srovnatelného dřívějšího období. */
  before?: number;
  than?: string;
  /** Kterým směrem je změna k lepšímu. */
  good?: 'up' | 'down';
  sign?: boolean;
  note?: string;
  /** Bez odkazu, když záznamy nejsou moje. */
  to?: string;
}

/** Jedno číslo se srovnáním. Klepnutím se otevřou záznamy, ze kterých vzniklo. */
export function Kpi({ label, value, before, than, good, sign, note, to }: KpiProps) {
  const diff = before === undefined ? 0 : value - before;
  const better = good && diff !== 0 && diff > 0 === (good === 'up');
  const Arrow = diff > 0 ? ArrowUpRight : ArrowDownRight;
  const body = (
    <>
      <span>{label}</span>
      <strong className={sign && value < 0 ? 'nd-danger' : undefined}>
        {sign && value > 0 && '+'}
        {formatMoney(value)}
      </strong>
      {before !== undefined && (before !== 0 || value !== 0) && (
        <span className="nd-kpi__delta">
          {diff === 0 ? (
            `Stejně jako ${than}`
          ) : (
            <>
              <Arrow size={14} className={better ? 'nd-success' : 'nd-warning'} aria-hidden />
              {before === 0 ? `${than} nic` : `o ${formatMoney(Math.abs(diff))} ${diff > 0 ? 'víc' : 'méně'} než ${than}`}
            </>
          )}
        </span>
      )}
      {note && <span className="nd-kpi__delta">{note}</span>}
    </>
  );
  return to ? (
    <Link to={to} className="nd-kpi">
      {body}
    </Link>
  ) : (
    <div className="nd-kpi">{body}</div>
  );
}
