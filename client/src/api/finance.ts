import { useQuery } from '@tanstack/react-query';
import { addDays, todayISO } from '../lib/dates';
import { mustChange, toApiError, unwrap } from './client';
import type { Database, Enums, Tables } from './database.types';
import { supabase } from './supabase';
import type { Visibility } from './types';

/** Finanční moduly používají řádky databáze přímo, typy se generují ze schématu. */
export type Transaction = Tables<'transactions'>;
export type TransactionType = Enums<'transaction_type'>;
export type TransactionStatus = Enums<'transaction_status'>;
export type Category = Tables<'categories'>;
export type Account = Tables<'accounts'>;
export type Recurring = Tables<'recurring_payments'>;
export type HomeTile = Tables<'home_tiles'>;
export type TileSum = Database['public']['Functions']['tile_summary']['Returns'][number];
export type RepeatUnit = 'day' | 'week' | 'month' | 'year';
export type ShareState = 'unpaid' | 'partial' | 'paid' | 'overdue' | 'cancelled';

export interface Share {
  user_id: string;
  amount: number;
}
export interface ShareStatus extends Share {
  transaction_id: string;
  paid: number;
  title: string;
  category_id: string | null;
  due_on: string | null;
  period: string;
  paid_by: string | null;
  bill_status: TransactionStatus;
  status: ShareState;
}
export interface Sharing {
  visibility: Visibility;
  allowed: string[];
}

export const TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Příjem',
  expense: 'Výdaj',
  payment: 'Platba',
  contribution: 'Příspěvek',
  refund: 'Vratka',
  loan: 'Půjčka (dlužím)',
  installment: 'Splátka',
  receivable: 'Půjčka (dluží mi)',
  liability: 'Závazek',
  transfer: 'Převod mezi účty',
  purchase: 'Nákup',
  sale: 'Prodej',
  other: 'Ostatní',
};
export const SHARE_LABELS: Record<ShareState, string> = {
  unpaid: 'Nezaplaceno',
  partial: 'Částečně',
  paid: 'Zaplaceno',
  overdue: 'Po splatnosti',
  cancelled: 'Zrušeno',
};
export const ACCOUNT_LABELS: Record<string, string> = { bank: 'Bankovní účet', cash: 'Hotovost', savings: 'Spoření', other: 'Jiný účet' };

/** Mění záznam skutečnost peněz? Znaménko podle toho, jestli přibyly, nebo ubyly. */
export const signed = (t: Pick<Transaction, 'amount' | 'direction'>) => t.amount * t.direction;

/** Spustí funkci databáze, která nic nevrací. */
export const run = async (query: PromiseLike<{ error: { message: string; code?: string } | null; status: number }>) => {
  const { error, status } = await query;
  if (error) throw toApiError(error, status);
};
const PAGE = 1000;
/** Načte všechny řádky po stránkách, aby součty nikdy nepočítaly jen část dat. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null; status: number }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const part = await unwrap(page(rows.length, rows.length + PAGE - 1));
    rows.push(...part);
    if (part.length < PAGE) return rows;
  }
}

// ───────────── Čtení ─────────────

const key = (...parts: unknown[]) => ['finance', ...parts] as const;

export const useCategories = () =>
  useQuery({
    queryKey: key('categories'),
    staleTime: 60_000,
    queryFn: () => unwrap(supabase.from('categories').select('*').order('position').order('name')),
  });

export const useAccounts = () =>
  useQuery({
    queryKey: key('accounts'),
    queryFn: async () => {
      const [accounts, balances] = await Promise.all([
        unwrap(supabase.from('accounts').select('*').eq('archived', false).order('created_at')),
        unwrap(supabase.rpc('account_balances')),
      ]);
      const byId = new Map(balances.map((b) => [b.account_id, b.balance]));
      return accounts.map((a) => ({ ...a, balance: byId.get(a.id) ?? a.opening_balance }));
    },
  });

/** Všechny záznamy, které patří do daného měsíce. */
export const useMonthTransactions = (from: string, to: string) =>
  useQuery({
    queryKey: key('month', from),
    queryFn: () =>
      all((a, b) =>
        supabase.from('transactions').select('*').gte('period', from).lt('period', to).order('day', { ascending: false }).order('created_at', { ascending: false }).order('id').range(a, b),
      ),
  });

