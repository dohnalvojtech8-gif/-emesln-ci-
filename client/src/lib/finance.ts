import type { HomeTile, Transaction } from '../api/finance';

type Row = Pick<Transaction, 'amount' | 'bucket' | 'status' | 'owner_id' | 'household_id'>;

/** Osobní pohled: vlastní záznamy a vlastní příspěvky. Společné faktury sem nepatří, jinak by se peníze počítaly dvakrát. */
export const isMine = (t: Row, userId: string) => t.owner_id === userId && (t.household_id === null || t.bucket === 'contribution');
export const isHousehold = (t: Row) => t.household_id !== null && t.bucket !== 'contribution';

const sum = (rows: Row[], pick: (t: Row) => number) => rows.reduce((a, t) => a + pick(t), 0);

export function mySummary(rows: Row[], userId: string) {
  const mine = rows.filter((t) => t.status === 'done' && isMine(t, userId));
  const income = sum(mine, (t) => (t.bucket === 'income' ? t.amount : 0));
  const expense = sum(mine, (t) => (t.bucket === 'expense' || t.bucket === 'contribution' ? t.amount : t.bucket === 'refund' ? -t.amount : 0));
  return { income, expense, balance: income - expense };
}

export function householdSummary(rows: Row[]) {
  const shared = rows.filter(isHousehold);
  return {
    paid: sum(shared, (t) => (t.status !== 'done' ? 0 : t.bucket === 'expense' ? t.amount : t.bucket === 'refund' ? -t.amount : 0)),
    waiting: sum(shared, (t) => (t.status === 'planned' && t.bucket === 'expense' ? t.amount : 0)),
  };
}

/** Patří kategorie do dlaždice? „Jiné“ bere vše, co nemá žádná jiná dlaždice. */
export const inTile = (tile: HomeTile, tiles: HomeTile[], categoryId: string | null) =>
  tile.is_rest ? !categoryId || !tiles.some((t) => !t.is_rest && t.category_ids.includes(categoryId)) : !!categoryId && tile.category_ids.includes(categoryId);
