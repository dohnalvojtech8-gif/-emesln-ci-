import { Archive, CalendarDays, File, Receipt, Repeat, ShoppingCart, Target, Wallet, Wrench, type LucideIcon } from 'lucide-react';
import type { Conversation, Message } from '../api/chat';
import type { Member } from '../api/types';
import { formatDay } from '../lib/dates';
import { displayName } from '../lib/format';

const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' });
const time = new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', hour: 'numeric', minute: '2-digit' });
export const messageDay = (iso: string) => day.format(new Date(iso));
export const messageTime = (iso: string) => time.format(new Date(iso));
/** V seznamu konverzací: dnes čas, jinak den. */
export const lastTime = (iso: string) => (messageDay(iso) === messageDay(new Date().toISOString()) ? messageTime(iso) : formatDay(messageDay(iso)));

/** Druhý účastník soukromé konverzace. */
export const partner = (c: Conversation, me: string) => (c.kind === 'direct' ? c.members.find((m) => m.user_id !== me)?.user_id : undefined);

export function conversationName(c: Conversation, members: Member[], me: string): string {
  if (c.kind === 'shared') return 'Společný chat';
  if (c.kind === 'group') return c.title;
  const other = members.find((m) => m.id === partner(c, me));
  return other ? displayName(other) : 'Bývalý člen';
}

type Content = Pick<Message, 'body' | 'link_title' | 'files' | 'deleted_at'>;
export const messageText = (m: Content) => (m.deleted_at ? 'Smazaná zpráva' : m.body || m.link_title || (m.files ? 'Příloha' : ''));

const TOGETHER = 5 * 60_000;
export interface Block {
  day: string;
  items: { message: Message; first: boolean }[];
}
/** Rozdělí zprávy podle dnů. Zprávy jednoho člena krátce po sobě patří k sobě, jméno je jen u první. */
export function byDays(messages: Message[]): Block[] {
  const blocks: Block[] = [];
  let previous: Message | undefined;
  for (const message of messages) {
    const on = messageDay(message.created_at);
    let block = blocks.at(-1);
    if (block?.day !== on) {
      block = { day: on, items: [] };
      blocks.push(block);
      previous = undefined;
    }
    const first = !previous || previous.author_id !== message.author_id || Date.parse(message.created_at) - Date.parse(previous.created_at) > TOGETHER;
    block.items.push({ message, first });
    previous = message;
  }
  return blocks;
}

/** Kdo další už zprávu viděl. */
export const seenBy = (c: Conversation, message: Pick<Message, 'created_at' | 'author_id'>) =>
  c.members.filter((m) => m.user_id !== message.author_id && Date.parse(m.last_read_at) >= Date.parse(message.created_at)).map((m) => m.user_id);

/** Rozdělí text na obyčejné části a webové odkazy. Interpunkce za odkazem k němu nepatří. */
export function linkParts(text: string): { text: string; url?: string }[] {
  const parts: { text: string; url?: string }[] = [];
  let at = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+/g)) {
    const url = match[0].replace(/[.,!?;:)\]]+$/, '');
    if (match.index > at) parts.push({ text: text.slice(at, match.index) });
    parts.push({ text: url, url });
    at = match.index + url.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

const KINDS: [string, { label: string; icon: LucideIcon }][] = [
  ['/finance/zaznam/', { label: 'Pohyb', icon: Receipt }],
  ['/finance/pravidelne/', { label: 'Pravidelná platba', icon: Repeat }],
  ['/kalendar/', { label: 'Událost', icon: CalendarDays }],
  ['/cile/', { label: 'Cíl', icon: Target }],
  ['/evidence/nakup/', { label: 'Nákup', icon: ShoppingCart }],
  ['/evidence/majetek/', { label: 'Majetek', icon: Archive }],
  ['/evidence/opravy/', { label: 'Oprava', icon: Wrench }],
  ['/evidence/dokumenty/', { label: 'Dokument', icon: File }],
  ['/nakup', { label: 'Nákupní seznam', icon: ShoppingCart }],
];
/** Podle adresy pozná, na jaký záznam zpráva odkazuje. */
export const recordKind = (link: string) => KINDS.find(([start]) => link.startsWith(start))?.[1] ?? { label: 'Záznam', icon: Wallet };

/** Hlasová zpráva nese délku v názvu, protože nahrávka z prohlížeče ji sama neuvádí. */
export const voiceTitle = (seconds: number) => `Hlasová zpráva ${clock(seconds)}`;
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export function voiceLength(title: string): number | null {
  const match = /^Hlasová zpráva (\d+):(\d\d)$/.exec(title);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}