/** Naplánované platby na příštích 45 dní a všechny, které už měly být zaplacené. */
export const useUpcoming = () => {
  const until = addDays(todayISO(), 45);
  return useQuery({
    queryKey: key('upcoming', until),
    queryFn: () => all((a, b) => supabase.from('transactions').select('*').eq('status', 'planned').lte('due_on', until).order('due_on').order('id').range(a, b)),
  });
};

export const useTransaction = (id: string) =>
  useQuery({
    queryKey: key('transaction', id),
    queryFn: async () => {
      const [transaction, shares, children] = await Promise.all([
        unwrap(supabase.from('transactions').select('*').eq('id', id).maybeSingle()),
        unwrap(supabase.from('share_status').select('*').eq('transaction_id', id)),
        unwrap(supabase.from('transactions').select('*').eq('parent_id', id).order('created_at')),
      ]);
      return { transaction, shares: shares as unknown as ShareStatus[], children };
    },
  });

/** Moje nezaplacené podíly, nejbližší splatnost první. */
export const useMyShares = (userId: string) =>
  useQuery({
    queryKey: key('shares', userId),
    queryFn: async () =>
      (await unwrap(
        supabase.from('share_status').select('*').eq('user_id', userId).in('status', ['unpaid', 'partial', 'overdue']).order('due_on', { nullsFirst: true }).order('transaction_id'),
      )) as unknown as ShareStatus[],
  });

export interface OpenBill {
  id: string;
  title: string;
  amount: number;
  collected: number;
  category_id: string | null;
  due_on: string | null;
  paid_by: string | null;
  planned: boolean;
}
/** Společné platby, které ještě nikdo neuhradil nebo na ně někdo nepřispěl. */
export const useOpenBills = () =>
  useQuery({
    queryKey: key('open-bills'),
    queryFn: async (): Promise<OpenBill[]> => {
      const open = await unwrap(supabase.from('share_status').select('transaction_id').or('bill_status.eq.planned,status.in.(unpaid,partial,overdue)').neq('status', 'cancelled'));
      const ids = [...new Set(open.map((o) => o.transaction_id))];
      if (!ids.length) return [];
      const shares = (await unwrap(supabase.from('share_status').select('*').in('transaction_id', ids))) as unknown as ShareStatus[];
      const bills = new Map<string, OpenBill>();
      for (const s of shares) {
        const bill = bills.get(s.transaction_id) ?? { id: s.transaction_id, title: s.title, amount: 0, collected: 0, category_id: s.category_id, due_on: s.due_on, paid_by: s.paid_by, planned: s.bill_status === 'planned' };
        bill.amount += s.amount;
        bill.collected += Math.min(s.paid, s.amount);
        bills.set(s.transaction_id, bill);
      }
      return [...bills.values()].sort((a, b) => (a.due_on ?? '').localeCompare(b.due_on ?? '') || a.title.localeCompare(b.title, 'cs'));
    },
  });

export const useHomeTiles = (month: string) =>
  useQuery({
    queryKey: key('tiles', month),
    queryFn: async () => {
      const [tiles, sums] = await Promise.all([
        unwrap(supabase.from('home_tiles').select('*').order('position').order('created_at')),
        unwrap(supabase.rpc('tile_summary', { p_month: month })),
      ]);
      const byId = new Map(sums.map((s) => [s.tile_id, s]));
      return tiles.map((t) => ({ ...t, sum: byId.get(t.id) ?? { tile_id: t.id, paid: 0, waiting: 0, plan: 0, records: 0 } }));
    },
  });

export const useShareSummary = (month: string) =>
  useQuery({ queryKey: key('share-summary', month), queryFn: () => unwrap(supabase.rpc('share_summary', { p_month: month })) });
export const useSettlement = () => useQuery({ queryKey: key('settlement'), queryFn: () => unwrap(supabase.rpc('settlement')) });

export const useDebts = () =>
  useQuery({ queryKey: key('debts'), queryFn: () => unwrap(supabase.from('debt_status').select('*').order('due_on', { nullsFirst: false }).order('id')) });

export interface Vote {
  payment_id: string;
  round: number;
  user_id: string;
  decision: 'approved' | 'rejected' | 'change';
  note: string;
  at: string;
}
export const useRecurring = () =>
  useQuery({
    queryKey: key('recurring'),
    queryFn: async () => {
      const [payments, votes] = await Promise.all([
        unwrap(supabase.from('recurring_payments').select('*').order('title').order('id')),
        unwrap(supabase.from('recurring_votes').select('*').order('at')),
      ]);
      return payments.map((p) => ({ ...p, votes: (votes as Vote[]).filter((v) => v.payment_id === p.id) }));
    },
  });
