import { useQuery } from '@tanstack/react-query';
import { toJpeg } from '../lib/image';
import { ApiError, mustChange, unwrap } from './client';
import type { Tables } from './database.types';
import { signedUrls } from './storage';
import { supabase } from './supabase';

export type FileRow = Tables<'files'>;
export type FileItem = FileRow & { url: string | null };
export type FileKind = 'photo' | 'receipt' | 'invoice' | 'contract' | 'warranty' | 'insurance' | 'other';
export type FileEntity = 'goal' | 'event' | 'transaction';

export const MAX_FILE = 15 * 1024 * 1024;
export const isImage = (f: Pick<FileRow, 'mime'>) => f.mime.startsWith('image/');

const withUrls = async (rows: FileRow[]): Promise<FileItem[]> => {
  const urls = await signedUrls('files', rows.map((r) => r.path));
  return rows.map((r) => ({ ...r, url: urls.get(r.path) ?? null }));
};

/** Přílohy několika záznamů jedním dotazem, od nejstarší. */
export async function filesOf(entity: FileEntity, ids: string[]): Promise<FileItem[]> {
  if (!ids.length) return [];
  return withUrls(await unwrap(supabase.from('files').select('*').eq('entity_type', entity).in('entity_id', ids).is('deleted_at', null).order('created_at')));
}
export const useFiles = (entity: FileEntity, id: string) => useQuery({ queryKey: ['files', entity, id], queryFn: () => filesOf(entity, [id]) });

/** Nahraje soubor k záznamu. Fotku předem zmenší, aby se rychle nahrála i z telefonu. */
export async function uploadFile(userId: string, file: File, target: { entity: FileEntity; id: string; kind: FileKind }): Promise<void> {
  const image = file.type.startsWith('image/') || /\.hei[cf]$/i.test(file.name);
  const body: Blob = image ? await toJpeg(file, { max: 2000 }) : file;
  const mime = image ? 'image/jpeg' : file.type;
  if (!['image/jpeg', 'application/pdf', 'text/plain'].includes(mime)) throw new ApiError(400, 'TYPE', 'Nahrát jde fotku, PDF nebo textový soubor.');
  if (body.size > MAX_FILE) throw new ApiError(400, 'SIZE', 'Soubor je větší než 15 MB.');
  const extension = { 'image/jpeg': 'jpg', 'application/pdf': 'pdf', 'text/plain': 'txt' }[mime];
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const storage = supabase.storage.from('files');
  await unwrap(storage.upload(path, body, { contentType: mime, cacheControl: '31536000' }));
  try {
    const title = file.name.replace(/\.[^.]+$/, '').slice(0, 120).trim() || 'Soubor';
    await unwrap(supabase.from('files').insert({ title, path, mime, size: body.size, kind: target.kind, entity_type: target.entity, entity_id: target.id }).select('id'));
  } catch (err) {
    await storage.remove([path]);
    throw err;
  }
}

export async function removeFile(file: Pick<FileRow, 'id' | 'path'>): Promise<void> {
  await mustChange(supabase.from('files').update({ deleted_at: new Date().toISOString() }).eq('id', file.id).select('id'));
  await supabase.storage.from('files').remove([file.path]);
}
