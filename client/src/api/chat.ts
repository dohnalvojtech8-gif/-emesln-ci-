import { useQuery } from '@tanstack/react-query';
import { strip } from '../lib/shopping';
import { mustChange, toApiError, unwrap } from './client';
import type { Tables } from './database.types';
import { dropFiles, filesOf, fileTitle, putFile, type FileItem } from './files';
import { run } from './finance';
import { signedUrls } from './storage';
import { supabase } from './supabase';

export const EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;
export type Emoji = (typeof EMOJI)[number];

export interface Conversation {
  id: string;
  kind: 'shared' | 'direct' | 'group';
  title: string;
  created_at: string;
  muted: boolean;
  last_read_at: string;
  /** Smí upravit název a účastníky skupiny. */
  manage: boolean;
  members: { user_id: string; last_read_at: string }[];
  last_at: string | null;
  last_author: string | null;
  last_deleted: boolean;
  last_text: string | null;
  unread: number;
  photo: string | null;
}

type MessageRow = Tables<'messages'>;
export interface Message extends MessageRow {
  reactions: { user_id: string; emoji: Emoji }[];
  quote: Pick<MessageRow, 'id' | 'body' | 'author_id' | 'link_title' | 'files' | 'deleted_at'> | null;
  attachments: FileItem[];
}

export const useConversations = () =>
  useQuery({
    queryKey: ['chat', 'list'],
    queryFn: async () => {
      const list = (await unwrap(supabase.rpc('chat_overview'))) as unknown as Conversation[];
      const urls = await signedUrls('files', list.map((c) => c.photo));
      return list.map((c) => ({ ...c, photo: (c.photo && urls.get(c.photo)) || null }));
    },
  });

/** Kolik zpráv čeká na přečtení. Ztlumené konverzace se do odznaku nepočítají. */
export const useUnreadMessages = () => useConversations().data?.reduce((sum, c) => sum + (c.muted ? 0 : c.unread), 0) ?? 0;

const COLUMNS = '*, reactions:message_reactions(user_id, emoji), quote:reply_to(id, body, author_id, link_title, files, deleted_at)';
async function withAttachments(rows: Omit<Message, 'attachments'>[]): Promise<Message[]> {
  const files = await filesOf('message', rows.filter((m) => m.files > 0).map((m) => m.id));
  return rows.map((m) => ({ ...m, attachments: files.filter((f) => f.entity_id === m.id) }));
}

/** Posledních `count` zpráv, od nejstarší. */
export const useMessages = (conversation: string, count: number) =>
  useQuery({
    queryKey: ['chat', 'messages', conversation, count],
    placeholderData: (previous: { items: Message[]; more: boolean } | undefined) => previous,
    queryFn: async () => {
      const rows = await unwrap(
        supabase.from('messages').select(COLUMNS).eq('conversation_id', conversation).order('created_at', { ascending: false }).limit(count + 1).overrideTypes<Omit<Message, 'attachments'>[], { merge: false }>(),
      );
      return { items: await withAttachments(rows.slice(0, count).reverse()), more: rows.length > count };
    },
  });

export const usePinned = (conversation: string) =>
  useQuery({
    queryKey: ['chat', 'pinned', conversation],
    queryFn: () => unwrap(supabase.from('messages').select('*').eq('conversation_id', conversation).not('pinned_at', 'is', null).order('pinned_at', { ascending: false })),
  });

/** Kolik nejnovějších zpráv je potřeba načíst, aby mezi nimi byla i tahle. */
export async function messagesBackTo(conversation: string, id: string): Promise<number> {
  const target = await unwrap(supabase.from('messages').select('created_at').eq('id', id).eq('conversation_id', conversation).single());
  const { count, error, status } = await supabase.from('messages').select('id', { count: 'exact', head: true }).eq('conversation_id', conversation).gte('created_at', target.created_at);
  if (error) throw toApiError(error, status);
  return count ?? 0;
}

export const useMessageSearch = (query: string) => {
  const text = strip(query);
  return useQuery({
    queryKey: ['chat', 'search', text],
    enabled: text.length >= 2,
    queryFn: () => unwrap(supabase.from('messages').select('id, conversation_id, author_id, body, created_at').ilike('search', `%${text.replace(/[\\%_]/g, '\\$&')}%`).order('created_at', { ascending: false }).limit(30)),
  });
};

export interface RecordLink {
  link: string;
  title: string;
}
export interface Draft {
  body: string;
  reply?: string | null;
  record?: RecordLink | null;
  files?: File[];
}
/** Nejdřív nahraje přílohy, potom najednou uloží zprávu i s nimi. */
export async function sendMessage(userId: string, conversation: string, draft: Draft): Promise<void> {
  const uploads = await Promise.allSettled((draft.files ?? []).map(async (file) => ({ title: fileTitle(file), ...(await putFile(userId, file, true)) })));
  const files = uploads.flatMap((u) => (u.status === 'fulfilled' ? [u.value] : []));
  try {
    const failed = uploads.find((u) => u.status === 'rejected');
    if (failed) throw failed.reason;
    await unwrap(
      supabase.rpc('send_message', {
        p_conversation: conversation,
        p_body: draft.body,
        p_reply: draft.reply ?? undefined,
        p_link: draft.record?.link,
        p_link_title: draft.record?.title.slice(0, 160),
        p_files: files,
      }),
    );
  } catch (err) {
    if (files.length) await dropFiles(files.map((f) => f.path));
    throw err;
  }
}

export const editMessage = (id: string, body: string) => mustChange(supabase.from('messages').update({ body: body.trim() }).eq('id', id).select('id'));
export async function deleteMessage(m: Message): Promise<void> {
  const at = new Date().toISOString();
  await mustChange(supabase.from('messages').update({ deleted_at: at }).eq('id', m.id).select('id'));
  if (!m.attachments.length) return;
  await run(supabase.from('files').update({ deleted_at: at }).in('id', m.attachments.map((f) => f.id)));
  await dropFiles(m.attachments.map((f) => f.path));
}
export const pinMessage = (id: string, on: boolean) => run(supabase.rpc('pin_message', { p_id: id, p_on: on }));
/** Každý má u zprávy nejvýš jednu reakci. */
export const react = (message: string, userId: string, emoji: Emoji | null) =>
  run(
    emoji
      ? supabase.from('message_reactions').upsert({ message_id: message, emoji }, { onConflict: 'message_id,user_id' })
      : supabase.from('message_reactions').delete().eq('message_id', message).eq('user_id', userId),
  );
export const readConversation = (id: string) => run(supabase.rpc('read_conversation', { p_id: id }));
export const muteConversation = (id: string, userId: string, muted: boolean) =>
  mustChange(supabase.from('conversation_members').update({ muted }).eq('conversation_id', id).eq('user_id', userId).select('user_id'));

export const createGroup = async (title: string, members: string[]) => (await unwrap(supabase.rpc('create_group', { p_title: title, p_members: members }))) as string;
export const updateGroup = (id: string, title: string, members: string[]) => run(supabase.rpc('update_group', { p_id: id, p_title: title, p_members: members }));
export const leaveGroup = (id: string) => run(supabase.rpc('leave_group', { p_id: id }));

export const useRecords = (query: string) =>
  useQuery({
    queryKey: ['records', strip(query)],
    placeholderData: (previous: FoundRecord[] | undefined) => previous,
    queryFn: async () => (await unwrap(supabase.rpc('find_records', { p_query: query }))) as FoundRecord[],
  });
export interface FoundRecord {
  type: string;
  id: string;
  title: string;
  link: string;
  day: string | null;
  amount: number | null;
}
