import { describe, expect, it } from 'vitest';
import type { Category } from '../api/finance';
import type { Comparison, GuruMoney, GuruTask, MyGuruFacts, PeriodPart } from '../api/guru';
import { verdictOf } from '../guru/compare';
import { LESSONS } from '../guru/lessons';
import { checkPurchase } from '../guru/purchase';
import { scoreOf } from '../guru/score';
import { taskState } from '../guru/TaskRow';
import { tipsOf } from '../guru/tips';

const KC = 100;
const money = (o: Partial<GuruMoney> = {}): GuruMoney => ({
  accounts: 1, balance: 30000 * KC, savings: 0, until: '2026-12-31', next_income: null, upcoming: 12000 * KC,
  items: [
    { id: 'a', title: 'Nájem', due_on: '2026-12-15', amount: 9000 * KC, kind: 'share' },
    { id: 'b', title: 'Pojištění', due_on: '2026-12-20', amount: 3000 * KC, kind: 'bill' },
  ],
  daily: 25000, days: 90, expected: 5000 * KC, reserve: 8000 * KC, own_reserve: false, goals: 0, covered: 0, ready: 13000 * KC, safe: 5000 * KC,
  stability: 'stable', spread: 0.05, whole_months: 6, average_income: 30000 * KC, careful_income: 30000 * KC, month_expense: 20000 * KC, week_income: 0, ...o,
});
const month = (i: number, o = {}) => ({ month: `2026-${String(i).padStart(2, '0')}-01`, whole: true, income: 30000 * KC, once: 0, expense: 20000 * KC, regular: 9000 * KC, exceptional: 0, common: 11000 * KC, ...o });
const facts = (o: Partial<MyGuruFacts> = {}): MyGuruFacts => ({
  today: '2026-12-10', months: [6, 7, 8, 9, 10, 11].map((i) => month(i)), categories: [], recurring: [], unusual: [],
  pace: { spent: 0, planned: 0, daily: 0, days: 90, left: 21, rest: 0, end: '2026-12-31' }, money: money(), sources: [], small: { months: 3, records: 0, amount: 0 },
  debts: { left: 0, late: 0 }, installments: 0, ...o,
});
const categories = [
  { id: 'r', key: 'restaurants', name: 'Restaurace' },
  { id: 's', key: 'subscriptions', name: 'Předplatné' },
  { id: 'c', key: 'car', name: 'Auto' },
] as Category[];
const cat = (id: string, month_common: number, usual: number) => ({ id, now: 0, now_common: 0, records: 0, before: 0, before_common: 0, month_common, usual });

describe('nákup', () => {
  it('vejde se, sáhne do rezervy, ohrozí platby', () => {
    expect(checkPurchase(money(), 5000 * KC)).toMatchObject({ level: 'ok', safeAfter: 0, fromReserve: 0, uncovered: [] });
    expect(checkPurchase(money(), 6000 * KC)).toMatchObject({ level: 'reserve', fromReserve: 1000 * KC, short: 0, monthsToRecover: 1 });
    const risk = checkPurchase(money(), 20000 * KC);
    expect(risk).toMatchObject({ level: 'risk', short: 7000 * KC });
    expect(risk.uncovered.map((i) => i.title)).toEqual(['Pojištění']);
  });
  it('bez přebytku neslibuje, že se částka vrátí', () => expect(checkPurchase(money({ careful_income: 15000 * KC }), 1).monthsToRecover).toBeNull());
});

describe('finanční zdraví', () => {
  it('body jsou součtem vysvětlených částí', () => {
    const s = scoreOf(facts());
    expect(s.parts).toHaveLength(6);
    expect(s.parts.reduce((a, p) => a + p.max, 0)).toBe(100);
    // 33 % zbývá 25, spoření 15, stálost 15, rezerva 1,5 ze 3 měsíců 10, závazky 15, dluhy 10.
    expect(s.total).toBe(90);
    expect(s.missing).toEqual([]);
  });
  it('s málo daty nedá číslo a řekne proč', () => {
    const s = scoreOf(facts({ months: [month(11)], money: money({ stability: 'unknown', spread: null, careful_income: 30000 * KC }) }));
    expect(s.total).toBeNull();
    expect(s.missing[0]).toMatch(/2 celé měsíce/);
    expect(scoreOf(facts({ months: [], money: money({ accounts: 0, careful_income: null, spread: null, stability: 'unknown', month_expense: 0 }) })).total).toBeNull();
  });
  it('dluh po splatnosti body bere', () => {
    expect(scoreOf(facts({ debts: { left: 100, late: 1 } })).parts.find((p) => p.id === 'debts')!.points).toBe(0);
  });
});

