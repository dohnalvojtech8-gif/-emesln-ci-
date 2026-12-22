import type { PurchaseItem } from '../api/shopping';
import { formatAmount, parseMoney, splitByWeight, toInput } from './money';
import type { SplitState } from './split';

/** Text bez háčků a velkých písmen, stejně jako ho pro hledání připravuje databáze. */
export const strip = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const sameName = (a: string, b: string) => strip(a) === strip(b);

const UNITS = 'ks|kus|kusy|kusu|kg|g|dkg|dag|l|ml|dl|bal|baleni|balik|balicek|balicky|lahev|lahve|lahvi|krabice|krabici|sacek|sacky|rolí|roli|role';
const CURRENCY = 'kc|korun|koruny|koruna|korunu|,-';

const ONES: Record<string, number> = { nula: 0, jedna: 1, jeden: 1, jedno: 1, jednu: 1, dva: 2, dve: 2, tri: 3, ctyri: 4, pet: 5, sest: 6, sedm: 7, osm: 8, devet: 9, deset: 10, jedenact: 11, dvanact: 12, trinact: 13, ctrnact: 14, patnact: 15, sestnact: 16, sedmnact: 17, osmnact: 18, devatenact: 19 };
const TENS: Record<string, number> = { dvacet: 20, tricet: 30, ctyricet: 40, padesat: 50, sedesat: 60, sedmdesat: 70, osmdesat: 80, devadesat: 90 };
const HUNDREDS: Record<string, number> = { sto: 100, dveste: 200, trista: 300, ctyrista: 400, petset: 500, sestset: 600, sedmset: 700, osmset: 800, devetset: 900, tisic: 1000 };

/** Čísla vyslovená slovy převede na číslice: „máslo padesát pět“ na „máslo 55“. */
export function wordsToNumbers(text: string): string {
  const out: string[] = [];
  let sum: number | null = null;
  let last = 0;
  for (const word of text.split(/\s+/)) {
    const w = strip(word);
    const value = ONES[w] ?? TENS[w] ?? HUNDREDS[w];
    // Skládá se jen od větších k menším: sto dvacet pět. „Dva tři“ jsou dvě různá čísla.
    if (value !== undefined && (sum === null || value < last)) {
      sum = (sum ?? 0) + value;
      last = value < 20 ? 0 : value < 100 ? 10 : 100;
    } else {
      if (sum !== null) out.push(String(sum));
      sum = value ?? null;
      last = value === undefined ? 0 : value < 20 ? 0 : value < 100 ? 10 : 100;
      if (value === undefined) out.push(word);
    }
  }
  if (sum !== null) out.push(String(sum));
  return out.join(' ');
}

export interface ParsedProduct {
  name: string;
  quantity: string;
  price: number | null;
}

/** Rychlé přidání: „máslo 55“, „2x mléko 49,90“, „rýže 1 kg 45 Kč“, „10 vajec“. */
export function parseProduct(input: string): ParsedProduct | null {
  let text = input.replace(/\s+/g, ' ').trim();
  let quantity = '';
  let price: number | null = null;
  const plain = () => strip(text);
  const cut = (from: number, length: number) => (text = `${text.slice(0, from)} ${text.slice(from + length)}`.replace(/\s+/g, ' ').trim());

  // Odstranění diakritiky po znacích nemění délku českého textu, pozice proto sedí.
  const unit = plain().match(new RegExp(`(?:^|\\s)(\\d+(?:[.,]\\d+)?)\\s?(${UNITS})(?=\\s|$)`));
  if (unit) {
    const start = unit.index! + (unit[0].startsWith(' ') ? 1 : 0);
    quantity = text.slice(start, start + unit[0].trim().length);
    cut(start, unit[0].trim().length);
  }
  const money = plain().match(new RegExp(`(?:^|\\s)(?:za\\s)?(\\d{1,6}(?:[.,]\\d{1,2})?)\\s?(?:${CURRENCY})(?=\\s|$)`)) ?? plain().match(/\s(?:za\s)?(\d{1,6}(?:[.,]\d{1,2})?)$/);
  // „Káva 3 v 1“ není káva za korunu.
  if (money && !/\sv$/.test(plain().slice(0, money.index))) {
    price = parseMoney(money[1]!);
    cut(money.index!, money[0].length);
  }
  if (!quantity) {
    const times = text.match(/^(\d{1,3})\s?[x×]?\s(?=\S)/i) ?? text.match(/^(\d{1,3})[x×]\s?/i) ?? text.match(/\s(\d{1,3})\s?[x×]$/i);
    if (times) {
      quantity = `${times[1]} ks`;
      text = text.replace(times[0], ' ').trim();
    }
  }
  const name = text.replace(/^[\s,.;-]+|[\s,.;-]+$/g, '').slice(0, 80);
  if (!name || !/\p{L}/u.test(name)) return null;
  return { name: name.charAt(0).toUpperCase() + name.slice(1), quantity: quantity.slice(0, 20), price };
}

/** Víc produktů najednou: „máslo, chleba a dvě mléka“. Desetinná čárka výrobky nerozdělí. */
export function parseProducts(input: string): ParsedProduct[] {
  return wordsToNumbers(input)
    .split(/\s*(?:,(?!\d)|;|\n|\s(?:a|ještě|potom|pak)\s)\s*/i)
    .map(parseProduct)
    .filter((p): p is ParsedProduct => p !== null);
}

export const productText = (p: ParsedProduct) => [p.name, p.quantity, p.price !== null ? `${formatAmount(p.price)} Kč` : null].filter(Boolean).join(', ');

/** Součty seznamu: v košíku je zaškrtnuté, dokud není nic zaškrtnuté, počítá se celý seznam. */
export function listSum(items: Pick<PurchaseItem, 'bought' | 'price'>[]): { bought: number; count: number; all: number; sum: number } {
  const total = (list: typeof items) => list.reduce((a, i) => a + (i.price ?? 0), 0);
  const inCart = items.filter((i) => i.bought);
  return { bought: inCart.length, count: items.length, all: total(items), sum: inCart.length ? total(inCart) : total(items) };
}

/**
 * Rozdělení podle toho, komu věci patří. Věci pro všechny a rozdíl proti celkové ceně
 * (sleva, věci bez ceny) se dělí rovným dílem.
 */
export function splitByOwner(items: Pick<PurchaseItem, 'price' | 'for_user_id'>[], total: number, members: string[]): SplitState | null {
  const own = new Map(members.map((id) => [id, 0]));
  for (const i of items) if (i.for_user_id && own.has(i.for_user_id)) own.set(i.for_user_id, own.get(i.for_user_id)! + (i.price ?? 0));
  const personal = [...own.values()].reduce((a, b) => a + b, 0);
  if (!personal || personal > total) return null;
  const common = splitByWeight(total - personal, members.map(() => 1));
  const amounts = members.map((id, i) => own.get(id)! + common[i]!);
  const paying = members.filter((_, i) => amounts[i]! > 0);
  return { mode: 'manual', members: paying, values: Object.fromEntries(members.map((id, i) => [id, toInput(amounts[i])])) };
}
