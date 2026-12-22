import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { Range, Step } from '../lib/period';
import { unwrap } from './client';
import type { Transaction, TransactionStatus } from './finance';
import { supabase } from './supabase';

export type Scope = 'mine' | 'household';

export interface Totals {
  income: number;
  expense: number;
  refunds: number;
  planned_income: number;
  planned_expense: number;
  regular: number;
  incomes: number;
  expenses: number;
}
export interface SeriesPoint {
  day: string;
  income: number;
  expense: number;
  planned: number;
}
export interface CategorySum {
  /** null = bez kategorie */
  id: string | null;
  amount: number;
  count: number;
}
export interface Report {
  totals: Totals;
  before: Totals;
  series: SeriesPoint[];
  categories: CategorySum[];
  regular: { id: string; title: string; amount: number; count: number }[];
  shops: { shop: string; amount: number; count: number }[];
  members?: { user_id: string; share: number; paid: number }[];
  shares_due?: number;
}

/** Přehled spadá pod finance, živá změna kteréhokoli záznamu ho obnoví. */
const key = (...parts: unknown[]) => ['finance', 'report', ...parts] as const;

export const useReport = (scope: Scope, r: Range, step: Step, before: Range) =>
  useQuery({
    queryKey: key(scope, r.from, r.to, step, before.from, before.to),
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await unwrap(supabase.rpc('report', { p_scope: scope, p_from: r.from, p_to: r.to, p_step: step, p_before_from: before.from, p_before_to: before.to }))) as unknown as Report,
  });

export const useReportSeries = (scope: Scope, r: Range, step: Step) =>
  useQuery({
    queryKey: key('series', scope, r.from, r.to, step),
    placeholderData: keepPreviousData,
    queryFn: async () => (await unwrap(supabase.rpc('report_series', { p_scope: scope, p_from: r.from, p_to: r.to, p_step: step }))) as unknown as SeriesPoint[],
  });

export const useBalanceSeries = (r: Range, step: Step, enabled = true) =>
  useQuery({
    queryKey: key('balance', r.from, r.to, step),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: () => unwrap(supabase.rpc('balance_series', { p_from: r.from, p_to: r.to, p_step: step })),
  });

export interface MemberReport {
  totals: Totals;
  series: SeriesPoint[];
  categories: CategorySum[];
}
/** Osobní statistiky člena. null, když je se mnou nesdílí. */
export const useMemberReport = (member: string, r: Range, step: Step) =>
  useQuery({
    queryKey: key('member', member, r.from, r.to, step),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('member_report', { p_member: member, p_from: r.from, p_to: r.to, p_step: step });
      if (error) await unwrap(Promise.resolve({ data: null, error }));
      return data as unknown as MemberReport | null;
    },
  });

export interface RecordFilter {
  scope: Scope;
  range: Range;
  side?: 'income' | 'expense';
  status?: TransactionStatus;
  category?: string;
  regular?: boolean;
  recurring?: string;
  member?: string;
  refund?: boolean;
}
export interface RecordPage {
  count: number;
  income: number;
  expense: number;
  rows: Transaction[];
}
export const loadRecords = async (f: RecordFilter, offset: number, limit: number) =>
  (await unwrap(
    supabase.rpc('report_records', {
      p_scope: f.scope,
      p_from: f.range.from,
      p_to: f.range.to,
      p_side: f.side,
      p_status: f.status,
      p_category: f.category,
      p_regular: f.regular,
      p_recurring: f.recurring,
      p_member: f.member,
      p_refund: f.refund,
      p_offset: offset,
      p_limit: limit,
    }),
  )) as unknown as RecordPage;

const PAGE = 50;
export const useRecords = (f: RecordFilter) =>
  useInfiniteQuery({
    queryKey: key('records', f),
    initialPageParam: 0,
    queryFn: ({ pageParam }) => loadRecords(f, pageParam, PAGE),
    getNextPageParam: (last, _all, offset) => (offset + last.rows.length < last.count && last.rows.length ? offset + PAGE : undefined),
  });
