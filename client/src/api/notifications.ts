import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { mustChange, toApiError, unwrap } from './client';
import type { Tables, TablesUpdate } from './database.types';
import { run } from './finance';
import { supabase } from './supabase';

export type Notification = Tables<'notifications'>;
export type NotificationSettings = Tables<'notification_settings'>;

/** Druhy upozornění, které si uživatel může vypnout. */
export const NOTIFICATION_TYPES = [
  { id: 'chat', label: 'Zprávy', text: 'Nová zpráva v chatu, jednu konverzaci ztlumíš přímo v ní' },
  { id: 'due', label: 'Blížící se platby', text: 'Splatnosti, výplaty a konce záruk' },
  { id: 'share', label: 'Podíly a příspěvky', text: 'Nový podíl, příspěvek ostatních, platba po splatnosti' },
  { id: 'event', label: 'Události', text: 'Připomínky a změny událostí, kterých se účastníš' },
  { id: 'change', label: 'Změny záznamů', text: 'Někdo upraví nebo stornuje platbu, na které se podílíš' },
  { id: 'proposal', label: 'Návrhy ke schválení', text: 'Nová společná pravidelná platba' },
  { id: 'decision', label: 'Rozhodnutí', text: 'Schválení a zamítnutí tvých návrhů' },
  { id: 'member', label: 'Členové', text: 'Nový člen domácnosti' },
  { id: 'repair', label: 'Opravy', text: 'Opravy, které máš na starosti, a jejich dokončení' },
  { id: 'goal', label: 'Finanční cíle', text: 'Splněný cíl a blížící se termín' },
  { id: 'guru', label: 'Finanční guru', text: 'Souhrn, neobvyklý výdaj, hodnocení měsíce' },
] as const;

const PAGE = 30;
export const useNotifications = (pages = 1) =>
  useQuery({
    queryKey: ['notifications', pages],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await supabase.from('notifications').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(0, pages * PAGE - 1);
      const items = await unwrap(Promise.resolve(res));
      return { items, total: res.count ?? items.length };
    },
  });

export const useUnreadCount = () =>
  useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: async () => {
      const { count, error, status } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
      if (error) throw toApiError(error, status);
      return count ?? 0;
    },
  });

/** Označí jako přečtené zadané upozornění, nebo všechna. */
export const markRead = (id?: string) => {
  const query = supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  return run(id ? query.eq('id', id) : query);
};

export const useNotificationSettings = () =>
  useQuery({ queryKey: ['notification-settings'], queryFn: () => unwrap(supabase.from('notification_settings').select('*').single()) });
export const saveNotificationSettings = (userId: string, patch: TablesUpdate<'notification_settings'>) =>
  mustChange(supabase.from('notification_settings').update(patch).eq('user_id', userId).select('user_id'));

/** Připraví připomínky, na které právě přišel čas. */
export const ensureReminders = () => run(supabase.rpc('ensure_reminders'));

/** Je teď tichý režim? Umí i rozsah přes půlnoc. */
export function isQuiet(s: Pick<NotificationSettings, 'quiet_from' | 'quiet_to'>, now = new Date()): boolean {
  if (!s.quiet_from || !s.quiet_to) return false;
  const t = now.toLocaleTimeString('sv-SE', { timeZone: 'Europe/Prague' });
  return s.quiet_from <= s.quiet_to ? t >= s.quiet_from && t < s.quiet_to : t >= s.quiet_from || t < s.quiet_to;
}
