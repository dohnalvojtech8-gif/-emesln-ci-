import { toJpeg } from '../lib/image';
import { mustChange, unwrap } from './client';
import { supabase } from './supabase';
import type { MemberRole } from './types';

const INVITE_KEY = 'nd-pozvanka';

/** Kód pozvánky si pamatujeme, než se pozvaný zaregistruje a ověří e-mail. */
export const pendingInvite = {
  get: () => localStorage.getItem(INVITE_KEY),
  set: (token: string) => localStorage.setItem(INVITE_KEY, token),
  clear: () => localStorage.removeItem(INVITE_KEY),
};

export const inviteLink = (token: string) => `${window.location.origin}/pozvanka/${token}`;

/** Z vloženého odkazu nebo samotného kódu vybere kód pozvánky. */
export const parseInvite = (value: string): string | null => value.trim().match(/(?:^|\/pozvanka\/)([0-9a-f]{64})\/?$/i)?.[1]?.toLowerCase() ?? null;

export const createHousehold = (name: string) => unwrap(supabase.rpc('create_household', { p_name: name }));
export const acceptInvitation = (token: string) => unwrap(supabase.rpc('accept_invitation', { p_token: token }));
export const createInvitation = (email: string, role: MemberRole) =>
  unwrap(supabase.rpc('create_invitation', { p_email: email, p_role: role }));

export async function revokeInvitation(id: string): Promise<void> {
  const { error, status } = await supabase.rpc('revoke_invitation', { p_id: id });
  if (error) await unwrap(Promise.resolve({ data: null, error, status }));
}

export const renameHousehold = (id: string, name: string) =>
  mustChange(supabase.from('households').update({ name: name.trim() }).eq('id', id).select('id'));
export const setRole = (userId: string, role: MemberRole) =>
  mustChange(supabase.from('household_members').update({ role }).eq('user_id', userId).select('user_id'));

/** Odebere člena, nebo z domácnosti odejde sám uživatel. */
export async function removeMember(userId: string): Promise<void> {
  const { error, status, count } = await supabase.from('household_members').delete({ count: 'exact' }).eq('user_id', userId);
  await mustChange(Promise.resolve({ data: count ? [count] : [], error, status }));
}

/** Nahraje titulní fotku domu, nebo ji s `null` odebere. */
export async function setCover(id: string, file: File | null, previous: string | null): Promise<void> {
  const photos = supabase.storage.from('household');
  let path: string | null = null;
  if (file) {
    path = `${id}/titulni-${crypto.randomUUID()}.jpg`;
    await unwrap(photos.upload(path, await toJpeg(file, { max: 1600 }), { contentType: 'image/jpeg', cacheControl: '31536000' }));
  }
  try {
    await mustChange(supabase.from('households').update({ cover_path: path }).eq('id', id).select('id'));
  } catch (err) {
    if (path) await photos.remove([path]);
    throw err;
  }
  if (previous) await photos.remove([previous]);
}
