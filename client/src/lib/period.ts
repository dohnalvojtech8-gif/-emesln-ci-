import { addDays, diffDays, formatDate, formatDay, formatMonthOf, monthStart, todayISO, weekDays } from './dates';

/** Období přehledů. Oba krajní dny do něj patří. */
export type PeriodKind = 'den' | 'tyden' | 'mesic' | 'ctvrtleti' | 'rok' | 'vlastni';
export interface Range {
  from: string;
  to: string;
}
export type Step = 'day' | 'week' | 'month';

export const PERIODS: { value: PeriodKind; label: string }[] = [
  { value: 'den', label: 'Den' },
  { value: 'tyden', label: 'Týden' },
  { value: 'mesic', label: 'Měsíc' },
  { value: 'ctvrtleti', label: 'Čtvrtletí' },
  { value: 'rok', label: 'Rok' },
  { value: 'vlastni', label: 'Vlastní' },
];

const quarterStart = (day: string) => {
  const m = Number(day.slice(5, 7));
  return `${day.slice(0, 4)}-${String(m - ((m - 1) % 3)).padStart(2, '0')}-01`;
};

export function rangeOf(kind: Exclude<PeriodKind, 'vlastni'>, day: string): Range {
  if (kind === 'den') return { from: day, to: day };
  if (kind === 'tyden') {
    const week = weekDays(day);
    return { from: week[0]!, to: week[6]! };
  }
  if (kind === 'mesic') return { from: monthStart(day), to: addDays(monthStart(day, 1), -1) };
  if (kind === 'ctvrtleti') {
    const from = quarterStart(day);
    return { from, to: addDays(monthStart(from, 3), -1) };
  }
  return { from: `${day.slice(0, 4)}-01-01`, to: `${day.slice(0, 4)}-12-31` };
}

/** Posune období o jedno dopředu nebo zpět. Vlastní rozsah o svou délku. */
export function shiftRange(kind: PeriodKind, r: Range, n: number): Range {
  if (kind === 'vlastni') {
    const length = diffDays(r.from, r.to) + 1;
    return { from: addDays(r.from, n * length), to: addDays(r.to, n * length) };
  }
  if (kind === 'den') return rangeOf(kind, addDays(r.from, n));
  if (kind === 'tyden') return rangeOf(kind, addDays(r.from, 7 * n));
  return rangeOf(kind, monthStart(r.from, n * (kind === 'mesic' ? 1 : kind === 'ctvrtleti' ? 3 : 12)));
}

export function rangeLabel(kind: PeriodKind, r: Range): string {
  if (kind === 'den') return formatDay(r.from);
  if (kind === 'mesic') return formatMonthOf(r.from);
  if (kind === 'ctvrtleti') return `${Math.ceil(Number(r.from.slice(5, 7)) / 3)}. čtvrtletí ${r.from.slice(0, 4)}`;
  if (kind === 'rok') return r.from.slice(0, 4);
  const sameYear = r.from.slice(0, 4) === r.to.slice(0, 4);
  return `${sameYear ? formatDate(r.from).replace(/\s?\d{4}$/, '') : formatDate(r.from)} až ${formatDate(r.to)}`;
}

/**
 * S čím období porovnat. Rozběhnuté období se porovnává jen se stejně dlouhým začátkem toho minulého,
 * jinak by třetí den v měsíci vypadal jako obrovská úspora.
 */
export function beforeOf(kind: PeriodKind, r: Range, today = todayISO()): Range & { partial: boolean } {
  const prev = shiftRange(kind, r, -1);
  if (today >= r.to || today < r.from) return { ...prev, partial: false };
  const to = addDays(prev.from, diffDays(r.from, today));
  return { from: prev.from, to: to < prev.to ? to : prev.to, partial: true };
}

/** Jak jemně graf kreslit, aby měl rozumný počet sloupců. */
export function stepOf(r: Range): Step {
  const days = diffDays(r.from, r.to) + 1;
  return days <= 45 ? 'day' : days <= 190 ? 'week' : 'month';
}

/** Dny, které daný sloupec grafu zahrnuje, oříznuté na období. */
export function stepRange(day: string, step: Step, within: Range): Range {
  const end = step === 'day' ? day : step === 'week' ? addDays(day, 6) : addDays(monthStart(day, 1), -1);
  return { from: day < within.from ? within.from : day, to: end > within.to ? within.to : end };
}

export function stepLabel(day: string, step: Step, within: Range): string {
  if (step === 'day') return formatDay(day);
  if (step === 'month') return formatMonthOf(day);
  return rangeLabel('tyden', stepRange(day, step, within));
}
