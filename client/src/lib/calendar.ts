import type { CalendarItem } from '../api/calendar';
import { addDays, diffDays, monthStart, weekDays } from './dates';

export type CalendarView = 'den' | 'tyden' | 'mesic' | 'rok';

/** Zdroje, které se do kalendáře promítají samy a jdou vypnout. */
export const LAYERS = [
  { id: 'payment', label: 'Platby a splatnosti' },
  { id: 'payday', label: 'Výplaty a příjmy' },
  { id: 'installment', label: 'Splátky a půjčky' },
  { id: 'goal', label: 'Termíny cílů' },
  { id: 'repair', label: 'Opravy' },
  { id: 'file', label: 'Konce záruk a smluv' },
] as const;

/** Vrstva, do které položka patří. Vlastní události se skrýt nedají. */
export const layerOf = (i: Pick<CalendarItem, 'source' | 'kind'>): string => (i.source === 'event' ? 'event' : i.source === 'goal' || i.source === 'file' || i.source === 'repair' ? i.source : i.kind);

/** Týdny, které je potřeba ukázat pro celý měsíc (pondělí až neděle). */
export function monthWeeks(day: string): string[][] {
  const first = monthStart(day);
  const last = addDays(monthStart(day, 1), -1);
  const weeks: string[][] = [];
  for (let d = first; weeks.length === 0 || weeks.at(-1)![6]! < last; d = addDays(d, 7)) weeks.push(weekDays(d));
  return weeks;
}

export function rangeOf(view: CalendarView, day: string): [string, string] {
  if (view === 'den') return [day, day];
  if (view === 'tyden') return [weekDays(day)[0]!, weekDays(day)[6]!];
  if (view === 'mesic') {
    const weeks = monthWeeks(day);
    return [weeks[0]![0]!, weeks.at(-1)![6]!];
  }
  return [`${day.slice(0, 4)}-01-01`, `${day.slice(0, 4)}-12-31`];
}

/** Posun o jedno období. Z 31. ledna o měsíc dál je konec února, ne březen. */
export function shift(view: CalendarView, day: string, n: number): string {
  if (view === 'den') return addDays(day, n);
  if (view === 'tyden') return addDays(day, 7 * n);
  const start = monthStart(day, view === 'mesic' ? n : 12 * n);
  const length = diffDays(start, monthStart(start, 1));
  return addDays(start, Math.min(Number(day.slice(8)), length) - 1);
}

/** Položky podle dnů. Vícedenní událost je v každém svém dni, celodenní jsou první, ostatní podle času. */
export function byDay(items: CalendarItem[], from: string, to: string): Map<string, CalendarItem[]> {
  const days = new Map<string, CalendarItem[]>();
  for (const item of items) {
    const last = item.end_day < to ? item.end_day : to;
    for (let d = item.day > from ? item.day : from; d <= last; d = addDays(d, 1)) {
      const list = days.get(d);
      if (list) list.push(item);
      else days.set(d, [item]);
    }
  }
  for (const list of days.values()) list.sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? '') || a.title.localeCompare(b.title, 'cs'));
  return days;
}

export const shortTime = (t: string) => t.slice(0, 5).replace(/^0/, '');
/** „8:30 – 9:15“, „Celý den“, u vícedenní události čas platný pro daný den. */
export function timeLabel(i: Pick<CalendarItem, 'day' | 'end_day' | 'start_time' | 'end_time'>, day = i.day): string {
  if (!i.start_time) return 'Celý den';
  if (i.day === i.end_day) return i.end_time ? `${shortTime(i.start_time)} – ${shortTime(i.end_time)}` : shortTime(i.start_time);
  if (day === i.day) return `od ${shortTime(i.start_time)}`;
  if (day === i.end_day && i.end_time) return `do ${shortTime(i.end_time)}`;
  return 'Celý den';
}
