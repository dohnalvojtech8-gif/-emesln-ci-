import { useQuery } from '@tanstack/react-query';
import { mustChange, unwrap } from './client';
import type { Tables } from './database.types';
import type { Sharing } from './finance';
import { filesOf, type FileItem } from './files';
import { supabase } from './supabase';

export type Goal = Tables<'goals'> & { saved: number };
export type GoalEntry = Tables<'goal_entries'>;
export interface GoalWithPhoto extends Goal {
  photo: FileItem | null;
}

export const useGoals = () =>
  useQuery({
    queryKey: ['goals'],
    queryFn: async (): Promise<GoalWithPhoto[]> => {
      const rows = (await unwrap(supabase.from('goal_status').select('*').order('created_at'))) as unknown as Goal[];
      const photos = await filesOf('goal', rows.map((g) => g.id));
      return rows.map((g) => ({ ...g, photo: photos.filter((p) => p.entity_id === g.id).at(-1) ?? null }));
    },
  });

export const useGoalEntries = (goalId: string) =>
  useQuery({
    queryKey: ['goals', goalId, 'entries'],
    queryFn: () => unwrap(supabase.from('goal_entries').select('*').eq('goal_id', goalId).order('day', { ascending: false }).order('created_at', { ascending: false }).limit(200)),
  });

export interface GoalInput {
  title: string;
  note: string;
  target: number;
  deadline: string | null;
  /** Domácnost u společného cíle, u osobního null. */
  householdId: string | null;
  sharing: Sharing;
}
export async function saveGoal(g: GoalInput, id?: string): Promise<string> {
  const row = {
    title: g.title.trim(),
    note: g.note.trim(),
    target: g.target,
    deadline: g.deadline,
    visibility: g.sharing.visibility,
    allowed_user_ids: g.sharing.visibility === 'selected' ? g.sharing.allowed : [],
  };
  if (id) {
    await mustChange(supabase.from('goals').update(row).eq('id', id).select('id'));
    return id;
  }
  return (await unwrap(supabase.from('goals').insert({ ...row, household_id: g.householdId }).select('id').single())).id;
}
export const setGoalStatus = (id: string, status: 'active' | 'done' | 'cancelled') => mustChange(supabase.from('goals').update({ status }).eq('id', id).select('id'));
export const addGoalEntry = (goalId: string, amount: number, day: string, note: string) =>
  unwrap(supabase.from('goal_entries').insert({ goal_id: goalId, amount, day, note: note.trim() }).select('id'));
export const cancelGoalEntry = (id: string) => mustChange(supabase.from('goal_entries').update({ cancelled: true }).eq('id', id).select('id'));
