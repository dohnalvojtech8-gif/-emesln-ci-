import type { Category } from '../api/finance';
import type { GuruTask, MyGuruFacts, TaskKind } from '../api/guru';
import { addDays, diffDays, monthStart } from '../lib/dates';
import { formatMoney, roundMoney } from '../lib/money';
import { recordsLink } from '../lib/recordsLink';

export type Confidence = 'high' | 'medium' | 'low';
export const CONFIDENCE: Record<Confidence, string> = { high: 'Vysoká jistota', medium: 'Střední jistota', low: 'Nízká jistota' };

/** Doporučení má vždy pět částí: co guru zjistil, proč na tom záleží, orientační úsporu, krok a jistotu. */
export interface Tip {
  id: string;
  title: string;
  found: string;
  why: string;
  /** Orientačně za měsíc; null = nejde poctivě odhadnout. */
  saving: number | null;
  /** Předpoklad odhadu, nebo proč odhad chybí. */
  assumes: string;
  step: string;
  confidence: Confidence;
  confidenceWhy: string;
  to?: string;
  task: { kind: TaskKind; title: string; category_id?: string; target?: number; baseline?: number };
}

const KC = 100;
const HUNDRED = 100 * KC;
const down = (v: number) => Math.floor(v / HUNDRED) * HUNDRED;
const up = (v: number) => Math.ceil(v / HUNDRED) * HUNDRED;

/** U kterých kategorií dává smysl šetřit, od jakého podílu na výdajích a jakým krokem. */
const HABITS: Record<string, { share: number; cut: number; cutText: string; step: string }> = {
  groceries: { share: 0.35, cut: 0.1, cutText: 'o desetinu', step: 'Nakupuj podle seznamu a jednou týdně větší nákup místo několika malých.' },
  restaurants: { share: 0.08, cut: 0.2, cutText: 'o pětinu', step: 'Vyber si dva dny v týdnu na jídlo venku, ostatní dny si ho vezmi z domova.' },
  fuel: { share: 0.1, cut: 0.1, cutText: 'o desetinu', step: 'Spoj víc cest do jedné a tankuj tam, kde máš dlouhodobě nejlepší cenu.' },
  fun: { share: 0.08, cut: 0.2, cutText: 'o pětinu', step: 'Dej si na zábavu měsíční částku předem a sleduj, kolik z ní zbývá.' },
  clothing: { share: 0.08, cut: 0.2, cutText: 'o pětinu', step: 'U neplánovaného nákupu počkej tři dny, často tě přejde.' },
};

const REJECTED_FOR = 90;

