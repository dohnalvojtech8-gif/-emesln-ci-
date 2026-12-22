import type { Comparison } from '../api/guru';
import { formatMoney, roundMoney } from '../lib/money';

export interface Verdict {
  /** Rozdíl v běžných výdajích za stejně dlouhou dobu. Kladný = utrácíš méně. */
  saved: number;
  /** Dá se tomu číslu věřit? */
  reliable: boolean;
  /** Co je potřeba vzít v úvahu, aby nižší výdaje nevypadaly jako úspora. */
  notes: string[];
}

const MIN_RECORDS = 5;

/** Skutečná úspora: jen běžné výdaje. Pravidelné platby, mimořádné výdaje a příjmy se ukazují zvlášť. */
export function verdictOf({ now, before, enough }: Comparison): Verdict {
  const sameLength = roundMoney((before.common / before.days) * now.days);
  const saved = sameLength - now.common;
  const notes: string[] = [];
  const diff = (label: string, a: number, b: number) => {
    if (Math.abs(a - b) >= 10000) notes.push(`${label} o ${formatMoney(Math.abs(a - b))} ${a > b ? 'vyšší' : 'nižší'} než minule.`);
  };
  if (now.waiting > 0) notes.push(`Ještě není zaplaceno ${formatMoney(now.waiting)}, to úspora není.`);
  diff('Příjmy jsou', now.income, before.income);
  diff('Pravidelné platby jsou', now.regular, before.regular);
  diff('Mimořádné výdaje jsou', now.exceptional, before.exceptional);
  const left = now.income - now.expense;
  const leftBefore = before.income - before.expense;
  if (saved > 0 && left < leftBefore) notes.push(`I když běžné výdaje klesly, zůstalo ti o ${formatMoney(leftBefore - left)} méně.`);
  return { saved, reliable: enough && now.records >= MIN_RECORDS && before.records >= MIN_RECORDS, notes };
}
