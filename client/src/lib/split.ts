import type { Share } from '../api/finance';
import { formatMoney, parseMoney, splitByWeight, toInput } from './money';

export type SplitMode = 'equal' | 'percent' | 'manual';

export interface SplitState {
  mode: SplitMode;
  /** Kdo se podílí. */
  members: string[];
  /** Zadané hodnoty: procenta nebo částky podle režimu. */
  values: Record<string, string>;
}

export const equalSplit = (members: string[]): SplitState => ({ mode: 'equal', members, values: {} });

/** Uložené rozdělení zpět do formuláře. */
export function splitFromShares(shares: Share[], total: number): SplitState {
  // Vyšší podíl první: při dělení beze zbytku dostane korunu navíc zase ten samý člen.
  const sorted = [...shares].sort((a, b) => b.amount - a.amount);
  const members = sorted.map((s) => s.user_id);
  const equal = splitByWeight(total, members.map(() => 1));
  if (sorted.every((s, i) => s.amount === equal[i])) return equalSplit(members);
  return { mode: 'manual', members, values: Object.fromEntries(shares.map((s) => [s.user_id, toInput(s.amount)])) };
}

const parsePercent = (v: string) => {
  const n = Number(v.trim().replace(',', '.') || '0');
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
};

/** Spočítá podíly. Když ještě nesedí, vrátí místo nich vysvětlení. */
export function resolveSplit(state: SplitState, total: number): { shares: Share[]; error: string | null } {
  const { mode, members, values } = state;
  const fail = (error: string) => ({ shares: [], error });
  if (!members.length) return fail('Vyber, kdo se podílí.');
  let amounts: number[];
  if (mode === 'equal') {
    amounts = splitByWeight(total, members.map(() => 1));
  } else if (mode === 'percent') {
    const percents = members.map((id) => parsePercent(values[id] ?? ''));
    if (percents.some((p) => p === null)) return fail('Procenta zadej jako číslo od 0 do 100.');
    const sum = Math.round(percents.reduce<number>((a, p) => a + p!, 0) * 100) / 100;
    if (sum !== 100) return fail(sum < 100 ? `Zbývá rozdělit ${String(100 - sum).replace('.', ',')} %.` : `Procenta dávají dohromady ${String(sum).replace('.', ',')} %, má to být 100 %.`);
    amounts = splitByWeight(total, percents as number[]);
  } else {
    const parsed = members.map((id) => (values[id]?.trim() ? parseMoney(values[id]) : 0));
    if (parsed.some((p) => p === null)) return fail('Některá částka není platné číslo.');
    amounts = parsed as number[];
    const rest = total - amounts.reduce((a, b) => a + b, 0);
    if (rest !== 0) return fail(rest > 0 ? `Zbývá rozdělit ${formatMoney(rest)}.` : `Podíly jsou o ${formatMoney(-rest)} vyšší než částka.`);
  }
  return { shares: members.map((user_id, i) => ({ user_id, amount: amounts[i]! })).filter((s) => s.amount > 0), error: null };
}

/** Kolik zbývá na daného člena, když ostatní částky zůstanou. */
export function restFor(state: SplitState, id: string, total: number): number {
  const others = state.members.filter((m) => m !== id).reduce((a, m) => a + (parseMoney(state.values[m] ?? '') ?? 0), 0);
  return Math.max(0, total - others);
}
