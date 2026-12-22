import type { Json } from '../api/database.types';
import { ITEM_CATEGORIES, REPAIR_STATES } from '../api/evidence';
import { DOCUMENT_KINDS } from '../api/files';
import { TYPE_LABELS } from '../api/finance';
import { KINDS } from '../calendar/kinds';
import { repeatLabel } from '../finance/RepeatField';
import type { ExportColumn, ExportDocument, ExportTable } from './table';

/** Řádky přesně tak, jak je vydala databáze. */
type Row = Record<string, Json | undefined>;
export interface MyData {
  exported_at: string;
  profile: Row;
  household: Row | null;
  [table: string]: Json | undefined;
}

const text = (title: string, width = 22): ExportColumn => ({ title, kind: 'text', width });
const money = (title: string): ExportColumn => ({ title, kind: 'money', width: 16 });
const day = (title: string): ExportColumn => ({ title, kind: 'day', width: 13 });
const label = (map: object, key: unknown) => (map as Record<string, string>)[String(key)] ?? String(key ?? '');
const STATUS = { planned: 'Naplánováno', done: 'Provedeno', cancelled: 'Stornováno', open: 'Rozpracováno', active: 'Platí', proposed: 'Návrh', paused: 'Pozastaveno', rejected: 'Zamítnuto', ended: 'Ukončeno', owned: 'V domácnosti', sold: 'Prodáno', retired: 'Vyřazeno' };
const KIND_LABELS = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.label]));

