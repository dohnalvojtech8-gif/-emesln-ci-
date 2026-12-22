import type { MyGuruFacts } from '../api/guru';

export interface ScorePart {
  id: string;
  label: string;
  points: number;
  max: number;
  /** Z jakých čísel body vycházejí. */
  text: string;
}
export interface Score {
  /** null = dat je málo a guru to přizná. */
  total: number | null;
  parts: ScorePart[];
  /** Co chybí, aby šlo hodnotit přesněji. */
  missing: string[];
}

export const MONTHS_FOR_SCORE = 2;
const IDEAL_RESERVE = 3;

/** Body rostou rovnoměrně mezi hodnotou „nic“ a „plný počet“. */
const between = (value: number, none: number, full: number, max: number) => Math.round(Math.min(1, Math.max(0, (value - none) / (full - none))) * max);
const percent = (v: number) => `${Math.round(v * 100)} %`;
const oneDecimal = (v: number) => (Math.round(v * 10) / 10).toLocaleString('cs-CZ');

/** Orientační skóre 0 až 100. Hodnotí stav peněz, ne člověka, a každá část říká, proč má tolik bodů. */
export function scoreOf(f: MyGuruFacts): Score {
  const { money: m } = f;
  const whole = f.months.filter((x) => x.whole).slice(-6);
  const parts: ScorePart[] = [];
  const missing: string[] = [];
  const sum = (pick: (x: (typeof whole)[number]) => number) => whole.reduce((a, x) => a + pick(x), 0);

  const income = sum((x) => x.income);
  const expense = sum((x) => x.expense);
  if (income > 0) {
    const rate = (income - expense) / income;
    parts.push({ id: 'ratio', label: 'Příjmy a výdaje', max: 25, points: between(rate, -0.15, 0.2, 25), text: rate >= 0 ? `Z příjmů ti zůstává ${percent(rate)}. Plný počet je od 20 %.` : `Výdaje jsou o ${percent(-rate)} vyšší než příjmy.` });
    const plus = whole.filter((x) => x.income > x.expense).length;
    parts.push({ id: 'saving', label: 'Schopnost spořit', max: 15, points: Math.round((plus / whole.length) * 15), text: `V plusu skončilo ${plus} z ${whole.length} posledních celých měsíců.` });
  } else missing.push('příjmy aspoň za jeden celý měsíc');

  if (m.stability !== 'unknown' && m.spread !== null) {
    parts.push({ id: 'stability', label: 'Stálost příjmů', max: 15, points: between(m.spread, 0.8, 0.15, 15), text: `Příjem se mezi měsíci mění v průměru o ${percent(m.spread)}. Jednorázové příjmy se nepočítají.` });
  } else missing.push('tři celé měsíce s příjmem, který se opakuje');

  if (m.accounts > 0 && m.month_expense > 0) {
    const months = Math.max(0, m.balance + m.savings) / m.month_expense;
    parts.push({ id: 'reserve', label: 'Rezerva', max: 20, points: between(months, 0, IDEAL_RESERVE, 20), text: `Peníze na účtech pokryjí ${oneDecimal(months)} měsíce běžných výdajů. Plný počet jsou ${IDEAL_RESERVE} měsíce.` });
  } else missing.push('účet se zůstatkem');

  if (m.careful_income) {
    const fixed = f.recurring.reduce((a, r) => a + r.monthly, 0) / m.careful_income;
    parts.push({ id: 'fixed', label: 'Pravidelné závazky', max: 15, points: between(fixed, 0.7, 0.3, 15), text: `Pravidelné platby berou ${percent(fixed)} opatrně počítaného příjmu. Plný počet je do 30 %.` });
    const load = f.installments / m.careful_income;
    parts.push({
      id: 'debts',
      label: 'Splátky a dluhy',
      max: 10,
      points: f.debts.late > 0 ? 0 : between(load, 0.3, 0, 10),
      text: f.debts.late > 0 ? 'Máš závazek po splatnosti.' : f.debts.left === 0 ? 'Nemáš žádný zapsaný dluh.' : `Splátky berou ${percent(load)} příjmu.`,
    });
  }

  const max = parts.reduce((a, p) => a + p.max, 0);
  const known = whole.length >= MONTHS_FOR_SCORE && max >= 60;
  if (whole.length < MONTHS_FOR_SCORE) missing.unshift(`aspoň ${MONTHS_FOR_SCORE} celé měsíce záznamů`);
  return { total: known ? Math.round((parts.reduce((a, p) => a + p.points, 0) / max) * 100) : null, parts, missing };
}

export function scoreLabel(total: number): string {
  if (total >= 75) return 'Pevná situace';
  if (total >= 50) return 'V pořádku, je co zlepšit';
  if (total >= 30) return 'Napjatá situace';
  return 'Situace si říká o změnu';
}
