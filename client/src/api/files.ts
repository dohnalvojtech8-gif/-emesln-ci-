import { useQuery } from '@tanstack/react-query';
import { toJpeg } from '../lib/image';
import { all, ApiError, inChunks, mustChange, unwrap } from './client';
import type { Tables, TablesInsert } from './database.types';
import type { Sharing } from './finance';
import { signedUrls } from './storage';
import { supabase } from './supabase';

export type FileRow = Tables<'files'>;
export type FileItem = FileRow & { url: string | null };
export type FileKind = 'photo' | 'receipt' | 'invoice' | 'contract' | 'warranty' | 'insurance' | 'other';
export type FileEntity = 'goal' | 'event' | 'transaction' | 'item' | 'repair' | 'purchase' | 'message' | 'conversation';

export const MAX_FILE = 15 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'application/pdf': 'pdf', 'text/plain': 'txt' };
/** Zvuk a video jde poslat jen v chatu. */
const MEDIA: Record<string, string> = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
export const isImage = (f: Pick<FileRow, 'mime'>) => f.mime.startsWith('image/');

const withUrls = async (rows: FileRow[]): Promise<FileItem[]> => {
  const urls = await signedUrls('files', rows.map((r) => r.path));
  return rows.map((r) => ({ ...r, url: urls.get(r.path) ?? null }));
};

/** Přílohy několika záznamů jedním dotazem, od nejstarší. */
export async function filesOf(entity: FileEntity, ids: string[]): Promise<FileItem[]> {
  return withUrls(await inChunks(ids, (part) => unwrap(supabase.from('files').select('*').eq('entity_type', entity).in('entity_id', part).is('deleted_at', null).order('created_at'))));
}
export const useFiles = (entity: FileEntity, id: string) => useQuery({ queryKey: ['files', entity, id], queryFn: () => filesOf(entity, [id]) });

export interface StoredFile {
  path: string;
  mime: string;
  size: number;
}
/** Nahraje soubor do složky uživatele. Fotku předem zmenší, aby se rychle nahrála i z telefonu. */
export async function putFile(userId: string, file: File, media = false): Promise<StoredFile> {
  const image = file.type.startsWith('image/') || /\.hei[cf]$/i.test(file.name);
  const body: Blob = image ? await toJpeg(file, { max: 2000 }) : file;
  const mime = image ? 'image/jpeg' : file.type.split(';')[0]!;
  const extension = EXTENSIONS[mime] ?? (media ? MEDIA[mime] : undefined);
  if (!extension) throw new ApiError(400, 'TYPE', media ? 'Poslat jde fotku, video, zvuk, PDF nebo textový soubor.' : 'Nahrát jde fotku, PDF nebo textový soubor.');
  const max = mime.startsWith('video/') ? MAX_VIDEO : MAX_FILE;
  if (body.size > max) throw new ApiError(400, 'SIZE', `Soubor je větší než ${max / 1024 / 1024} MB.`);
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  await unwrap(supabase.storage.from('files').upload(path, body, { contentType: mime, cacheControl: '31536000' }));
  return { path, mime, size: body.size };
}
export const dropFiles = (paths: string[]) => supabase.storage.from('files').remove(paths);

/** Nahraje soubor a zapíše ho do databáze. */
async function store(userId: string, file: File, row: Omit<TablesInsert<'files'>, 'path' | 'mime' | 'size'>): Promise<void> {
  const stored = await putFile(userId, file);
  try {
    await unwrap(supabase.from('files').insert({ ...row, ...stored }).select('id'));
  } catch (err) {
    await dropFiles([stored.path]);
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

/** Dokumenty: samostatné i přiložené k záznamům. Obyčejné fotky a přílohy zpráv sem nepatří. */
export const useDocuments = () =>
  useQuery({
    queryKey: ['files', 'documents'],
    queryFn: (): Promise<FileRow[]> =>
      all((a, b) =>
        supabase.from('files').select('*').neq('kind', 'photo').or('entity_type.is.null,entity_type.neq.message').is('deleted_at', null).order('created_at', { ascending: false }).order('id').range(a, b),
      ),
  });

/** Jeden dokument i s dočasným odkazem na soubor. */
export const useDocument = (id: string) =>
  useQuery({
    queryKey: ['files', 'document', id],
    queryFn: async (): Promise<FileItem | null> => (await withUrls(await unwrap(supabase.from('files').select('*').eq('id', id).is('deleted_at', null))))[0] ?? null,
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
