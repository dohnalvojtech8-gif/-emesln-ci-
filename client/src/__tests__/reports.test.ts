import { describe, expect, it } from 'vitest';
import type { Category, Transaction } from '../api/finance';
import type { Report } from '../api/reports';
import type { Member } from '../api/types';
import { fileName } from '../export/save';
import { toCsv } from '../export/table';
import { beforeOf, rangeLabel, rangeOf, shiftRange, stepOf, stepRange } from '../lib/period';
import { readFilter, recordsLink } from '../lib/recordsLink';
import { axisLabel, niceTicks } from '../lib/scale';
import { buildDocument } from '../pages/reports/ExportMenu';

describe('období', () => {
  it('krajní dny včetně přestupného roku a čtvrtletí', () => {
    expect(rangeOf('mesic', '2028-02-15')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(rangeOf('ctvrtleti', '2026-11-30')).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(rangeOf('tyden', '2027-01-01')).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });
  it('posun o jedno období', () => {
    expect(shiftRange('mesic', rangeOf('mesic', '2026-01-31'), -1)).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(shiftRange('ctvrtleti', rangeOf('ctvrtleti', '2026-02-01'), 1).from).toBe('2026-04-01');
    expect(shiftRange('vlastni', { from: '2026-03-05', to: '2026-03-14' }, -1)).toEqual({ from: '2026-02-23', to: '2026-03-04' });
  });
  it('rozběhnutý měsíc se porovná jen se stejně dlouhým začátkem', () => {
    const month = rangeOf('mesic', '2026-12-01');
    expect(beforeOf('mesic', month, '2026-12-03')).toEqual({ from: '2026-11-01', to: '2026-11-03', partial: true });
    expect(beforeOf('mesic', month, '2026-12-31')).toEqual({ from: '2026-11-01', to: '2026-11-30', partial: false });
    // Únor je kratší než 30 uplynulých dní března.
    expect(beforeOf('mesic', rangeOf('mesic', '2026-03-01'), '2026-03-30').to).toBe('2026-02-28');
  });
  it('počet sloupců je rozumný a týden se ořízne na období', () => {
    expect(stepOf(rangeOf('mesic', '2026-12-01'))).toBe('day');
    expect(stepOf(rangeOf('ctvrtleti', '2026-12-01'))).toBe('week');
    expect(stepOf(rangeOf('rok', '2026-12-01'))).toBe('month');
    expect(stepRange('2026-09-28', 'week', rangeOf('ctvrtleti', '2026-10-05'))).toEqual({ from: '2026-10-01', to: '2026-10-04' });
  });
  it('popisek', () => expect(rangeLabel('ctvrtleti', rangeOf('ctvrtleti', '2026-05-05'))).toBe('2. čtvrtletí 2026'));
});

describe('osa grafu', () => {
  it('hezké dílky vždy obsáhnou nulu i maximum', () => {
    expect(niceTicks(0, 3400000)).toEqual([0, 1000000, 2000000, 3000000, 4000000]);
    const ticks = niceTicks(-120000, 90000);
    expect(ticks[0]).toBeLessThanOrEqual(-120000);
    expect(ticks).toContain(0);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(90000);
    expect(niceTicks(0, 0)).toEqual([0, 10000]);
  });
  it('popisky', () => {
    expect(axisLabel(50000, 80000)).toBe('500');
    expect(axisLabel(1000000, 4000000)).toMatch(/^10\stis\.$/);
  });
});

describe('odkaz na záznamy', () => {
  it('se přečte přesně tak, jak vznikl', () => {
    const id = '0b0e6a52-7c1b-4b0e-9a68-1f6b6a1f0a11';
    const filter = { scope: 'household' as const, range: { from: '2026-01-01', to: '2026-01-31' }, side: 'expense' as const, status: 'done' as const, category: id, regular: false };
    expect(readFilter(new URL(recordsLink(filter, 'Jídlo'), 'http://x').searchParams)).toMatchObject(filter);
  });
  it('nesmyslnou adresu odmítne', () => {
    expect(readFilter(new URLSearchParams('od=vcera&do=dnes'))).toBeNull();
    expect(readFilter(new URLSearchParams('od=2026-01-01&do=2026-01-31&kategorie=x'))!.category).toBeUndefined();
  });
});

describe('export', () => {
  const totals = { income: 100000, expense: 12345, refunds: 0, planned_income: 0, planned_expense: 0, regular: 0, incomes: 1, expenses: 1 };
  const report = { totals, before: totals, series: [], categories: [{ id: 'k', amount: 12345, count: 1 }], regular: [], shops: [] } as Report;
  const rows = [
    { period: '2026-12-10', title: 'Výplata', type: 'income', bucket: 'income', status: 'done', amount: 100000, category_id: null },
    { period: '2026-12-05', title: '=HYPERLINK("x");sleva', type: 'expense', bucket: 'expense', status: 'done', amount: 12345, category_id: 'k' },
  ] as unknown as Transaction[];
  const doc = buildDocument('Můj přehled', 'x', 'mine', report, rows, [{ id: 'k', name: 'Potraviny' }] as Category[], [] as Member[]);
  it('CSV pro český Excel, bez spustitelných vzorců', () => {
    expect(toCsv(doc.tables.at(-1)!).split('\r\n')).toEqual([
      '\ufeffDatum;Název;Druh;Kategorie;Stav;Částka',
      '2026-12-10;Výplata;Příjem;;Zaplaceno;1000,00',
      '2026-12-05;"\'=HYPERLINK(""x"");sleva";Výdaj;Potraviny;Zaplaceno;-123,45',
      '',
    ]);
  });
  it('součet záznamů odpovídá rozdílu v souhrnu', () => {
    const sum = doc.tables.at(-1)!.rows.reduce((a, r) => a + Number(r.at(-1)), 0);
    expect(sum).toBe(doc.summary.find(([l]) => l === 'Rozdíl')![1]);
  });
  it('název souboru', () => expect(fileName('Přehled domácnosti: 4. čtvrtletí 2026', 'pdf')).toBe('prehled-domacnosti-4-ctvrtleti-2026.pdf'));
});
