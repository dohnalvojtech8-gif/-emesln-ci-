import { describe, expect, it } from 'vitest';
import type { Conversation, Message } from '../api/chat';
import type { Member } from '../api/types';
import { byDays, conversationName, linkParts, messageText, recordKind, seenBy, voiceLength, voiceTitle } from '../chat/messages';

const message = (id: string, author: string, at: string, patch: Partial<Message> = {}): Message =>
  ({ id, author_id: author, created_at: at, body: id, files: 0, link: null, link_title: null, deleted_at: null, reactions: [], quote: null, attachments: [], ...patch }) as Message;
const conversation = (patch: Partial<Conversation>): Conversation => ({ kind: 'direct', title: '', members: [{ user_id: 'jan', last_read_at: '2026-12-22T10:00:00Z' }, { user_id: 'petr', last_read_at: '2026-12-22T12:00:00Z' }], ...patch }) as Conversation;
const members = [
  { id: 'jan', firstName: 'Jan', lastName: 'Novák', nickname: '' },
  { id: 'petr', firstName: 'Petr', lastName: 'Novák', nickname: 'Péťa' },
] as Member[];

describe('zprávy v konverzaci', () => {
  it('dělí se podle českých dnů a jméno je jen u první z řady', () => {
    const blocks = byDays([
      message('a', 'jan', '2026-12-21T22:58:00Z'),
      // V Česku už je po půlnoci.
      message('b', 'jan', '2026-12-21T23:01:00Z'),
      message('c', 'jan', '2026-12-21T23:03:00Z'),
      message('d', 'petr', '2026-12-21T23:04:00Z'),
      message('e', 'petr', '2026-12-21T23:30:00Z'),
    ]);
    expect(blocks.map((b) => [b.day, b.items.map((i) => `${i.message.id}${i.first ? '*' : ''}`).join(' ')])).toEqual([
      ['2026-12-21', 'a*'],
      ['2026-12-22', 'b* c d* e*'],
    ]);
  });
  it('kdo zprávu viděl', () => {
    const c = conversation({});
    expect(seenBy(c, { author_id: 'jan', created_at: '2026-12-22T11:00:00Z' })).toEqual(['petr']);
    expect(seenBy(c, { author_id: 'jan', created_at: '2026-12-22T12:00:01Z' })).toEqual([]);
  });
  it('název konverzace', () => {
    expect(conversationName(conversation({}), members, 'jan')).toBe('Péťa');
    expect(conversationName(conversation({ members: [{ user_id: 'jan', last_read_at: '' }] }), members, 'jan')).toBe('Bývalý člen');
    expect(conversationName(conversation({ kind: 'shared' }), members, 'jan')).toBe('Společný chat');
    expect(conversationName(conversation({ kind: 'group', title: 'Opravy' }), members, 'jan')).toBe('Opravy');
  });
  it('náhled textu', () => {
    expect(messageText(message('x', 'jan', '', { body: '', files: 1 }))).toBe('Příloha');
    expect(messageText(message('x', 'jan', '', { body: '', link_title: 'Elektřina' }))).toBe('Elektřina');
    expect(messageText(message('x', 'jan', '', { body: '', deleted_at: '2026-12-22T11:00:00Z' }))).toBe('Smazaná zpráva');
  });
  it('odkazy jen webové a bez interpunkce na konci', () => {
    expect(linkParts('Koukni (https://seznam.cz/x?a=1), dík.')).toEqual([{ text: 'Koukni (' }, { text: 'https://seznam.cz/x?a=1', url: 'https://seznam.cz/x?a=1' }, { text: '), dík.' }]);
    expect(linkParts('javascript:alert(1)')).toEqual([{ text: 'javascript:alert(1)' }]);
  });
  it('druh záznamu podle adresy', () => {
    expect(recordKind('/evidence/nakup/1').label).toBe('Nákup');
    expect(recordKind('/nakup').label).toBe('Nákupní seznam');
    expect(recordKind('/cokoli').label).toBe('Záznam');
  });
  it('délka hlasové zprávy z názvu', () => {
    expect(voiceLength(voiceTitle(75))).toBe(75);
    expect(voiceTitle(75)).toBe('Hlasová zpráva 1:15');
    expect(voiceLength('Písnička')).toBeNull();
  });
});
