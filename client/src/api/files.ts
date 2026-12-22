import { useQuery } from '@tanstack/react-query';
import { toJpeg } from '../lib/image';
import { ApiError, mustChange, unwrap } from './client';
import type { Tables, TablesInsert } from './database.types';
import type { Sharing } from './finance';
import { signedUrls } from './storage';
import { supabase } from './supabase';

export type FileRow = Tables<'files'>;
export type FileItem = FileRow & { url: string | null };
export type FileKind = 'photo' | 'receipt' | 'invoice' | 'contract' | 'warranty' | 'insurance' | 'other';
export type FileEntity = 'goal' | 'event' | 'transaction' | 'item' | 'repair' | 'purchase';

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

/** Nahraje soubor a zapíše ho do databáze. Fotku předem zmenší, aby se rychle nahrála i z telefonu. */
async function store(userId: string, file: File, row: Omit<TablesInsert<'files'>, 'path' | 'mime' | 'size'>): Promise<void> {
  const image = file.type.startsWith('image/') || /\.hei[cf]$/i.test(file.name);
  const body: Blob = image ? await toJpeg(file, { max: 2000 }) : file;
  const mime = image ? 'image/jpeg' : file.type;
  const extension = { 'image/jpeg': 'jpg', 'application/pdf': 'pdf', 'text/plain': 'txt' }[mime];
  if (!extension) throw new ApiError(400, 'TYPE', 'Nahrát jde fotku, PDF nebo textový soubor.');
  if (body.size > MAX_FILE) throw new ApiError(400, 'SIZE', 'Soubor je větší než 15 MB.');
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const storage = supabase.storage.from('files');
  await unwrap(storage.upload(path, body, { contentType: mime, cacheControl: '31536000' }));
  try {
    await unwrap(supabase.from('files').insert({ ...row, path, mime, size: body.size }).select('id'));
  } catch (err) {
    await storage.remove([path]);
    throw err;
  }
}

export const fileTitle = (file: File) => file.name.replace(/\.[^.]+$/, '').slice(0, 120).trim() || 'Soubor';

/** Příloha záznamu. Vidí ji ten, kdo vidí záznam. */
export const uploadFile = (userId: string, file: File, target: { entity: FileEntity; id: string; kind: FileKind }) =>
  store(userId, file, { title: fileTitle(file), kind: target.kind, entity_type: target.entity, entity_id: target.id });

export async function removeFile(file: Pick<FileRow, 'id' | 'path'>): Promise<void> {
  await mustChange(supabase.from('files').update({ deleted_at: new Date().toISOString() }).eq('id', file.id).select('id'));
  await supabase.storage.from('files').remove([file.path]);
}

export const DOCUMENT_KINDS: Record<Exclude<FileKind, 'photo'>, string> = {
  contract: 'Smlouva',
  invoice: 'Faktura',
  receipt: 'Účtenka',
  warranty: 'Záruka',
  insurance: 'Pojištění',
  other: 'Ostatní',
};

/** Dokumenty: samostatné i přiložené k záznamům. Obyčejné fotky sem nepatří. */
export const useDocuments = () =>
  useQuery({
    queryKey: ['files', 'documents'],
    queryFn: async () => withUrls(await unwrap(supabase.from('files').select('*').neq('kind', 'photo').is('deleted_at', null).order('created_at', { ascending: false }).limit(500))),
  });

export interface DocumentInput {
  title: string;
  kind: FileKind;
  validUntil: string | null;
  note: string;
  sharing: Sharing;
}
const documentRow = (d: DocumentInput) => ({
  title: d.title.trim(),
  kind: d.kind,
  valid_until: d.validUntil,
  note: d.note.trim(),
  visibility: d.sharing.visibility,
  allowed_user_ids: d.sharing.visibility === 'selected' ? d.sharing.allowed : [],
});
export const addDocument = (userId: string, file: File, d: DocumentInput) => store(userId, file, documentRow(d));
export const updateDocument = (id: string, d: DocumentInput) => mustChange(supabase.from('files').update(documentRow(d)).eq('id', id).select('id'));
