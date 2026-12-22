import { Repeat } from 'lucide-react';
import { Link } from 'react-router-dom';
import { itemLink, type CalendarItem } from '../api/calendar';
import { timeLabel } from '../lib/calendar';
import { formatDay } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { KINDS, toneOf } from './kinds';

/** Řádek kalendáře. S `showDay` ukáže i den, jinak jen čas. */
export function ItemRow({ item, day, showDay }: { item: CalendarItem; day?: string; showDay?: boolean }) {
  const kind = KINDS[item.kind];
  const when = item.source === 'event' ? timeLabel(item, day) : null;
  const detail = [showDay ? formatDay(item.day) : null, item.start_time || !showDay ? when : null, kind.label, item.done ? 'hotovo' : null].filter(Boolean).join(' · ');
  return (
    <Link to={itemLink(item)} className="nd-row">
      <span className={`nd-row__icon nd-row__icon--${toneOf(item)}`} aria-hidden>
        <kind.icon size={17} />
      </span>
      <span className="nd-row__text">
        <strong>{item.title}</strong>
        <span>
          {detail}
          {item.repeats && <Repeat size={11} className="nd-inline-icon" aria-label="opakuje se" />}
        </span>
      </span>
      {item.amount !== null && <strong className={item.kind === 'payday' ? 'nd-success' : undefined}>{formatMoney(item.amount)}</strong>}
    </Link>
  );
}
