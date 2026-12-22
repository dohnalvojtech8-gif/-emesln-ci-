import { ApiError, mustChange, toApiError, unwrap } from './client';
import { supabase } from './supabase';
import { PROFILE_SECTIONS, type Accent, type OwnProfile, type ProfileSection, type SharingSetting } from './types';
import { DEFAULT_THEME, isTheme, type Theme } from '../lib/theme';

const URL_TTL = 60 * 60;
const signedUrls = new Map<string, { url: string; expires: number }>();

/** Dočasné adresy soukromých fotek. Drží se v paměti, aby se obrázky zbytečně nenačítaly znovu. */
export async function avatarUrls(paths: (string | null)[]): Promise<Map<string, string>> {
  const now = Date.now();
  const wanted = [...new Set(paths.filter((p): p is string => p !== null))];
  const missing = wanted.filter((p) => (signedUrls.get(p)?.expires ?? 0) < now);
  if (missing.length) {
    const { data } = await supabase.storage.from('avatars').createSignedUrls(missing, URL_TTL);
    // Bez fotky se ukážou iniciály, kvůli ní celý seznam nespadne.
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) signedUrls.set(item.path, { url: item.signedUrl, expires: now + (URL_TTL - 300) * 1000 });
    }
  }
  return new Map(wanted.flatMap((p) => (signedUrls.has(p) ? [[p, signedUrls.get(p)!.url]] : [])));
}

export const forgetAvatarUrls = () => signedUrls.clear();

export async function loadOwnProfile(id: string, email: string): Promise<OwnProfile> {
  const [profile, details, settings, sharing, membership] = await Promise.all([
    unwrap(supabase.from('profiles').select('*').eq('id', id).single()),
    unwrap(supabase.from('profile_details').select('bio').eq('user_id', id).single()),
    unwrap(supabase.from('user_settings').select('language, timezone, theme').eq('user_id', id).single()),
    unwrap(supabase.from('profile_sharing').select('section, visibility, allowed_user_ids').eq('user_id', id)),
    supabase.from('household_members').select('role, joined_at, households(id, name)').eq('user_id', id).maybeSingle(),
  ]);
  if (membership.error) throw toApiError(membership.error, membership.status);
  const m = membership.data;
  const urls = await avatarUrls([profile.avatar_path]);
  const bySection = new Map(sharing.map((s) => [s.section, s]));
  return {
    id,
    email,
    firstName: profile.first_name,
    lastName: profile.last_name,
    nickname: profile.nickname,
    accent: profile.accent as Accent,
    avatarPath: profile.avatar_path,
    avatarUrl: (profile.avatar_path && urls.get(profile.avatar_path)) || null,
    bio: details.bio,
    settings: {
      language: settings.language === 'en' ? 'en' : 'cs',
      timezone: settings.timezone,
      theme: isTheme(settings.theme) ? settings.theme : DEFAULT_THEME,
    },
    sharing: Object.fromEntries(
      PROFILE_SECTIONS.map((s) => {
        const row = bySection.get(s);
        return [s, { visibility: row?.visibility ?? 'private', allowedUserIds: row?.allowed_user_ids ?? [] }];
      }),
    ) as Record<ProfileSection, SharingSetting>,
    household: m ? { id: m.households.id, name: m.households.name, role: m.role, joinedAt: m.joined_at } : null,
  };
}

export interface ProfileInput {
  firstName: string;
  lastName: string;
  nickname: string;
  bio: string;
  accent: Accent;
  language: 'cs' | 'en';
  timezone: string;
}

export async function saveProfile(id: string, p: ProfileInput): Promise<void> {
  await Promise.all([
    mustChange(
      supabase
        .from('profiles')
        .update({ first_name: p.firstName.trim(), last_name: p.lastName.trim(), nickname: p.nickname.trim(), accent: p.accent })
        .eq('id', id)
        .select('id'),
    ),
    mustChange(supabase.from('profile_details').update({ bio: p.bio.trim() }).eq('user_id', id).select('user_id')),
    mustChange(supabase.from('user_settings').update({ language: p.language, timezone: p.timezone }).eq('user_id', id).select('user_id')),
  ]);
}

export const saveTheme = (id: string, theme: Theme) =>
  mustChange(supabase.from('user_settings').update({ theme }).eq('user_id', id).select('user_id'));

/** Uloží jen části, které se opravdu změnily, aby v historii nevznikaly prázdné záznamy. */
export async function saveSharing(id: string, before: OwnProfile['sharing'], after: OwnProfile['sharing']): Promise<void> {
  const changed = PROFILE_SECTIONS.filter((s) => JSON.stringify(before[s]) !== JSON.stringify(after[s]));
  await Promise.all(
    changed.map((s) =>
      mustChange(
        supabase
          .from('profile_sharing')
          .update({ visibility: after[s].visibility, allowed_user_ids: after[s].visibility === 'selected' ? after[s].allowedUserIds : [] })
          .eq('user_id', id)
          .eq('section', s)
          .select('section'),
      ),
    ),
  );
}

const AVATAR_SIZE = 512;

/** Ořízne fotku na čtverec a zmenší ji, aby se rychle nahrála i z mobilu. */
async function squareJpeg(file: File): Promise<Blob> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(AVATAR_SIZE, side);
    canvas
      .getContext('2d')!
      .drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob) throw new Error('toBlob');
    return blob;
  } catch {
    throw new ApiError(400, 'IMAGE', 'Tenhle soubor se nepodařilo otevřít jako fotku.');
  } finally {
    URL.revokeObjectURL(src);
  }
}

export async function uploadAvatar(id: string, file: File, previous: string | null): Promise<void> {
  const blob = await squareJpeg(file);
  const path = `${id}/${crypto.randomUUID()}.jpg`;
  await unwrap(supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
  try {
    await mustChange(supabase.from('profiles').update({ avatar_path: path }).eq('id', id).select('id'));
  } catch (err) {
    await supabase.storage.from('avatars').remove([path]);
    throw err;
  }
  if (previous) await supabase.storage.from('avatars').remove([previous]);
}

export async function removeAvatar(id: string, path: string): Promise<void> {
  await mustChange(supabase.from('profiles').update({ avatar_path: null }).eq('id', id).select('id'));
  await supabase.storage.from('avatars').remove([path]);
}