export type RecurringWithVotes = NonNullable<ReturnType<typeof useRecurring>['data']>[number];

export interface RecurringTerms {
  title: string;
  note: string;
  amount: number;
  category_id: string | null;
  unit: RepeatUnit;
  every: number;
  start_on: string;
  end_on: string | null;
  shares: Share[];
  visibility: Visibility;
  allowed_user_ids: string[];
  proposed_by?: string;
}
export const sharesOf = (p: Pick<Recurring, 'shares'>) => p.shares as unknown as Share[];
/** Podmínky, o kterých se právě hlasuje: návrh změny, nebo celá nová platba. */
export const pendingTerms = (p: Recurring): RecurringTerms | null =>
  p.proposal ? (p.proposal as unknown as RecurringTerms) : p.status === 'proposed' ? { ...p, unit: p.unit as RepeatUnit, shares: sharesOf(p), proposed_by: p.owner_id ?? undefined } : null;
/** Čeká platba na rozhodnutí tohoto člena? */
export function awaitsVote(p: RecurringWithVotes, userId: string): boolean {
  const terms = pendingTerms(p);
  return !!terms && terms.shares.some((s) => s.user_id === userId) && !p.votes.some((v) => v.round === p.round && v.user_id === userId);
}

// ───────────── Zápis ─────────────

const sharingColumns = (s: Sharing) => ({ visibility: s.visibility, allowed_user_ids: s.visibility === 'selected' ? s.allowed : [] });

export interface PersonalInput {
  type: TransactionType;
  title: string;
  amount: number;
  /** Den provedení, nebo splatnost u plánovaného záznamu. */
  day: string;
  done: boolean;
  categoryId: string | null;
  accountId: string | null;
  toAccountId?: string | null;
  parentId?: string | null;
  direction?: number;
  dueOn?: string | null;
  note: string;
  counterparty: string;
  sharing: Sharing;
}

/** Uloží osobní záznam a vrátí jeho id. */
export async function savePersonal(input: PersonalInput, id?: string): Promise<string> {
  const row = {
    status: input.done ? ('done' as const) : ('planned' as const),
    title: input.title.trim(),
    amount: input.amount,
    occurred_on: input.done ? input.day : null,
    due_on: input.done ? (input.dueOn ?? null) : input.day,
    category_id: input.categoryId,
    account_id: input.accountId,
    to_account_id: input.toAccountId ?? null,
    note: input.note.trim(),
    counterparty: input.counterparty.trim(),
    ...sharingColumns(input.sharing),
  };
  if (id) {
    await mustChange(supabase.from('transactions').update(row).eq('id', id).select('id'));
    return id;
  }
  return (await unwrap(supabase.from('transactions').insert({ ...row, type: input.type, parent_id: input.parentId ?? null, direction: input.direction ?? 0 }).select('id').single())).id;
}

/** Zaplacení osobní plánované platby. */
export const payPersonal = (id: string, day: string, accountId: string | null) =>
  mustChange(supabase.from('transactions').update({ status: 'done', occurred_on: day, account_id: accountId }).eq('id', id).select('id'));

export interface SharedInput {
  type: 'expense' | 'payment' | 'purchase';
  title: string;
  amount: number;
  shares: Share[];
  dueOn: string | null;
  paidOn: string | null;
  categoryId: string | null;
  accountId: string | null;
  note: string;
  counterparty: string;
  sharing: Sharing;
}
export const saveShared = (i: SharedInput, id?: string): Promise<string> =>
  unwrap(
    supabase.rpc('save_shared_expense', {
      p_title: i.title,
      p_amount: i.amount,
      p_shares: i.shares as unknown as never,
      p_due_on: i.dueOn ?? undefined,
      p_paid_on: i.paidOn ?? undefined,
      p_category: i.categoryId ?? undefined,
      p_note: i.note,
      p_counterparty: i.counterparty,
      p_visibility: i.sharing.visibility,
      p_allowed: i.sharing.visibility === 'selected' ? i.sharing.allowed : [],
      p_account: i.accountId ?? undefined,
      p_type: i.type,
      p_id: id,
    }),
  );

export const payShared = (id: string, day: string, accountId: string | null, coverOwn: boolean) =>
  run(supabase.rpc('pay_shared_expense', { p_id: id, p_paid_on: day, p_account: accountId ?? undefined, p_cover_own_share: coverOwn }));
