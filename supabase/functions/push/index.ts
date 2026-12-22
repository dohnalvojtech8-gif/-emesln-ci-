import { createKeys, send, type Device, type VapidKeys } from './webpush.ts';

/**
 * Odešle čekající upozornění na zařízení členů. Volá ji jen databáze (private.push_wake)
 * tajemstvím v hlavičce; to ověřuje databáze, takže cizí volání nic nevydá ani neodešle.
 */
interface Claim {
  keys: VapidKeys | null;
  items: { id: string; title: string; body: string; link: string; tag: string; silent: boolean; devices: (Device & { id: string })[] }[];
}

const url = Deno.env.get('SUPABASE_URL')!;
const key = (JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>).default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const rpc = (name: string, body: object) => fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Krátké počkání: kdo má konverzaci právě otevřenou, ten zprávu stihne přečíst a telefon mu zbytečně nezazvoní. */
const READ_FIRST = 2500;

Deno.serve(async (req) => {
  const secret = req.headers.get('x-push-secret');
  if (req.method !== 'POST' || !secret) return new Response(null, { status: 404 });
  await new Promise((done) => setTimeout(done, READ_FIRST));

  const response = await rpc('claim_push', { p_secret: secret });
  if (!response.ok) return new Response(null, { status: response.status });
  const { keys, items } = (await response.json()) as Claim;
  if (!keys) {
    const created = await createKeys();
    await rpc('set_push_keys', { p_secret: secret, p_public: created.public, p_private: created.private });
    return Response.json({ keys: 'created' });
  }

  const gone: string[] = [];
  const retry: string[] = [];
  let sent = 0;
  await Promise.all(
    items.map(async ({ devices, ...item }) => {
      const message = JSON.stringify(item);
      const results = await Promise.all(devices.map((d) => send(d, message, keys, url)));
      results.forEach((r, i) => r === 'gone' && gone.push(devices[i]!.id));
      if (results.includes('sent')) sent++;
      else if (results.includes('retry')) retry.push(item.id);
    }),
  );
  if (gone.length || retry.length) await rpc('finish_push', { p_secret: secret, p_gone: gone, p_retry: retry });
  return Response.json({ sent, gone: gone.length, retry: retry.length });
});
