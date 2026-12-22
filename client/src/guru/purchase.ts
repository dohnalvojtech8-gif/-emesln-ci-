import type { GuruItem, GuruMoney } from '../api/guru';

export interface PurchaseCheck {
  level: 'ok' | 'reserve' | 'risk';
  /** Bezpečně volné peníze po nákupu, může být i záporné. */
  safeAfter: number;
  /** O kolik se sáhne do rezervy. */
  fromReserve: number;
  /** Platby, na které by podle pořadí splatnosti nezbylo. */
  uncovered: GuruItem[];
  /** Kolik by chybělo na platby a běžné výdaje. */
  short: number;
  /** Za kolik měsíců se částka vrátí z toho, co obvykle zbývá; null = nezbývá nic. */
  monthsToRecover: number | null;
}

/** Co nákup udělá s penězi do příštího příjmu. Nic nezakazuje, jen ukazuje důsledky. */
export function checkPurchase(m: GuruMoney, amount: number): PurchaseCheck {
  const readyAfter = m.ready - amount;
  const safeAfter = m.safe - amount;
  let left = m.balance - amount;
  const uncovered: GuruItem[] = [];
  for (const item of m.items) {
    if (left >= item.amount) left -= item.amount;
    else uncovered.push(item);
  }
  const surplus = (m.careful_income ?? 0) - m.month_expense;
  return {
    level: safeAfter >= 0 ? 'ok' : readyAfter >= 0 ? 'reserve' : 'risk',
    safeAfter,
    fromReserve: readyAfter >= 0 ? Math.max(0, Math.min(amount, -safeAfter)) : 0,
    uncovered,
    short: Math.max(0, -readyAfter),
    monthsToRecover: surplus > 0 ? Math.max(1, Math.ceil(amount / surplus)) : null,
  };
}
