import { THEMES } from './theme';
import { TYPE_LABELS, type TransactionType } from '../api/finance';
import { ROLE_LABELS, VISIBILITY_LABELS, type MemberRole, type Visibility } from '../api/types';
import { formatDate } from './dates';
import { formatMoney } from './money';

const FIELDS: Record<string, string> = {
  name: 'Název', title: 'Název', amount: 'Částka', note: 'Poznámka', counterparty: 'Protistrana', status: 'Stav', type: 'Druh', occurred_on: 'Datum', due_on: 'Splatnost',
  visibility: 'Viditelnost', cancel_reason: 'Důvod', start_on: 'Začátek', end_on: 'Konec', opening_balance: 'Počáteční zůstatek', monthly_plan: 'Měsíční plán', role: 'Role',
  nickname: 'Přezdívka', first_name: 'Jméno', place: 'Místo', starts_on: 'Začátek', ends_on: 'Konec', start_time: 'Čas od', end_time: 'Čas do', until: 'Opakovat do', target: 'Cílová částka', deadline: 'Termín', valid_until: 'Platí do', cancelled: 'Zrušeno', price: 'Pořizovací cena', cost: 'Cena', estimated_value: 'Odhadovaná hodnota', sold_price: 'Prodejní cena', bought_on: 'Pořízeno', planned_on: 'Termín', done_on: 'Hotovo', material: 'Materiál', last_name: 'Příjmení', bio: 'O mně', theme: 'Vzhled', archived: 'Skryté',
};
const MONEY = new Set(['amount', 'target', 'price', 'cost', 'estimated_value', 'sold_price', 'opening_balance', 'monthly_plan']);
const STATUS: Record<string, string> = { planned: 'Plánováno', done: 'Provedeno', cancelled: 'Stornováno', proposed: 'Čeká na schválení', active: 'Platí', paused: 'Pozastaveno', rejected: 'Odmítnuto', ended: 'Ukončeno', working: 'Opravuje se', owned: 'V evidenci', sold: 'Prodáno', discarded: 'Vyřazeno', open: 'Rozepsané' };

function valueText(field: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return 'nic';
  if (typeof v === 'boolean') return v ? 'ano' : 'ne';
  if (MONEY.has(field)) return formatMoney(Number(v));
  const s = String(v);
  if (field === 'status') return STATUS[s] ?? s;
  if (field === 'visibility') return VISIBILITY_LABELS[s as Visibility] ?? s;
  if (field === 'type') return TYPE_LABELS[s as TransactionType] ?? s;
  if (field === 'theme') return THEMES.find((t) => t.value === s)?.label ?? s;
  if (field === 'role') return ROLE_LABELS[s as MemberRole] ?? s;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return formatDate(s);
  if (/^\d{2}:\d{2}:00$/.test(s)) return s.slice(0, 5);
  return s;
}

/** Změněné hodnoty srozumitelně česky. Technická pole (odkazy a kódy) se vynechají. */
export function describeChanges(before: unknown, after: unknown): { label: string; from: string; to: string }[] {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  return Object.keys({ ...b, ...a })
    .filter((k) => FIELDS[k])
    .map((k) => ({ label: FIELDS[k]!, from: valueText(k, b[k]), to: valueText(k, a[k]) }));
}