/** Všechna doporučení z uložených dat. Přijatá a nedávno odmítnutá se znovu nenabízejí. */
export function tipsOf(f: MyGuruFacts, categories: Category[], tasks: GuruTask[]): Tip[] {
  const { money: m } = f;
  const whole = f.months.filter((x) => x.whole);
  const n = Math.min(3, whole.length);
  const tips: Tip[] = [];
  const byId = new Map(categories.map((c) => [c.id, c]));
  const lastMonths = { from: monthStart(f.today, -Math.max(1, n)), to: addDays(monthStart(f.today), -1) };
  const history = `Vychází z ${n === 1 ? 'jednoho celého měsíce' : `posledních ${n} celých měsíců`}.`;
  const surplus = (m.careful_income ?? 0) - m.month_expense;

  if (f.debts.late > 0) {
    tips.push({
      id: 'debts-late',
      title: 'Nejdřív vyřeš závazek po splatnosti',
      found: `Po splatnosti ${f.debts.late === 1 ? 'je jeden závazek' : `jsou ${f.debts.late} závazky`}, celkem zbývá splatit ${formatMoney(f.debts.left)}.`,
      why: 'U dluhu po splatnosti můžou přibývat poplatky a úroky.',
      saving: null,
      assumes: 'Úsporu nejde odhadnout, výši poplatků aplikace nezná.',
      step: 'Domluv se s věřitelem na termínu a zapiš první splátku.',
      confidence: 'high',
      confidenceWhy: 'Termín i částka jsou zapsané.',
      to: '/finance/ucty',
      task: { kind: 'repay', title: 'Splatit část dluhu po splatnosti', target: Math.max(HUNDRED, Math.min(f.debts.left, up(f.debts.left / 3))) },
    });
  }

  const weekly = (m.careful_income ?? 0) / 4.35;
  const missingReserve = Math.max(0, 3 * m.month_expense - m.balance - m.savings);
  if (m.whole_months >= 3 && weekly > 0 && (m.stability === 'varying' || m.stability === 'irregular') && m.week_income >= 2 * weekly) {
    const extra = m.week_income - weekly;
    const target = Math.max(HUNDRED, down(missingReserve > 0 ? Math.min(extra / 2, missingReserve) : extra / 2));
    tips.push({
      id: 'strong-week',
      title: 'Silný týden: část si odlož',
      found: `Za posledních 7 dní přišlo ${formatMoney(m.week_income)}. V opatrně počítaném týdnu to bývá ${formatMoney(roundMoney(weekly))}.`,
      why: 'Tvoje příjmy kolísají. Vyšší výdaje po jednom dobrém týdnu pak chybí ve slabším měsíci.',
      saving: null,
      assumes: 'Nejde o úsporu, ale o peníze stranou na horší období.',
      step: `Odlož ${formatMoney(target)}, je to asi polovina toho, co přišlo navíc.`,
      confidence: 'high',
      confidenceWhy: 'Příjem je zapsaný, srovnává se se slabšími měsíci.',
      task: { kind: 'save', title: `Odložit ${formatMoney(target)} ze silného týdne`, target },
    });
  }

  if (whole.length >= 2 && m.careful_income && surplus < 0) {
    tips.push({
      id: 'over-income',
      title: 'Ve slabším měsíci výdaje přerostou příjem',
      found: `Běžný měsíc stojí ${formatMoney(m.month_expense)}, slabší příjem je ${formatMoney(m.careful_income)}.`,
      why: `Rozdíl ${formatMoney(-surplus)} se v takovém měsíci platí z rezervy nebo z dluhu.`,
      saving: null,
      assumes: 'Potřebnou částku určuje rozdíl, ne odhad úspory.',
      step: 'Projdi níže rady s největší úsporou a vyber si jednu na příští měsíc.',
      confidence: whole.length >= 6 ? 'high' : 'medium',
      confidenceWhy: `Vychází z ${Math.min(6, whole.length)} celých měsíců.`,
      to: '/guru/rozbor',
      task: { kind: 'check', title: 'Vybrat, kde snížit výdaje' },
    });
  } else if (missingReserve > 0 && surplus >= 2 * HUNDRED && m.accounts > 0) {
    const target = Math.max(HUNDRED, down(Math.min(surplus / 2, m.careful_income! * 0.1)));
    tips.push({
      id: 'reserve',
      title: 'Buduj rezervu',
      found: `Na účtech máš ${formatMoney(m.balance + m.savings)}. Tři měsíce běžných výdajů jsou ${formatMoney(3 * m.month_expense)}.`,
      why: 'Rezerva zaplatí výpadek příjmu nebo nečekanou opravu bez půjčky.',
      saving: null,
      assumes: 'Nejde o úsporu, ale o peníze stranou.',
      step: `Hned po příjmu odlož ${formatMoney(target)} na spořicí účet nebo na cíl.`,
      confidence: whole.length >= 3 ? 'high' : 'low',
      confidenceWhy: whole.length >= 3 ? 'Počítá se slabšími měsíci, ne s průměrem.' : 'Historie je zatím krátká.',
      to: '/cile',
      task: { kind: 'save', title: `Odložit ${formatMoney(target)} do rezervy`, target },
    });
  }

  for (const c of f.categories) {
    const category = byId.get(c.id ?? '');
    if (!category || !c.month_common || n < 1) continue;
    const link = recordsLink({ scope: 'mine', range: lastMonths, side: 'expense', status: 'done', category: category.id, regular: false }, category.name);
    const habit = HABITS[category.key ?? ''];
    const rise = c.month_common - (c.usual ?? 0);
    if (whole.length >= 4 && c.usual && c.month_common >= 1.15 * c.usual && rise >= 300 * KC) {
      tips.push({
        id: `category:${category.id}`,
        title: `${category.name}: víc než dřív`,
        found: `Poslední 3 měsíce utrácíš průměrně ${formatMoney(c.month_common)} měsíčně. Tvůj obvyklý měsíc je ${formatMoney(c.usual)}.`,
        why: 'Srovnává se s tvou vlastní historií, bez pravidelných plateb a mimořádných výdajů.',
        saving: rise,
        assumes: 'když se vrátíš na svou obvyklou úroveň',
        step: habit?.step ?? 'Projdi záznamy a rozhodni, který výdaj se nemusí opakovat.',
        confidence: whole.length >= 6 ? 'high' : 'medium',
        confidenceWhy: `Vychází z ${Math.min(6, whole.length)} celých měsíců.`,
        to: link,
        task: { kind: 'limit', title: `${category.name} do ${formatMoney(up(c.usual))} za měsíc`, category_id: category.id, target: up(c.usual), baseline: c.month_common },
      });
    } else if (habit && m.month_expense > 0 && c.month_common / m.month_expense >= habit.share && c.month_common >= 500 * KC) {
      const target = up(c.month_common * (1 - habit.cut));
      tips.push({
        id: `category:${category.id}`,
        title: `${category.name}: velká část výdajů`,
        found: `Měsíčně průměrně ${formatMoney(c.month_common)}, to je ${Math.round((c.month_common / m.month_expense) * 100)} % výdajů.`,
        why: 'Tady se i malá změna návyku projeví každý měsíc.',
        saving: roundMoney(c.month_common * habit.cut),
        assumes: `když útratu snížíš ${habit.cutText}`,
        step: habit.step,
        confidence: whole.length >= 3 ? 'medium' : 'low',
        confidenceWhy: history,
        to: link,
        task: { kind: 'limit', title: `${category.name} do ${formatMoney(target)} za měsíc`, category_id: category.id, target, baseline: c.month_common },
      });
    }
  }

  const subscriptions = f.recurring.filter((r) => byId.get(r.category_id ?? '')?.key === 'subscriptions');
  if (subscriptions.length >= 2) {
    const total = subscriptions.reduce((a, r) => a + r.monthly, 0);
    const cheapest = Math.min(...subscriptions.map((r) => r.monthly));
    tips.push({
      id: 'subscriptions',
      title: 'Prověř předplatné',
      found: `Platíš ${subscriptions.length} předplatná, dohromady ${formatMoney(total)} měsíčně a ${formatMoney(total * 12)} ročně.`,
      why: 'Malé částky se strhávají samy a snadno se na ně zapomene.',
      saving: cheapest,
      assumes: 'když zrušíš aspoň to nejlevnější',
      step: 'Projdi je a zruš to, které zůstalo poslední měsíc bez použití.',
      confidence: 'high',
      confidenceWhy: 'Částky jsou zapsané v pravidelných platbách.',
      to: '/finance/pravidelne',
      task: { kind: 'check', title: 'Projít předplatná a zrušit nepoužívané' },
    });
  }

  const fixed = f.recurring.reduce((a, r) => a + r.monthly, 0);
  if (m.careful_income && fixed / m.careful_income >= 0.5) {
    const biggest = f.recurring[0]!;
    tips.push({
      id: 'recurring',
      title: 'Pravidelné platby berou velkou část příjmu',
      found: `Dohromady ${formatMoney(fixed)} měsíčně, to je ${Math.round((fixed / m.careful_income) * 100)} % opatrně počítaného příjmu. Největší je ${biggest.title}, ${formatMoney(biggest.monthly)}.`,
      why: 'Pravidelné platby se ve slabším měsíci nedají rychle snížit.',
      saving: null,
      assumes: 'Úsporu nejde odhadnout, záleží na nabídkách, které najdeš.',
      step: 'U energií, operátora a pojištění si jednou za rok porovnej nabídky.',
      confidence: 'medium',
      confidenceWhy: 'Částky jsou přesné, možnost změny aplikace nezná.',
      to: '/finance/pravidelne',
      task: { kind: 'check', title: 'Porovnat nabídky pravidelných plateb' },
    });
  }

  if (f.small.months >= 1 && (f.small.records ?? 0) >= 12 && (f.small.amount ?? 0) >= 500 * KC) {
    const amount = f.small.amount!;
    const target = up((amount * 2) / 3);
    tips.push({
      id: 'small',
      title: 'Drobné nákupy se sčítají',
      found: `Měsíčně asi ${f.small.records} nákupů do 300 Kč, dohromady ${formatMoney(amount)}.`,
      why: 'Jednotlivě nejsou vidět, dohromady tvoří větší výdaj.',
      saving: roundMoney(amount / 3),
      assumes: 'když jich bude o třetinu méně',
      step: 'Než zaplatíš drobnost, počkej do druhého dne. Co ti bude chybět, to si kup.',
      confidence: f.small.months >= 3 ? 'medium' : 'low',
      confidenceWhy: history,
      to: recordsLink({ scope: 'mine', range: lastMonths, side: 'expense', status: 'done', regular: false }, 'Ostatní výdaje'),
      task: { kind: 'small', title: `Drobné nákupy do ${formatMoney(target)} za měsíc`, target, baseline: amount },
    });
  }

  if (f.debts.left > 0 && f.debts.late === 0) {
    const target = Math.min(f.debts.left, Math.max(HUNDRED, up(f.installments || Math.max(0, surplus) / 4)));
    tips.push({
      id: 'debts',
      title: 'Drž splácení v chodu',
      found: `Zbývá splatit ${formatMoney(f.debts.left)}${f.installments ? `, průměrně splácíš ${formatMoney(f.installments)} měsíčně` : ''}.`,
      why: 'Menší dluh znamená víc volných peněz v dalších měsících.',
      saving: null,
      assumes: 'Úrok aplikace nezná, proto úsporu neodhaduje.',
      step: `Splať tento měsíc aspoň ${formatMoney(target)}.`,
      confidence: 'medium',
      confidenceWhy: 'Zbývající částka je přesná, úrok není zapsaný.',
      to: '/finance/ucty',
      task: { kind: 'repay', title: `Splatit ${formatMoney(target)}`, target },
    });
  }

  const taken = new Set(tasks.filter((t) => t.status === 'active' || (t.status === 'rejected' && diffDays(t.created_at.slice(0, 10), f.today) < REJECTED_FOR)).map((t) => t.tip));
  // Nejdřív to, co ohrožuje platby, potom podle velikosti úspory.
  const urgent = ['debts-late', 'strong-week', 'over-income', 'reserve'];
  const rank = (t: Tip) => (urgent.includes(t.id) ? urgent.indexOf(t.id) - 10 : 0);
  return tips.filter((t) => !taken.has(t.id)).sort((a, b) => rank(a) - rank(b) || (b.saving ?? 0) - (a.saving ?? 0));
}
