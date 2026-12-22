import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ensureReminders, isQuiet, useNotifications, useNotificationSettings } from '../api/notifications';
import { connectDevice, pushTurnedOff } from '../api/push';
import { useToast } from './useToast';

const CHECK_EVERY = 5 * 60_000;

export const canNotify = () => 'Notification' in window && 'serviceWorker' in navigator;

/** Hlídá připomínky a nová upozornění ukáže: v aplikaci jako krátkou zprávu, na pozadí jako systémové oznámení. */
export function useNotifier() {
  const toast = useToast();
  const navigate = useNavigate();
  const settings = useNotificationSettings().data;
  const { data } = useNotifications();
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' || (canNotify() && Notification.permission === 'granted')) ensureReminders().catch(() => {});
    };
    check();
    const timer = setInterval(check, CHECK_EVERY);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  // Adresa zařízení se časem mění, při startu se proto obnoví.
  useEffect(() => {
    connectDevice().catch(() => {});
  }, []);

  // Klepnutí na systémové oznámení otevře konkrétní záznam v už běžící aplikaci.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => typeof e.data?.open === 'string' && navigate(e.data.open);
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [navigate]);

  useEffect(() => {
    if (!data || !settings) return;
    const known = seen.current;
    seen.current = new Set([...(known ?? []), ...data.items.map((n) => n.id)]);
    // Při otevření aplikace se nic neoznamuje, na to je zvonek s počtem.
    if (!known) return;
    // Na zprávu, kterou má uživatel právě před sebou, se neupozorňuje.
    const watching = document.visibilityState === 'visible' ? window.location.pathname : null;
    const fresh = data.items.filter((n) => !known.has(n.id) && !n.read_at && n.link !== watching);
    if (!fresh.length || isQuiet(settings)) return;
    if (document.visibilityState === 'visible') {
      toast(fresh.length === 1 ? fresh[0]!.title : `Nová upozornění: ${fresh.length}`);
    } else if (canNotify() && Notification.permission === 'granted' && !pushTurnedOff()) {
      void navigator.serviceWorker.ready.then((reg) => {
        for (const n of fresh.slice(0, 3)) void reg.showNotification(n.title, { body: n.body, tag: n.key, icon: '/icon-192.png', silent: !settings.sound, data: { link: n.link } });
      });
    }
  }, [data, settings, toast]);
}
