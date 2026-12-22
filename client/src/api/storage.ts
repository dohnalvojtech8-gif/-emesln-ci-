import { supabase } from './supabase';

const URL_TTL = 60 * 60;
const cache = new Map<string, { url: string; expires: number }>();

/** Dočasné adresy soukromých fotek. Drží se v paměti, aby se obrázky zbytečně nenačítaly znovu. */
export async function signedUrls(bucket: 'avatars' | 'household' | 'files', paths: (string | null)[]): Promise<Map<string, string>> {
  const now = Date.now();
  const id = (path: string) => `${bucket}/${path}`;
  const wanted = [...new Set(paths.filter((p): p is string => p !== null))];
  const missing = wanted.filter((p) => (cache.get(id(p))?.expires ?? 0) < now);
  if (missing.length) {
    const { data } = await supabase.storage.from(bucket).createSignedUrls(missing, URL_TTL);
    // Chybějící fotka nesmí shodit celý seznam, prostě se neukáže.
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) cache.set(id(item.path), { url: item.signedUrl, expires: now + (URL_TTL - 300) * 1000 });
    }
  }
  return new Map(wanted.flatMap((p) => (cache.has(id(p)) ? [[p, cache.get(id(p))!.url]] : [])));
}

export const forgetSignedUrls = () => cache.clear();
