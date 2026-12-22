import type { RecordFilter } from '../api/reports';
import type { TransactionStatus } from '../api/finance';

/** Adresa seznamu záznamů, ze kterých číslo nebo sloupec grafu vznikl. */
export function recordsLink(f: RecordFilter, label?: string): string {
  const p = new URLSearchParams({ od: f.range.from, do: f.range.to });
  if (f.scope === 'household') p.set('kdo', 'domacnost');
  if (f.side) p.set('druh', f.side === 'income' ? 'prijmy' : 'vydaje');
  if (f.status) p.set('stav', f.status);
  if (f.category) p.set('kategorie', f.category);
  if (f.regular !== undefined) p.set('pravidelne', f.regular ? 'ano' : 'ne');
  if (f.recurring) p.set('platba', f.recurring);
  if (f.member) p.set('clen', f.member);
  if (f.refund) p.set('vratky', 'ano');
  if (label) p.set('nazev', label);
  return `/prehledy/zaznamy?${p}`;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[0-9a-f-]{36}$/i;
const STATES: TransactionStatus[] = ['planned', 'done'];

/** Přečte adresu zpátky. Neplatné hodnoty ignoruje, bez období vrátí null. */
export function readFilter(p: URLSearchParams): RecordFilter | null {
  const from = p.get('od') ?? '';
  const to = p.get('do') ?? '';
  if (!DAY.test(from) || !DAY.test(to) || to < from) return null;
  const side = p.get('druh');
  const id = (name: string) => (ID.test(p.get(name) ?? '') ? p.get(name)! : undefined);
  return {
    scope: p.get('kdo') === 'domacnost' ? 'household' : 'mine',
    range: { from, to },
    side: side === 'prijmy' ? 'income' : side === 'vydaje' ? 'expense' : undefined,
    status: STATES.find((s) => s === p.get('stav')),
    category: p.get('kategorie') === 'none' ? 'none' : id('kategorie'),
    regular: p.has('pravidelne') ? p.get('pravidelne') === 'ano' : undefined,
    recurring: id('platba'),
    member: id('clen'),
    refund: p.get('vratky') === 'ano' || undefined,
  };
}
