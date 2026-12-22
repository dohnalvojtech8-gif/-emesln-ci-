import type { Member } from '../api/types';

const dateTime = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' });
const dateLong = new Intl.DateTimeFormat('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const rtf = new Intl.RelativeTimeFormat('cs', { numeric: 'auto' });

export const formatDateTime = (iso: string | Date) => dateTime.format(new Date(iso));
export const formatDateLong = (d: Date) => {
  const s = dateLong.format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function formatRelative(iso: string, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'právě teď';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 7 * 86400) return rtf.format(Math.round(diff / 86400), 'day');
  return formatDateTime(iso);
}

export const displayName = (m: Pick<Member, 'firstName' | 'nickname'>) => m.nickname || m.firstName;
export const fullName = (m: Pick<Member, 'firstName' | 'lastName'>) => `${m.firstName} ${m.lastName}`.trim();
export const initials = (m: Pick<Member, 'firstName' | 'lastName'>) =>
  `${m.firstName.charAt(0)}${m.lastName.charAt(0)}`.toUpperCase();

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Dobrou noc';
  if (h < 10) return 'Dobré ráno';
  if (h < 18) return 'Dobrý den';
  return 'Dobrý večer';
}

const monthYear = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric' });
/** Aktuální měsíc pro hlavičku domovské stránky, např. „Prosinec 2026“. */
export function formatMonth(d: Date): string {
  const s = monthYear.format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