export const unpayShared = (id: string) => run(supabase.rpc('unpay_shared_expense', { p_id: id }));
export const contribute = (id: string, amount: number, day: string, userId: string, accountId: string | null) =>
  run(supabase.rpc('add_contribution', { p_id: id, p_amount: amount, p_on: day, p_user: userId, p_account: accountId ?? undefined }));
export const refundShared = (id: string, amount: number, day: string, note: string, accountId: string | null) =>
  run(supabase.rpc('refund_shared_expense', { p_id: id, p_amount: amount, p_on: day, p_note: note, p_account: accountId ?? undefined }));
export const cancelTransaction = (id: string, reason: string) => run(supabase.rpc('cancel_transaction', { p_id: id, p_reason: reason }));

export interface RecurringInput {
  type: 'expense' | 'income';
  title: string;
  amount: number;
  categoryId: string | null;
  accountId: string | null;
  unit: RepeatUnit;
  every: number;
  startOn: string;
  endOn: string | null;
  note: string;
  sharing: Sharing;
}
export async function saveRecurring(i: RecurringInput, id?: string): Promise<void> {
  const row = {
    title: i.title.trim(),
    amount: i.amount,
    category_id: i.categoryId,
    account_id: i.accountId,
    unit: i.unit,
    every: i.every,
    start_on: i.startOn,
    end_on: i.endOn,
    note: i.note.trim(),
    ...sharingColumns(i.sharing),
  };
  if (id) return mustChange(supabase.from('recurring_payments').update(row).eq('id', id).select('id'));
  await run(supabase.from('recurring_payments').insert({ ...row, type: i.type }));
}
export const proposeRecurring = (i: RecurringInput, shares: Share[], id?: string) =>
  run(
    supabase.rpc('propose_recurring', {
      p_title: i.title,
      p_amount: i.amount,
      p_shares: shares as unknown as never,
      p_start_on: i.startOn,
      p_unit: i.unit,
      p_every: i.every,
      p_end_on: i.endOn ?? undefined,
      p_category: i.categoryId ?? undefined,
      p_note: i.note,
      p_visibility: i.sharing.visibility,
      p_allowed: i.sharing.visibility === 'selected' ? i.sharing.allowed : [],
      p_id: id,
    }),
  );
export const voteRecurring = (id: string, decision: Vote['decision'], note = '') => run(supabase.rpc('vote_recurring', { p_id: id, p_decision: decision, p_note: note }));
export const setRecurringStatus = (id: string, status: 'active' | 'paused' | 'ended') => run(supabase.rpc('set_recurring_status', { p_id: id, p_status: status }));

/** Připraví plánované platby na nejbližší týdny. Opakované volání nic nezdvojí. */
export const ensurePlanned = () => run(supabase.rpc('ensure_planned'));

export async function saveAccount(a: { name: string; kind: string; openingBalance: number; sharing: Sharing }, id?: string): Promise<void> {
  const row = { name: a.name.trim(), kind: a.kind, opening_balance: a.openingBalance, ...sharingColumns(a.sharing) };
  if (id) return mustChange(supabase.from('accounts').update(row).eq('id', id).select('id'));
  await run(supabase.from('accounts').insert(row));
}
export const archiveAccount = (id: string) => mustChange(supabase.from('accounts').update({ archived: true }).eq('id', id).select('id'));

export const createCategory = (c: { name: string; kind: string; icon: string; ownerId?: string; householdId?: string }) =>
  unwrap(supabase.from('categories').insert({ name: c.name.trim(), kind: c.kind, icon: c.icon, owner_id: c.ownerId, household_id: c.householdId }).select('*').single());
export const updateCategory = (id: string, patch: { name?: string; icon?: string; archived?: boolean }) =>
  mustChange(supabase.from('categories').update(patch).eq('id', id).select('id'));

export interface TileInput {
  name: string;
  icon: string;
  color: string;
  category_ids: string[];
  monthly_plan: number | null;
  position: number;
}
export async function saveTile(householdId: string, tile: TileInput, id?: string): Promise<void> {
  if (id) return mustChange(supabase.from('home_tiles').update(tile).eq('id', id).select('id'));
  await run(supabase.from('home_tiles').insert({ ...tile, household_id: householdId }));
}
export const deleteTile = (id: string) => mustChange(supabase.from('home_tiles').delete().eq('id', id).select('id'));
