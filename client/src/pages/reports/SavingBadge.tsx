import { PiggyBank } from 'lucide-react';
import { Link } from 'react-router-dom';
import { guruOn, useComparison, useGuruSettings } from '../../api/guru';
import { verdictOf } from '../../guru/compare';
import { todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { beforeOf, type PeriodKind, type Range } from '../../lib/period';

const MIN = 10000;

/** Malý oranžový ukazatel úspory proti srovnatelnému období. Ukáže se, jen když je z čeho počítat a úspora je skutečná. */
export function SavingBadge({ kind, range }: { kind: PeriodKind; range: Range }) {
  const today = todayISO();
  const long = kind !== 'den' && range.from <= today;
  const on = guruOn(useGuruSettings().data, 'compare') && long;
  const { partial, ...before } = beforeOf(kind, range, today);
  const data = useComparison(partial ? { from: range.from, to: today } : range, before, on).data;
  if (!on || !data) return null;
  const v = verdictOf(data);
  if (!v.reliable || v.saved < MIN) return null;
  return (
    <Link to={kind === 'mesic' ? `/guru/mesic?mesic=${range.from.slice(0, 7)}` : '/guru/mesic'} className="nd-saving nd-reports__wide">
      <PiggyBank size={16} aria-hidden />
      <span>
        <strong>Úspora {formatMoney(v.saved)}</strong> na běžných výdajích proti {partial ? 'minulému období touto dobou' : 'minulému období'}
      </span>
    </Link>
  );
}
