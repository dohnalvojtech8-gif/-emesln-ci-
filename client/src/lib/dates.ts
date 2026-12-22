/** Dny bez času jako text „2026-12-24“, stejně jako v databázi. Vždy podle českého času. */
const iso = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' });
export const todayISO = () => iso.format(new Date());

const utc = (day: string) => new Date(`${day}T12:00:00Z`);
const back = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(day: string, n: number): string {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return back(d);
}
export const diffDays = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 864e5);

/** První den měsíce posunutý o n měsíců. */
export function monthStart(day: string, n = 0): string {
  const d = utc(`${day.slice(0, 7)}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return back(d);
}

/** Pondělí až neděle týdne, do kterého den patří. */
export function weekDays(day: string): string[] {
  const monday = addDays(day, -((utc(day).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('cs-CZ', { ...o, timeZone: 'UTC' });
const short = fmt({ weekday: 'short', day: 'numeric', month: 'numeric' });
const withYear = fmt({ day: 'numeric', month: 'numeric', year: 'numeric' });
const month = fmt({ month: 'long', year: 'numeric' });
const weekday = fmt({ weekday: 'short' });

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const formatMonthOf = (day: string) => upper(month.format(utc(day)));
/** Zkratky, které od sebe odliší i červen a červenec. */
const MONTHS = ['Led', 'Úno', 'Bře', 'Dub', 'Kvě', 'Čvn', 'Čvc', 'Srp', 'Zář', 'Říj', 'Lis', 'Pro'];
export const shortMonth = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1]!;
export const formatWeekday = (day: string) => upper(weekday.format(utc(day)));
export const formatDate = (day: string) => withYear.format(utc(day));

/** „Dnes“, „Zítra“, „Čt 24. 12.“, v jiném roce i s rokem. */
export function formatDay(day: string, today = todayISO()): string {
  const diff = diffDays(today, day);
  if (diff === 0) return 'Dnes';
  if (diff === 1) return 'Zítra';
  if (diff === -1) return 'Včera';
  return day.slice(0, 4) === today.slice(0, 4) || Math.abs(diff) < 60 ? upper(short.format(utc(day))) : formatDate(day);
}

const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
export const countLabel = plural;

/** „Splatnost zítra“, „3 dny po splatnosti“. */
export function dueLabel(day: string, today = todayISO()): string {
  const diff = diffDays(today, day);
  if (diff < 0) return `${plural(-diff, 'den', 'dny', 'dní')} po splatnosti`;
  if (diff === 0) return 'Splatnost dnes';
  if (diff === 1) return 'Splatnost zítra';
  return `Splatnost ${short.format(utc(day))}`;
}
