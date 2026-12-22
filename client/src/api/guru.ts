import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Range } from '../lib/period';
import { mustChange, unwrap } from './client';
import type { Tables, TablesInsert, TablesUpdate } from './database.types';
import { run } from './finance';
import type { Scope } from './reports';
import { supabase } from './supabase';

export type Stability = 'unknown' | 'stable' | 'varying' | 'irregular';

export interface GuruItem {
  id: string;
  title: string;
  due_on: string;
  amount: number;
  kind: 'bill' | 'share' | 'debt';
}
/** Rozklad peněz do příštího příjmu. Všechny částky počítá databáze. */
export interface GuruMoney {
  accounts: number;
  balance: number;
  savings: number;
  until: string;
  next_income: { day: string; amount: number; title: string } | null;
  upcoming: number;
  items: GuruItem[];
  /** Běžné výdaje na den; null = ještě není z čeho počítat. */
  daily: number | null;
  days: number | null;
  expected: number;
  reserve: number;
  own_reserve: boolean;
  goals: number;
  covered: number;
  /** Zůstatek bez plateb a běžných výdajů, ještě s rezervou. */
  ready: number;
  safe: number;
  stability: Stability;
  spread: number | null;
  whole_months: number;
  average_income: number | null;
  careful_income: number | null;
  month_expense: number;
  week_income: number;
}
export interface GuruMonth {
  month: string;
  whole: boolean;
  income: number;
  once: number;
  expense: number;
  regular: number;
  exceptional: number;
  common: number;
}
export interface GuruCategory {
  id: string | null;
  now: number;
  now_common: number;
  records: number;
  /** Průměr předchozích měsíců ke stejnému dni; null = žádný celý měsíc. */
  before: number | null;
  before_common: number | null;
  month_common: number | null;
  usual: number | null;
}
export interface GuruFacts {
  today: string;
  months: GuruMonth[];
  categories: GuruCategory[];
  recurring: { id: string; title: string; category_id: string | null; monthly: number; shared: boolean }[];
  unusual: { id: string; title: string; day: string; amount: number; category_id: string | null; usual: number; exceptional: boolean; marked: boolean }[];
  pace: { spent: number; planned: number; daily: number | null; days: number | null; left: number; rest: number; end: string };
}
export interface MyGuruFacts extends GuruFacts {
  money: GuruMoney;
  sources: { title: string; kind: 'regular' | 'repeated' | 'once'; records: number; months: number; total: number; last_on: string }[];
  small: { months: number; records: number | null; amount: number | null };
  debts: { left: number; late: number };
  installments: number;
}

const loadGuru = async (scope: Scope) => (await unwrap(supabase.rpc('guru', { p_scope: scope }))) as unknown;
export const useGuru = (enabled = true) => useQuery({ queryKey: ['guru', 'mine'], enabled, queryFn: async () => (await loadGuru('mine')) as MyGuruFacts });
export const useHouseholdGuru = (enabled = true) => useQuery({ queryKey: ['guru', 'household'], enabled, queryFn: async () => (await loadGuru('household')) as GuruFacts });

export interface PeriodPart {
  days: number;
  income: number;
  once: number;
  expense: number;
  regular: number;
  exceptional: number;
  common: number;
  waiting: number;
  records: number;
}
export interface Comparison {
  now: PeriodPart;
  before: PeriodPart;
  /** Sahají záznamy až na začátek staršího období? */
  enough: boolean;
}
export const useComparison = (now: Range, before: Range, enabled = true) =>
  useQuery({
    queryKey: ['guru', 'compare', now.from, now.to, before.from, before.to],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => (await unwrap(supabase.rpc('guru_compare', { p_from: now.from, p_to: now.to, p_before_from: before.from, p_before_to: before.to }))) as unknown as Comparison,
  });

// ───── Nastavení ─────

export const GURU_PARTS = [
  { id: 'income', label: 'Rozbor příjmů', text: 'Zdroje, stálost a slabší měsíce' },
  { id: 'spending', label: 'Rozbor výdajů', text: 'Kategorie a srovnání s tvou historií' },
  { id: 'overspending', label: 'Nadměrné utrácení', text: 'Upozorní, když jde kategorie nad obvyklou úroveň' },
  { id: 'unusual', label: 'Neobvyklé transakce', text: 'Upozorní na výdaj, který vybočuje' },
  { id: 'savings', label: 'Doporučení úspor', text: 'Konkrétní kroky s odhadem úspory' },
  { id: 'score', label: 'Finanční skóre', text: 'Orientační číslo 0 až 100 s vysvětlením' },
  { id: 'compare', label: 'Srovnání období', text: 'Skutečná úspora proti minulému období' },
  { id: 'monthly', label: 'Měsíční hodnocení', text: 'Shrnutí po skončení měsíce' },
  { id: 'goals', label: 'Osobní plán', text: 'Úkoly, které přijmeš nebo odmítneš' },
  { id: 'lessons', label: 'Lekce', text: 'Krátké lekce podle tvé situace' },
] as const;
export type GuruPart = (typeof GURU_PARTS)[number]['id'];
export type LessonState = 'read' | 'saved' | 'hidden';
export type GuruSettings = Omit<Tables<'guru_settings'>, 'lessons' | 'frequency'> & { lessons: Record<string, LessonState>; frequency: 'day' | 'week' | 'month' };

export const useGuruSettings = () =>
  useQuery({ queryKey: ['guru', 'settings'], queryFn: async () => (await unwrap(supabase.from('guru_settings').select('*').single())) as unknown as GuruSettings });
export const saveGuruSettings = (userId: string, patch: TablesUpdate<'guru_settings'>) => mustChange(supabase.from('guru_settings').update(patch).eq('user_id', userId).select('user_id'));
export const guruOn = (s: GuruSettings | undefined, part?: GuruPart) => !!s?.enabled && (!part || !s.disabled.includes(part));

// ───── Zařazení výdajů a osobní plán ─────

/** Řekne guru, jestli byl výdaj mimořádný. null = nechá to zase na něm. */
export const markExpense = (transactionId: string, exceptional: boolean | null) =>
  exceptional === null
    ? run(supabase.from('guru_marks').delete().eq('transaction_id', transactionId))
    : run(supabase.from('guru_marks').upsert({ transaction_id: transactionId, exceptional }, { onConflict: 'user_id,transaction_id' }));

export type TaskKind = 'limit' | 'small' | 'save' | 'repay' | 'check';
export type TaskStatus = 'active' | 'rejected' | 'cancelled' | 'done' | 'missed';
export type GuruTask = Omit<Tables<'guru_tasks'>, 'kind' | 'status'> & {
  kind: TaskKind;
  status: TaskStatus;
  /** Průběžný stav běžícího úkolu, u skončeného výsledek. */
  value: number | null;
};
export const useGuruPlan = (enabled = true) =>
  useQuery({ queryKey: ['guru', 'plan'], enabled, queryFn: async () => (await unwrap(supabase.rpc('guru_plan'))) as unknown as GuruTask[] });
export const addTask = (task: TablesInsert<'guru_tasks'>) => run(supabase.from('guru_tasks').insert(task));
export const changeTask = (id: string, patch: TablesUpdate<'guru_tasks'>) => mustChange(supabase.from('guru_tasks').update(patch).eq('id', id).select('id'));
