import { toJpeg } from '../lib/image';
import { mustChange, toApiError, unwrap } from './client';
import { signedUrls } from './storage';
import { supabase } from './supabase';
import { PROFILE_SECTIONS, type Accent, type OwnProfile, type ProfileSection, type SharingSetting } from './types';
import { DEFAULT_THEME, isTheme, type Theme } from '../lib/theme';

export async function loadOwnProfile(id: string, email: string): Promise<OwnProfile> {
  const [profile, details, settings, sharing, membership] = await Promise.all([
    unwrap(supabase.from('profiles').select('*').eq('id', id).single()),
    unwrap(supabase.from('profile_details').select('bio').eq('user_id', id).single()),
    unwrap(supabase.from('user_settings').select('language, timezone, theme, calendar_hidden, shopping_photo, shopping_voice').eq('user_id', id).single()),
    unwrap(supabase.from('profile_sharing').select('section, visibility, allowed_user_ids').eq('user_id', id)),
    supabase.from('household_members').select('role, joined_at, households(id, name)').eq('user_id', id).maybeSingle(),
  ]);
  if (membership.error) throw toApiError(membership.error, membership.status);
  const m = membership.data;
  const urls = await signedUrls('avatars', [profile.avatar_path]);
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
      calendarHidden: settings.calendar_hidden,
      shoppingPhoto: settings.shopping_photo,
      shoppingVoice: settings.shopping_voice,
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

export async function uploadAvatar(id: string, file: File, previous: string | null): Promise<void> {
  const blob = await toJpeg(file, { max: 512, square: true });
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

export const saveCalendarHidden = (id: string, hidden: string[]) =>
  mustChange(supabase.from('user_settings').update({ calendar_hidden: hidden }).eq('user_id', id).select('user_id'));
export const saveShoppingInput = (id: string, patch: { shopping_photo?: boolean; shopping_voice?: boolean }) =>
  mustChange(supabase.from('user_settings').update(patch).eq('user_id', id).select('user_id'));
