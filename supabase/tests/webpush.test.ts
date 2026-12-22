import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { authorization, createKeys, decode, encode, encrypt, send } from '../functions/push/webpush.js';

/** Příklad z RFC 8291, dodatek A. */
const RFC = {
  message: 'When I grow up, I want to be a watermelon',
  device: { endpoint: 'https://push.example.net/x', p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
  keys: { public: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', private: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' },
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  result:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

describe('oznámení do zavřené aplikace', () => {
  it('šifruje přesně podle vzoru z normy', async () => {
    expect(encode(await encrypt(RFC.message, RFC.device, { keys: RFC.keys, salt: decode(RFC.salt) }))).toBe(RFC.result);
  });
  it('podpis odesílatele jde ověřit veřejným klíčem', async () => {
    const keys = await createKeys();
    const header = await authorization('https://fcm.googleapis.com/fcm/send/abc', keys, 'https://nas-domov.example');
    const [, token, k] = /^vapid t=(.+), k=(.+)$/.exec(header)!;
    expect(k).toBe(keys.public);
    const [head, claims, signature] = token!.split('.') as [string, string, string];
    const read = (part: string) => JSON.parse(new TextDecoder().decode(decode(part)));
    expect(read(head)).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(read(claims)).toMatchObject({ aud: 'https://fcm.googleapis.com', sub: 'https://nas-domov.example' });
    const key = await crypto.subtle.importKey('raw', decode(keys.public), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, decode(signature), new TextEncoder().encode(`${head}.${claims}`))).toBe(true);
  });
  it('rozezná doručeno, zrušené zařízení a dočasnou chybu', async () => {
    const seen: Record<string, string | undefined>[] = [];
    const server = createServer((req, res) => {
      seen.push({ encoding: req.headers['content-encoding'], auth: req.headers.authorization?.slice(0, 6), ttl: req.headers.ttl as string });
      res.statusCode = Number(req.url!.slice(1));
      res.end();
    });
    await new Promise<void>((done) => server.listen(0, done));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const keys = await createKeys();
    const to = (status: number) => send({ ...RFC.device, endpoint: `${base}/${status}` }, 'x', keys, 'https://nas-domov.example');
    expect(await Promise.all([201, 410, 404, 503, 429, 403].map(to))).toEqual(['sent', 'gone', 'gone', 'retry', 'retry', 'refused']);
    expect(seen[0]).toEqual({ encoding: 'aes128gcm', auth: 'vapid ', ttl: '43200' });
    server.close();
    expect(await send({ ...RFC.device, endpoint: 'http://127.0.0.1:1/x' }, 'x', keys, 'https://nas-domov.example')).toBe('retry');
  });
});
