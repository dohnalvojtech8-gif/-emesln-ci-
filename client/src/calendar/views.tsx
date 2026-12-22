import type { CalendarItem } from '../api/calendar';
import { monthWeeks, shortTime } from '../lib/calendar';
import { addDays, countLabel, formatDay, formatMonthOf, formatWeekday, monthStart, weekDays } from '../lib/dates';
import { toneOf } from './kinds';

export type Days = Map<string, CalendarItem[]>;
const WEEKDAYS = weekDays('2026-01-05').map(formatWeekday);
const itemsLabel = (n: number) => (n ? countLabel(n, 'položka', 'položky', 'položek') : 'nic');

/** Měsíc: na počítači názvy položek přímo v poli dne, na telefonu tečky a seznam pod kalendářem. */
export function MonthView({ day, today, days, onPick }: { day: string; today: string; days: Days; onPick: (day: string) => void }) {
  const month = day.slice(0, 7);
  return (
    <div className="nd-cal" role="group" aria-label={formatMonthOf(day)}>
      <div className="nd-cal__names" aria-hidden>
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="nd-cal__grid">
        {monthWeeks(day)
          .flat()
          .map((d) => {
            const items = days.get(d) ?? [];
            const classes = ['nd-cal__day', d === today && 'nd-cal__day--today', d.slice(0, 7) !== month && 'nd-cal__day--out'].filter(Boolean).join(' ');
            return (
              <button key={d} type="button" className={classes} aria-pressed={d === day} aria-label={`${formatDay(d, today)}, ${itemsLabel(items.length)}`} onClick={() => onPick(d)}>
                <span className="nd-cal__number">{Number(d.slice(8))}</span>
                <span className="nd-cal__dots" aria-hidden>
                  {items.slice(0, 4).map((i) => (
                    <i key={`${i.source}${i.id}`} className={`nd-dot nd-dot--${toneOf(i)}`} />
                  ))}
                </span>
                <span className="nd-cal__chips" aria-hidden>
                  {items.slice(0, 3).map((i) => (
                    <span key={`${i.source}${i.id}`} className={`nd-cal__chip nd-cal__chip--${toneOf(i)}`}>
                      {i.start_time && i.day === d ? `${shortTime(i.start_time)} ` : ''}
                      {i.title}
                    </span>
                  ))}
                  {items.length > 3 && <span className="nd-cal__more">a další {items.length - 3}</span>}
                </span>
              </button>
            );
          })}
      </div>
    </div>
  );
}

/** Rok: dvanáct malých měsíců. Klepnutím na měsíc se otevře. */
export function YearView({ day, today, days, onPick }: { day: string; today: string; days: Days; onPick: (day: string) => void }) {
  const january = `${day.slice(0, 4)}-01-01`;
  return (
    <div className="nd-year">
      {Array.from({ length: 12 }, (_, i) => monthStart(january, i)).map((first) => {
        const month = first.slice(0, 7);
        const next = monthStart(first, 1);
        let count = 0;
        for (let d = first; d < next; d = addDays(d, 1)) count += days.get(d)?.length ?? 0;
        return (
          <button key={first} type="button" className={`nd-year__month${month === today.slice(0, 7) ? ' nd-year__month--now' : ''}`} onClick={() => onPick(month === today.slice(0, 7) ? today : first)} aria-label={`${formatMonthOf(first)}, ${itemsLabel(count)}`}>
            <strong>{formatMonthOf(first).split(' ')[0]}</strong>
            <span className="nd-year__grid" aria-hidden>
              {monthWeeks(first)
                .flat()
                .map((d) => (
                  <span key={d} className={[d.slice(0, 7) !== month && 'nd-year__out', d === today && 'nd-year__today', days.has(d) && 'nd-year__busy'].filter(Boolean).join(' ') || undefined}>
                    {Number(d.slice(8))}
                  </span>
                ))}
            </span>
            <span className="nd-muted nd-small">{itemsLabel(count)}</span>
          </button>
        );
      })}
    </div>
  );
}
