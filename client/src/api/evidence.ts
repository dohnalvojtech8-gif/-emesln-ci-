import { useQuery } from '@tanstack/react-query';
import { all, mustChange, unwrap } from './client';
import type { Tables, TablesUpdate } from './database.types';
import { filesOf, isImage, type FileItem } from './files';
import type { Sharing } from './finance';
import { supabase } from './supabase';

export type Item = Tables<'items'>;
export type Repair = Tables<'repairs'>;
export type WithPhoto<T> = T & { photo: FileItem | null };

export const ITEM_CATEGORIES = { furniture: 'Nábytek', electronics: 'Elektronika', appliances: 'Spotřebiče', tools: 'Nářadí', equipment: 'Vybavení', vehicles: 'Vozidla', other: 'Ostatní' } as const;
export type ItemCategory = keyof typeof ITEM_CATEGORIES;
export const CONDITIONS = { new: 'Nové', good: 'Dobrý stav', worn: 'Opotřebené', broken: 'Rozbité' } as const;
export type Condition = keyof typeof CONDITIONS;
export const REPAIR_STATES = { planned: 'Naplánováno', working: 'Opravuje se', done: 'Hotovo', cancelled: 'Zrušeno' } as const;
export type RepairState = keyof typeof REPAIR_STATES;

/** Česká abeceda a čísla podle hodnoty, tedy Židle 2 před Židlí 10. */
const byTitle = new Intl.Collator('cs', { numeric: true });
const firstPhoto = (files: FileItem[], id: string) => files.find((f) => f.entity_id === id && isImage(f)) ?? null;

export const useItems = () =>
  useQuery({
    queryKey: ['items'],
    queryFn: async (): Promise<WithPhoto<Item>[]> => {
      const rows = await all((a, b) => supabase.from('items').select('*').order('title').order('id').range(a, b));
      const files = await filesOf('item', rows.map((r) => r.id));
      return rows.map((r) => ({ ...r, photo: firstPhoto(files, r.id) })).sort((a, b) => byTitle.compare(a.title, b.title));
    },
  });
export const useRepairs = () =>
  useQuery({
    queryKey: ['repairs'],
    queryFn: async (): Promise<WithPhoto<Repair>[]> => {
      const rows = await all((a, b) => supabase.from('repairs').select('*').order('created_at', { ascending: false }).order('id').range(a, b));
      const files = await filesOf('repair', rows.map((r) => r.id));
      return rows.map((r) => ({ ...r, photo: firstPhoto(files, r.id) }));
    },
  });

const sharing = (s: Sharing) => ({ visibility: s.visibility, allowed_user_ids: s.visibility === 'selected' ? s.allowed : [] });

export interface ItemInput {
  title: string;
  category: ItemCategory;
  price: number | null;
  boughtOn: string | null;
  estimatedValue: number | null;
  condition: Condition;
  place: string;
  note: string;
  householdId: string | null;
  sharing: Sharing;
}
export async function saveItem(i: ItemInput, id?: string): Promise<string> {
  const row = {
    title: i.title.trim(),
    category: i.category,
    price: i.price,
    bought_on: i.boughtOn,
    estimated_value: i.estimatedValue,
    condition: i.condition,
    place: i.place.trim(),
    note: i.note.trim(),
    ...sharing(i.sharing),
  };
  if (id) {
    await mustChange(supabase.from('items').update(row).eq('id', id).select('id'));
    return id;
  }
  return (await unwrap(supabase.from('items').insert({ ...row, household_id: i.householdId }).select('id').single())).id;
}
/** Prodej, vyřazení, nebo návrat mezi vlastněné věci. */
export const retireItem = (id: string, status: 'owned' | 'sold' | 'discarded', day: string | null, soldPrice: number | null) =>
  mustChange(supabase.from('items').update({ status, gone_on: status === 'owned' ? null : day, sold_price: status === 'sold' ? soldPrice : null }).eq('id', id).select('id'));

export interface RepairInput {
  title: string;
  note: string;
  place: string;
  material: string;
  state: RepairState;
  plannedOn: string | null;
  doneOn: string | null;
  responsibleId: string | null;
  cost: number | null;
  itemId: string | null;
  householdId: string | null;
  sharing: Sharing;
}
export async function saveRepair(r: RepairInput, id?: string): Promise<string> {
  const row = {
    title: r.title.trim(),
    note: r.note.trim(),
    place: r.place.trim(),
    material: r.material.trim(),
    status: r.state,
    planned_on: r.plannedOn,
    done_on: r.state === 'done' ? r.doneOn : null,
    responsible_id: r.responsibleId,
    cost: r.cost,
    item_id: r.itemId,
    ...sharing(r.sharing),
  };
  if (id) {
    await mustChange(supabase.from('repairs').update(row).eq('id', id).select('id'));
    return id;
  }
  return (await unwrap(supabase.from('repairs').insert({ ...row, household_id: r.householdId }).select('id').single())).id;
}
export const patchRepair = (id: string, patch: TablesUpdate<'repairs'>) => mustChange(supabase.from('repairs').update(patch).eq('id', id).select('id'));
