import { describe, expect, it } from 'vitest';
import type { HomeTile } from '../api/finance';
import { dueLabel, formatDay, monthStart, weekDays } from '../lib/dates';
import { householdSummary, inTile, mySummary } from '../lib/finance';
import { guessCategoryKey } from '../lib/icons';
import { formatMoney, parseMoney, splitByWeight, toInput } from '../lib/money';
import { equalSplit, resolveSplit, restFor, splitFromShares, type SplitState } from '../lib/split';

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('částky', () => {
  it('čte běžné zápisy a odmítne nesmysly', () => {
    expect(['1250', '1 250,50', '1250.5', '1.250', '12.500,90 Kč', '0,05', '7,'].map(parseMoney)).toEqual([125000, 125050, 125050, 125000, 1250090, 5, 700]);
    expect(['', 'abc', '-5', '1,234', '1e5', '5,,5', ',5'].map(parseMoney)).toEqual([null, null, null, null, null, null, null]);
  });
  it('zobrazí haléře jen když jsou', () => {
    expect(plain(formatMoney(2250000))).toBe('22 500 Kč');
    expect(plain(formatMoney(125050))).toBe('1 250,50 Kč');
    expect([toInput(125050), toInput(700), toInput(0), toInput(null)]).toEqual(['1250,50', '7', '', '']);
  });
  it('rozdělení nikdy neztratí ani nepřidá haléř', () => {
    expect(splitByWeight(10000, [1, 1, 1])).toEqual([3400, 3300, 3300]);
    expect(splitByWeight(10050, [1, 1, 1])).toEqual([3350, 3350, 3350]);
    for (const total of [1, 2, 99, 100, 101, 33333, 1000000, 77777700])
      for (const w of [[1, 1, 1], [50, 30, 20], [33.3, 33.3, 33.4], [1, 0, 0], [0.1, 99.9]]) {
        const parts = splitByWeight(total, w);
        expect(sum(parts)).toBe(total);
        expect(parts.every((p) => p >= 0 && Number.isInteger(p))).toBe(true);
      }
  });
});

describe('rozdělení mezi členy', () => {
  const state = (mode: SplitState['mode'], values: Record<string, string> = {}): SplitState => ({ mode, members: ['a', 'b', 'c'], values });
  it('rovným dílem jen mezi vybrané', () => {
    expect(resolveSplit(equalSplit(['a', 'b']), 10000).shares).toEqual([{ user_id: 'a', amount: 5000 }, { user_id: 'b', amount: 5000 }]);
    expect(resolveSplit(equalSplit([]), 10000).error).toMatch(/Vyber/);
  });
  it('procenta musí dát 100', () => {
    expect(resolveSplit(state('percent', { a: '50', b: '30' }), 10000).error).toBe('Zbývá rozdělit 20 %.');
    expect(resolveSplit(state('percent', { a: '50', b: '30', c: '20' }), 10000).shares.map((s) => s.amount)).toEqual([5000, 3000, 2000]);
    expect(resolveSplit(state('percent', { a: '33,3', b: '33,3', c: '33,4' }), 10000).error).toBeNull();
  });
  it('vlastní částky musí sedět na celek, zbytek se dopočítá', () => {
    const s = state('manual', { a: '100', b: '50,50' });
    expect(plain(resolveSplit(s, 20000).error!)).toBe('Zbývá rozdělit 49,50 Kč.');
    expect(restFor(s, 'c', 20000)).toBe(4950);
    expect(plain(resolveSplit(s, 10000).error!)).toBe('Podíly jsou o 50,50 Kč vyšší než částka.');
  });
  it('uložené rozdělení se načte zpět beze změny', () => {
    const shares = [{ user_id: 'a', amount: 7000 }, { user_id: 'b', amount: 3000 }];
    expect(resolveSplit(splitFromShares(shares, 10000), 10000).shares).toEqual(shares);
    expect(splitFromShares([{ user_id: 'a', amount: 3300 }, { user_id: 'b', amount: 3400 }, { user_id: 'c', amount: 3300 }], 10000).mode).toBe('equal');
  });
});

describe('souhrny bez dvojího počítání', () => {
  const row = (o: object) => ({ amount: 0, bucket: 'expense', status: 'done' as const, owner_id: 'ja', household_id: null, ...o });
  const rows = [
    row({ bucket: 'income', amount: 1000 }),
    row({ amount: 100 }),
    row({ bucket: 'refund', amount: 30 }),
    row({ household_id: 'h', amount: 900 }),
    row({ household_id: 'h', bucket: 'contribution', amount: 300 }),
    row({ household_id: 'h', bucket: 'contribution', amount: 300, owner_id: 'jiny' }),
    row({ owner_id: 'jiny', amount: 5000 }),
    row({ amount: 777, status: 'planned' as const }),
    row({ amount: 888, status: 'cancelled' as const }),
    row({ bucket: 'none', amount: 4000 }),
    row({ household_id: 'h', amount: 250, status: 'planned' as const }),
  ];
  it('moje výdaje jsou osobní výdaje a moje příspěvky, faktura domácnosti ne', () => {
    expect(mySummary(rows, 'ja')).toEqual({ income: 1000, expense: 100 - 30 + 300, balance: 630 });
  });
  it('domácnost počítá jen faktury, příspěvky ne', () => {
    expect(householdSummary(rows)).toEqual({ paid: 900, waiting: 250 });
  });
  it('dlaždice Jiné bere vše, co nemá jinou dlaždici', () => {
    const tiles = [{ is_rest: false, category_ids: ['x'] }, { is_rest: true, category_ids: [] }] as unknown as HomeTile[];
    expect(['x', 'y', null].map((c) => [inTile(tiles[0]!, tiles, c), inTile(tiles[1]!, tiles, c)])).toEqual([[true, false], [false, true], [false, true]]);
  });
});

describe('dny', () => {
  it('týden začíná pondělím a měsíc přeskočí rok', () => {
    expect(weekDays('2026-12-27')[0]).toBe('2026-12-21');
    expect(weekDays('2026-12-21')[6]).toBe('2026-12-27');
    expect([monthStart('2026-12-31', 1), monthStart('2027-01-31', -1), monthStart('2026-01-31', 1)]).toEqual(['2027-01-01', '2026-12-01', '2026-02-01']);
  });
  it('popisky splatnosti', () => {
    const t = '2026-12-22';
    expect(['2026-12-22', '2026-12-23', '2026-12-21', '2026-12-17', '2026-12-20'].map((d) => dueLabel(d, t))).toEqual(['Splatnost dnes', 'Splatnost zítra', '1 den po splatnosti', '5 dní po splatnosti', '2 dny po splatnosti']);
    expect(formatDay('2026-12-23', t)).toBe('Zítra');
  });
});

it('kategorii navrhne podle názvu', () => {
  expect(['Albert Praha', 'Nájem leden', 'ČEZ záloha', 'Natural benzín', 'Lékárna', 'Dárek', 'Výplata'].map(guessCategoryKey)).toEqual(['groceries', 'rent', 'energy', 'fuel', 'health', null, 'salary']);
});
