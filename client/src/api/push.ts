import { toApiError } from './client';
import { run } from './finance';
import { supabase } from './supabase';

/** Uživatel si oznámení na tomhle zařízení sám vypnul. Povolení v prohlížeči tím nezaniká. */
const OFF = 'nd-oznameni-vypnuta';
export const pushTurnedOff = () => localStorage.getItem(OFF) === '1';
export const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const bytes = (value: string) => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i]);

function deviceName(): string {
  const ua = navigator.userAgent;
  if (/iphone/i.test(ua)) return 'iPhone';
  if (/ipad/i.test(ua)) return 'iPad';
  if (/android/i.test(ua)) return 'Android';
  return 'Počítač';
}

/** `on`: oznámení chodí i do zavřené aplikace. `background`: jen když aplikace běží na pozadí. */
export type PushState = 'on' | 'background' | 'off';

/** Přihlásí toto zařízení k odběru oznámení. Volá se i při startu, adresa zařízení se časem mění. */
export async function connectDevice(): Promise<PushState> {
  if (!canPush() || Notification.permission !== 'granted' || pushTurnedOff()) return 'off';
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return 'background';
  const { data, error, status } = await supabase.rpc('push_key');
  if (error) throw toApiError(error, status);
  if (!data) return 'background';
  const key = bytes(data);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  await run(supabase.rpc('save_push', { p_endpoint: endpoint!, p_p256dh: keys!.p256dh!, p_auth: keys!.auth!, p_device: deviceName() }));
  return 'on';
}

/** Odhlásí zařízení, aby oznámení nechodila nikomu, kdo si telefon půjčí nebo se na něm přihlásí. */
export async function disconnectDevice(): Promise<void> {
  if (!canPush()) return;
  const subscription = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!subscription) return;
  await run(supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint));
  await subscription.unsubscribe();
}

export async function setPush(on: boolean): Promise<PushState> {
  if (on) localStorage.removeItem(OFF);
  else localStorage.setItem(OFF, '1');
  if (on) return connectDevice();
  await disconnectDevice();
  return 'off';
}
