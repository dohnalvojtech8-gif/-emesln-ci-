/**
 * Web Push bez knihoven: šifrování obsahu (RFC 8291, aes128gcm) a podpis odesílatele VAPID (RFC 8292).
 * Používá jen WebCrypto, takže stejný kód běží v Edge Function i v testech.
 */
export interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
}
export interface VapidKeys {
  public: string;
  /** Soukromý klíč P-256, číslo d v base64url. */
  private: string;
}
type Bytes = Uint8Array<ArrayBuffer>;

const text = new TextEncoder();
export const encode = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const decode = (value: string): Bytes => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const jwk = (publicKey: Uint8Array, d?: string): JsonWebKey => ({ kty: 'EC', crv: 'P-256', x: encode(publicKey.slice(1, 33)), y: encode(publicKey.slice(33, 65)), ...(d && { d }) });
const hkdf = async (salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> => {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
};

export async function createKeys(): Promise<VapidKeys> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { public: encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))), private: (await crypto.subtle.exportKey('jwk', pair.privateKey)).d! };
}

/** Zašifruje zprávu tak, že ji přečte jen dané zařízení. `fixed` je jen pro test podle vzoru z RFC. */
export async function encrypt(message: string, device: Device, fixed?: { keys: VapidKeys; salt: Bytes }): Promise<Bytes> {
  const keys = fixed?.keys ?? (await createKeys());
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const sender = decode(keys.public);
  const receiver = decode(device.p256dh);
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const own = await crypto.subtle.importKey('jwk', jwk(sender, keys.private), curve, false, ['deriveBits']);
  const theirs = await crypto.subtle.importKey('raw', receiver, curve, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, own, 256));
  const secret = await hkdf(decode(device.auth), shared, join(text.encode('WebPush: info\0'), receiver, sender), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, secret, text.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, secret, text.encode('Content-Encoding: nonce\0'), 12);
  // Bajt 2 označuje poslední (a jediný) blok zprávy.
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(text.encode(message), new Uint8Array([2]))));
  const blockSize = new Uint8Array([0, 0, 16, 0]);
  return join(salt, blockSize, new Uint8Array([sender.length]), sender, body);
}

/** Hlavička, kterou se odesílatel prokáže službě prohlížeče. */
export async function authorization(endpoint: string, keys: VapidKeys, subject: string, now = Date.now()): Promise<string> {
  const part = (value: object) => encode(text.encode(JSON.stringify(value)));
  const claims = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const key = await crypto.subtle.importKey('jwk', jwk(decode(keys.public), keys.private), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(claims));
  return `vapid t=${claims}.${encode(new Uint8Array(signature))}, k=${keys.public}`;
}

export type Result = 'sent' | 'gone' | 'retry' | 'refused';
export async function send(device: Device, message: string, keys: VapidKeys, subject: string): Promise<Result> {
  try {
    const res = await fetch(device.endpoint, {
      method: 'POST',
      headers: { Authorization: await authorization(device.endpoint, keys, subject), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '43200', Urgency: 'high' },
      body: await encrypt(message, device),
      signal: AbortSignal.timeout(10_000),
      redirect: 'error',
    });
    await res.body?.cancel();
    if (res.ok) return 'sent';
    if (res.status === 404 || res.status === 410) return 'gone';
    return res.status === 429 || res.status >= 500 ? 'retry' : 'refused';
  } catch {
    return 'retry';
  }
}
