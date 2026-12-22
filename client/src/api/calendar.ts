import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { layerOf } from '../lib/calendar';
import { useCurrentUser } from '../auth/AuthContext';
import { all, mustChange, unwrap } from './client';
import type { Json, Tables, TablesInsert } from './database.types';
import type { Sharing } from './finance';
import { supabase } from './supabase';
import type { Visibility } from './types';

export type CalendarEvent = Tables<'events'>;
export type EventKind = 'event' | 'payment' | 'installment' | 'payday' | 'plan' | 'shopping' | 'repair' | 'deadline';
export type SeriesScope = 'one' | 'following' | 'future';

/** Jedna položka kalendáře: událost, platba, cíl nebo konec platnosti dokumentu. */
export interface CalendarItem {
  source: 'event' | 'transaction' | 'recurring' | 'goal' | 'file' | 'repair';
  id: string;
  day: string;
  end_day: string;
  start_time: string | null;
  end_time: string | null;
  title: string;
  kind: EventKind;
  amount: number | null;
  done: boolean;
  repeats: boolean;
  owner_id: string | null;
  visibility: Visibility;
}

export const itemLink = (i: CalendarItem) =>
  ({ event: `/kalendar/${i.id}?den=${i.day}`, transaction: `/finance/zaznam/${i.id}`, recurring: `/finance/pravidelne/${i.id}`, goal: `/cile/${i.id}`, file: `/evidence/dokumenty/${i.id}`, repair: `/evidence/opravy/${i.id}` })[i.source];

/** Položky v daném období bez zdrojů, které si uživatel v kalendáři vypnul. */
export function useCalendar(from: string, to: string) {
  const hidden = useCurrentUser().settings.calendarHidden;
  return useQuery({
    queryKey: ['calendar', from, to],
    placeholderData: keepPreviousData,
    queryFn: async () => (await all((a, b) => supabase.rpc('calendar_items', { p_from: from, p_to: to }).order('day').order('source').order('id').range(a, b))) as unknown as CalendarItem[],
    select: (items) => items.filter((i) => !hidden.includes(layerOf(i))),
  });
}

export const useEvent = (id: string) =>
  useQuery({ queryKey: ['event', id], queryFn: () => unwrap(supabase.from('events').select('*').eq('id', id).maybeSingle()) });

export interface EventInput {
  title: string;
  note: string;
  place: string;
  kind: EventKind;
  startsOn: string;
  startTime: string | null;
  endsOn: string;
  endTime: string | null;
  responsibleId: string | null;
  participantIds: string[];
  amount: number | null;
  remind: number[];
  unit: string | null;
  every: number;
  until: string | null;
  sharing: Sharing;
}
const toRow = (e: EventInput): TablesInsert<'events'> => ({
  title: e.title.trim(),
  note: e.note.trim(),
  place: e.place.trim(),
  kind: e.kind,
  starts_on: e.startsOn,
  start_time: e.startTime,
  ends_on: e.endsOn,
  end_time: e.endTime,
  responsible_id: e.responsibleId,
  participant_ids: e.participantIds,
  amount: e.amount,
  remind: e.remind,
  unit: e.unit,
  every: e.every,
  until: e.until,
  visibility: e.sharing.visibility,
  allowed_user_ids: e.sharing.visibility === 'selected' ? e.sharing.allowed : [],
});

export async function saveEvent(e: EventInput, id?: string): Promise<void> {
  if (id) await mustChange(supabase.from('events').update(toRow(e)).eq('id', id).select('id'));
  else await unwrap(supabase.from('events').insert(toRow(e)).select('id'));
}
/** Změní, nebo bez `event` zruší jeden termín, tento a další, nebo celou budoucí sérii. Vrací událost, která teď platí. */
export const changeSeries = (id: string, day: string, scope: SeriesScope, event: EventInput | null): Promise<string> =>
  unwrap(supabase.rpc('change_event', { p_id: id, p_day: day, p_scope: scope, p_event: (event && toRow(event)) as Json }));
export const cancelEvent = (id: string) => mustChange(supabase.from('events').update({ cancelled: true }).eq('id', id).select('id'));