describe('doporučení', () => {
  it('růst proti vlastní historii má všech pět částí a úkol se stropem', () => {
    const [tip] = tipsOf(facts({ categories: [cat('r', 3000 * KC, 1950 * KC)], money: money({ balance: 90000 * KC }) }), categories, []);
    expect(tip).toMatchObject({ id: 'category:r', saving: 1050 * KC, confidence: 'high', task: { kind: 'limit', target: 2000 * KC, baseline: 3000 * KC } });
    for (const k of ['found', 'why', 'step', 'assumes', 'confidenceWhy'] as const) expect(tip![k]).not.toBe('');
    expect(tip!.to).toContain('/prehledy/zaznamy');
  });
  it('bez historie nic nevymýšlí', () => {
    expect(tipsOf(facts({ months: [], money: money({ accounts: 0, whole_months: 0, careful_income: null, month_expense: 0 }), categories: [{ ...cat('r', 0, 0), month_common: null, usual: null }] }), categories, [])).toEqual([]);
  });
  it('přijaté a nedávno odmítnuté nenabízí, po třech měsících ano', () => {
    const f = facts({ recurring: ['a', 'b'].map((id) => ({ id, title: id, category_id: 's', monthly: 199 * KC, shared: false })), money: money({ balance: 90000 * KC }) });
    expect(tipsOf(f, categories, []).map((t) => t.id)).toEqual(['subscriptions']);
    const task = (status: string, created_at: string) => [{ tip: 'subscriptions', status, created_at }] as GuruTask[];
    expect(tipsOf(f, categories, task('active', '2026-12-01T10:00:00Z'))).toEqual([]);
    expect(tipsOf(f, categories, task('rejected', '2026-11-01T10:00:00Z'))).toEqual([]);
    expect(tipsOf(f, categories, task('rejected', '2026-08-01T10:00:00Z'))).toHaveLength(1);
  });
  it('silný týden doporučí odložit část a jde první', () => {
    const tips = tipsOf(facts({ money: money({ stability: 'irregular', careful_income: 21750 * KC, week_income: 25000 * KC }), categories: [cat('r', 9000 * KC, 1000 * KC)] }), categories, []);
    // Obvyklý týden 5 000, navíc 20 000, polovina 10 000.
    expect(tips[0]).toMatchObject({ id: 'strong-week', saving: null, task: { kind: 'save', target: 10000 * KC } });
  });
});

describe('skutečná úspora', () => {
  const part = (o: Partial<PeriodPart>): PeriodPart => ({ days: 30, income: 30000 * KC, once: 0, expense: 20000 * KC, regular: 9000 * KC, exceptional: 0, common: 11000 * KC, waiting: 0, records: 20, ...o });
  const c = (now: Partial<PeriodPart>, before: Partial<PeriodPart>, enough = true): Comparison => ({ now: part(now), before: part(before), enough });
  it('mimořádný výdaj minule ani zrušená pravidelná platba nejsou úspora', () => {
    expect(verdictOf(c({ expense: 11000 * KC, regular: 0 }, { exceptional: 9000 * KC, expense: 29000 * KC })).saved).toBe(0);
  });
  it('přepočte různě dlouhá období', () => expect(verdictOf(c({ days: 15, common: 5000 * KC }, { days: 30, common: 12000 * KC })).saved).toBe(1000 * KC));
  it('upozorní na nezaplacené a na pokles příjmu', () => {
    const v = verdictOf(c({ common: 10000 * KC, expense: 19000 * KC, income: 20000 * KC, waiting: 500 * KC }, {}));
    expect(v.saved).toBe(1000 * KC);
    expect(v.notes.join(' ')).toMatch(/Ještě není zaplaceno.*Příjmy jsou o.*nižší.*zůstalo ti o/);
  });
  it('bez dat není spolehlivá', () => {
    expect(verdictOf(c({}, {}, false)).reliable).toBe(false);
    expect(verdictOf(c({ records: 2 }, {})).reliable).toBe(false);
  });
});

describe('plán a lekce', () => {
  const task = (o: Partial<GuruTask>) => ({ kind: 'limit', target: 1000 * KC, value: 0, from_on: '2026-12-01', to_on: '2026-12-30', ...o }) as GuruTask;
  it('strop hlídá i rychlost', () => {
    expect(taskState(task({ value: 200 * KC }), '2026-12-10')).toMatch(/^Zbývá/);
    expect(taskState(task({ value: 800 * KC }), '2026-12-10')).toMatch(/^Jde to rychleji než čas/);
    expect(taskState(task({ value: 1200 * KC }), '2026-12-10')).toMatch(/^Strop překročený/);
    expect(taskState(task({ kind: 'save', value: 1000 * KC }), '2026-12-10')).toMatch(/^Splněno/);
  });
  it('lekce se nabízejí podle situace', () => {
    const fits = (f: MyGuruFacts) => LESSONS.filter((l) => l.reason(f)).map((l) => l.id);
    expect(fits(facts({ money: money({ balance: 90000 * KC }) }))).toEqual([]);
    expect(fits(facts({ debts: { left: 1, late: 0 }, money: money({ stability: 'irregular' }) }))).toEqual(['nepravidelne-prijmy', 'rezerva', 'splaceni']);
  });
});