/** Čitelný sešit z exportu: každá oblast má vlastní list. Prázdné listy se vynechají. */
export function myDataDocument(data: MyData): ExportDocument {
  const rows = (name: string) => (data[name] ?? []) as Row[];
  const nameOf = new Map(rows('members').map((m) => [m.user_id, `${m.first_name} ${m.last_name}`.trim()]));
  const person = (id: unknown) => (id ? (nameOf.get(id as string) ?? 'Bývalý člen') : '');
  const categories = new Map(rows('categories').map((c) => [c.id, String(c.name)]));
  const accounts = new Map(rows('accounts').map((a) => [a.id, String(a.name)]));
  const titles = new Map([...rows('transactions'), ...rows('goals'), ...rows('purchases')].map((x) => [x.id, String(x.title)]));
  const scope = (x: Row) => (x.household_id ? 'Společné' : 'Osobní');
  const s = (v: Json | undefined) => (v === null || v === undefined ? '' : String(v));
  const n = (v: Json | undefined) => (typeof v === 'number' ? v : null);

  const table = (name: string, source: string, columns: [ExportColumn, (x: Row) => string | number | null][]): ExportTable => ({
    name,
    columns: columns.map(([c]) => c),
    rows: rows(source).map((x) => columns.map(([, value]) => value(x))),
  });
  const tables = [
    table('Pohyby', 'transactions', [
      [day('Datum'), (x) => s(x.occurred_on)],
      [day('Splatnost'), (x) => s(x.due_on)],
      [text('Název', 32), (x) => s(x.title)],
      [text('Druh'), (x) => label(TYPE_LABELS, x.type)],
      [text('Kategorie'), (x) => categories.get(x.category_id!) ?? ''],
      [money('Částka'), (x) => n(x.amount)],
      [text('Měna', 8), (x) => s(x.currency)],
      [text('Stav', 14), (x) => label(STATUS, x.status)],
      [text('Rozsah', 12), scope],
      [text('Účet'), (x) => accounts.get(x.account_id!) ?? ''],
      [text('Protistrana'), (x) => s(x.counterparty)],
      [text('Poznámka', 32), (x) => s(x.note)],
    ]),
    table('Podíly členů', 'transaction_shares', [
      [text('Výdaj', 32), (x) => titles.get(x.transaction_id!) ?? ''],
      [text('Člen'), (x) => person(x.user_id)],
      [money('Podíl'), (x) => n(x.amount)],
    ]),
    table('Pravidelné platby', 'recurring_payments', [
      [text('Název', 32), (x) => s(x.title)],
      [text('Druh'), (x) => label(TYPE_LABELS, x.type)],
      [money('Částka'), (x) => n(x.amount)],
      [text('Opakování'), (x) => repeatLabel(s(x.unit), Number(x.every))],
      [day('Od'), (x) => s(x.start_on)],
      [day('Do'), (x) => s(x.end_on)],
      [text('Stav', 14), (x) => label(STATUS, x.status)],
      [text('Rozsah', 12), scope],
    ]),
    table('Účty', 'accounts', [
      [text('Název', 28), (x) => s(x.name)],
      [money('Počáteční zůstatek'), (x) => n(x.opening_balance)],
      [text('Měna', 8), (x) => s(x.currency)],
    ]),
    table('Události', 'events', [
      [day('Od'), (x) => s(x.starts_on)],
      [day('Do'), (x) => s(x.ends_on)],
      [text('Čas', 10), (x) => s(x.start_time).slice(0, 5)],
      [text('Název', 32), (x) => s(x.title)],
      [text('Druh'), (x) => label(KIND_LABELS, x.kind)],
      [text('Místo'), (x) => s(x.place)],
      [money('Částka'), (x) => n(x.amount)],
      [text('Rozsah', 12), scope],
      [text('Poznámka', 32), (x) => s(x.note)],
    ]),
    table('Cíle', 'goals', [
      [text('Název', 32), (x) => s(x.title)],
      [money('Cílová částka'), (x) => n(x.target)],
      [day('Termín'), (x) => s(x.deadline)],
      [text('Rozsah', 12), scope],
    ]),
    table('Vklady na cíle', 'goal_entries', [
      [day('Datum'), (x) => s(x.day)],
      [text('Cíl', 32), (x) => titles.get(x.goal_id!) ?? ''],
      [text('Člen'), (x) => person(x.user_id)],
      [money('Částka'), (x) => n(x.amount)],
      [text('Stav', 14), (x) => (x.cancelled ? 'Stornováno' : '')],
    ]),
    table('Nákupy', 'purchases', [
      [day('Datum'), (x) => s(x.bought_on)],
      [text('Název', 32), (x) => s(x.title)],
      [text('Obchod'), (x) => s(x.shop)],
      [money('Celkem'), (x) => n(x.total)],
      [text('Stav', 14), (x) => label(STATUS, x.status)],
      [text('Rozsah', 12), scope],
    ]),
    table('Položky nákupů', 'purchase_items', [
      [text('Nákup', 28), (x) => titles.get(x.purchase_id!) ?? ''],
      [text('Produkt', 28), (x) => s(x.name)],
      [text('Množství', 12), (x) => s(x.quantity)],
      [money('Cena'), (x) => n(x.price)],
    ]),
    table('Majetek', 'items', [
      [text('Název', 32), (x) => s(x.title)],
      [text('Kategorie'), (x) => label(ITEM_CATEGORIES, x.category)],
      [day('Koupeno'), (x) => s(x.bought_on)],
      [money('Cena'), (x) => n(x.price)],
      [money('Odhad hodnoty'), (x) => n(x.estimated_value)],
      [text('Umístění'), (x) => s(x.place)],
      [text('Stav', 14), (x) => label(STATUS, x.status)],
      [text('Rozsah', 12), scope],
    ]),
    table('Opravy', 'repairs', [
      [text('Název', 32), (x) => s(x.title)],
      [text('Stav', 16), (x) => label(REPAIR_STATES, x.status)],
      [day('Termín'), (x) => s(x.planned_on)],
      [day('Hotovo'), (x) => s(x.done_on)],
      [money('Cena'), (x) => n(x.cost)],
      [text('Materiál'), (x) => s(x.material)],
      [text('Rozsah', 12), scope],
      [text('Poznámka', 32), (x) => s(x.note)],
    ]),
    table('Dokumenty a fotky', 'files', [
      [text('Název', 32), (x) => s(x.title)],
      [text('Druh'), (x) => (x.kind === 'photo' ? 'Fotka' : label(DOCUMENT_KINDS, x.kind))],
      [day('Platí do'), (x) => s(x.valid_until)],
      [text('Poznámka', 32), (x) => s(x.note)],
    ]),
    table('Moje zprávy', 'messages', [
      [text('Čas', 20), (x) => s(x.created_at).slice(0, 16).replace('T', ' ')],
      [text('Zpráva', 60), (x) => s(x.body) || s(x.link_title) || (x.files ? 'Příloha' : '')],
    ]),
  ];
  return { title: 'Moje data z aplikace Náš domov', subtitle: `Staženo ${s(data.exported_at).slice(0, 10)}`, summary: [], tables: tables.filter((t) => t.rows.length) };
}

/** Název souboru v balíčku: čitelný, bez znaků, které by vadily ve složkách, a bez opakování. */
export function fileNames(files: { id: string; title: string; path: string }[]): Map<string, string> {
  const used = new Set<string>();
  return new Map(
    files.map((f) => {
      const base = f.title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80) || 'soubor';
      const extension = f.path.split('.').pop()!;
      let name = `${base}.${extension}`;
      for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base} (${i}).${extension}`;
      used.add(name.toLowerCase());
      return [f.id, name];
    }),
  );
}
