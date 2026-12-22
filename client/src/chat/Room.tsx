import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronLeft, Info, MessageCircle, Pin } from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { editMessage, messagesBackTo, react, readConversation, sendMessage, useMessages, usePinned, type Conversation, type Draft, type Emoji, type Message } from '../api/chat';
import { errorMessage } from '../api/client';
import type { FileItem } from '../api/files';
import { useMemberName, useMembers } from '../api/hooks';
import { useCurrentUser } from '../auth/AuthContext';
import { Button, EmptyState, ErrorState, IconButton, LoadingState, Modal } from '../components';
import { PhotoViewer } from '../files/Attachments';
import { useRealtime } from '../hooks/useRealtime';
import { useToast } from '../hooks/useToast';
import { formatDay } from '../lib/dates';
import { Composer } from './Composer';
import { ConversationAvatar } from './ConversationAvatar';
import { MessageBubble } from './MessageBubble';
import { byDays, conversationName, lastTime, messageText, partner, seenBy } from './messages';
import { MessageSheet } from './MessageSheet';
import { RoomSettings } from './RoomSettings';
import { useTyping } from './useTyping';

const PAGE = 50;

/** Jedna konverzace: zprávy, psaní a vše kolem nich. */
export function Room({ conversation: c }: { conversation: Conversation }) {
  const me = useCurrentUser().id;
  const qc = useQueryClient();
  const toast = useToast();
  const memberList = useMembers().data;
  const members = useMemo(() => memberList ?? [], [memberList]);
  const findName = useMemberName();
  const nameOf = useCallback((id: string | null) => (id === me ? 'Ty' : findName(id)), [me, findName]);
  const { online } = useRealtime();
  const [params, setParams] = useSearchParams();
  const [count, setCount] = useState(PAGE);
  const messages = useMessages(c.id, count);
  const pinned = usePinned(c.id).data ?? [];
  const { typing, notify } = useTyping(c.id, me);
  const [target, setTarget] = useState<string | null>(params.get('zprava'));
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [menu, setMenu] = useState<Message | null>(null);
  const [reply, setReply] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [photo, setPhoto] = useState<FileItem | null>(null);
  const [dialog, setDialog] = useState<'settings' | 'pinned' | null>(null);
  const [sending, setSending] = useState<{ id: number; draft: Draft }[]>([]);
  const [away, setAway] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  // Hranice nepřečtených zůstane na místě, i když se zprávy po otevření označí za přečtené.
  const [unreadFrom] = useState(c.unread ? c.last_read_at : null);

  const items = useMemo(() => messages.data?.items ?? [], [messages.data]);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['chat'] }), [qc]);

  // Přečteno je, až když má uživatel konverzaci opravdu před sebou.
  useEffect(() => {
    const read = () => {
      if (c.unread && document.visibilityState === 'visible') readConversation(c.id).then(() => Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['notifications'] })])).catch(() => {});
    };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, [c.id, c.unread, refresh, qc]);

  // Skok na zprávu z hledání, citace nebo připnutých. Starší zprávy se nejdřív načtou.
  const asked = params.get('zprava');
  useEffect(() => {
    if (!asked) return;
    setTarget(asked);
    setParams({}, { replace: true });
  }, [asked, setParams]);
  useEffect(() => {
    if (!target || !messages.data || messages.isPlaceholderData) return;
    const element = document.getElementById(`zprava-${target}`);
    if (!element) {
      messagesBackTo(c.id, target).then((needed) => setCount((n) => Math.max(n, needed + 5)), () => {
        setTarget(null);
        toast('Zpráva už tu není.', 'error');
      });
      return;
    }
    element.scrollIntoView({ block: 'center' });
    setTarget(null);
    setHighlighted(target);
  }, [target, messages.data, messages.isPlaceholderData, c.id, toast]);
  useEffect(() => {
    if (!highlighted) return;
    const timer = setTimeout(() => setHighlighted(null), 2000);
    return () => clearTimeout(timer);
  }, [highlighted]);

  // Klávesnice na iPhonu stránku jen překryje. Konverzace se proto zmenší na viditelnou část.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    const fit = () => {
      root.style.setProperty('--nd-visible-h', `${view.height}px`);
      if (view.offsetTop > 0) window.scrollTo(0, 0);
    };
    fit();
    view.addEventListener('resize', fit);
    return () => {
      view.removeEventListener('resize', fit);
      root.style.removeProperty('--nd-visible-h');
    };
  }, []);

  const toEnd = () => {
    if (scroller.current) scroller.current.scrollTop = 0;
  };
  const send = async (draft: Draft): Promise<boolean> => {
    const id = Date.now() + Math.random();
    setSending((list) => [...list, { id, draft }]);
    setReply(null);
    toEnd();
    try {
      await sendMessage(me, c.id, draft);
      await refresh();
      return true;
    } catch (err) {
      toast(errorMessage(err, 'Zprávu se nepodařilo odeslat.'), 'error');
      return false;
    } finally {
      setSending((list) => list.filter((s) => s.id !== id));
    }
  };
  const act = useCallback(
    async (action: () => Promise<unknown>) => {
      try {
        await action();
        await refresh();
        return true;
      } catch (err) {
        toast(errorMessage(err), 'error');
        return false;
      }
    },
    [refresh, toast],
  );
  const onReact = useCallback((m: Message, emoji: Emoji | null) => void act(() => react(m.id, me, emoji)), [act, me]);
  const cancel = useCallback(() => {
    setReply(null);
    setEditing(null);
  }, []);

  const other = partner(c, me);
  const gone = c.members.length < 2 && c.kind === 'direct';
  const lastOwn = items.findLast((m) => m.author_id === me && !m.deleted_at);
  const seen = lastOwn ? seenBy(c, lastOwn).filter((id) => id !== me) : [];
  const ownStatus = c.kind === 'direct' ? (seen.length ? 'Přečteno' : 'Doručeno') : seen.length ? `Přečteno: ${seen.map(nameOf).join(', ')}` : 'Doručeno';
  const writing = typing.length ? `${typing.map(nameOf).join(', ')} ${typing.length > 1 ? 'píšou' : 'píše'}…` : null;
  const about = c.kind === 'direct' ? (other && online.has(other) ? 'Online' : 'Soukromá konverzace') : c.members.map((m) => nameOf(m.user_id)).join(', ');
  const firstUnread = unreadFrom ? items.find((m) => m.author_id !== me && Date.parse(m.created_at) > Date.parse(unreadFrom))?.id : undefined;

  return (
    <section className="nd-room" aria-label={conversationName(c, members, me)}>
      <header className="nd-room__head">
        <Link to="/chat" className="nd-btn nd-btn--ghost nd-icon-btn nd-room__back" aria-label="Zpět na konverzace">
          <ChevronLeft size={20} aria-hidden />
        </Link>
        <ConversationAvatar conversation={c} members={members} me={me} size={38} />
        <span className="nd-room__title">
          <strong>{conversationName(c, members, me)}</strong>
          <span aria-live="polite" className={writing ? 'nd-room__typing' : undefined}>
            {writing ?? about}
          </span>
        </span>
        <IconButton variant="ghost" label="O konverzaci" icon={<Info size={20} />} onClick={() => setDialog('settings')} />
      </header>
      {pinned[0] && (
        <button type="button" className="nd-room__pinned" onClick={() => setDialog('pinned')}>
          <Pin size={15} aria-hidden />
          <span>
            <strong>{pinned.length > 1 ? `Připnuté zprávy: ${pinned.length}` : 'Připnutá zpráva'}</strong>
            <span>{messageText(pinned[0])}</span>
          </span>
        </button>
      )}
      <div ref={scroller} className="nd-room__scroll" tabIndex={0} aria-label="Zprávy" role="region" onScroll={(e) => setAway(e.currentTarget.scrollTop < -300)}>
        <div className="nd-room__messages">
          {messages.isPending && <LoadingState rows={6} />}
          {messages.isError && <ErrorState error={messages.error} onRetry={() => void messages.refetch()} />}
          {messages.data && !items.length && !sending.length && <EmptyState icon={<MessageCircle size={20} />} title="Zatím žádná zpráva" text="Napiš první, nebo pošli fotku či hlasovku." />}
          {messages.data?.more && (
            <Button className="nd-room__older" loading={messages.isFetching} onClick={() => setCount((n) => n + PAGE)}>
              Starší zprávy
            </Button>
          )}
          {byDays(items).map((block) => (
            <Fragment key={block.day}>
              <h3 className="nd-room__day">{formatDay(block.day)}</h3>
              <ol>
                {block.items.map(({ message, first }) => (
                  <Fragment key={message.id}>
                    {message.id === firstUnread && <li className="nd-room__new">Nové zprávy</li>}
                    <MessageBubble
                      message={message}
                      mine={message.author_id === me}
                      first={first}
                      named={c.kind !== 'direct'}
                      author={members.find((m) => m.id === message.author_id)}
                      nameOf={nameOf}
                      highlighted={highlighted === message.id}
                      status={message.id === lastOwn?.id ? ownStatus : undefined}
                      me={me}
                      onMenu={setMenu}
                      onReact={onReact}
                      onQuote={setTarget}
                      onPhoto={setPhoto}
                    />
                  </Fragment>
                ))}
              </ol>
            </Fragment>
          ))}
          {sending.map(({ id, draft }) => (
            <div key={id} className="nd-msg nd-msg--mine nd-msg--first" aria-live="polite">
              <div className="nd-msg__main">
                <div className="nd-msg__bubble nd-msg__bubble--sending">
                  <p>{draft.body || draft.record?.title || 'Příloha'}</p>
                </div>
                <span className="nd-msg__status">{draft.files?.length ? 'Nahrávám…' : 'Odesílám…'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      {away && <IconButton className="nd-room__end" label="Na nejnovější zprávy" icon={<ChevronDown size={20} />} onClick={toEnd} />}
      {gone ? (
        <p className="nd-room__gone">Tento člen už v domácnosti není, napsat mu nejde.</p>
      ) : (
        <Composer
          conversation={c.id}
          reply={reply}
          editing={editing}
          nameOf={nameOf}
          onSend={send}
          onEdit={(body) => act(() => editMessage(editing!.id, body))}
          onCancel={cancel}
          onTyping={notify}
        />
      )}
      {menu && (
        <MessageSheet
          message={items.find((m) => m.id === menu.id) ?? menu}
          conversation={c}
          me={me}
          nameOf={nameOf}
          onReact={onReact}
          onReply={(m) => (setEditing(null), setReply(m))}
          onEdit={(m) => (setReply(null), setEditing(m))}
          onClose={() => setMenu(null)}
        />
      )}
      {photo && <PhotoViewer file={photo} onClose={() => setPhoto(null)} />}
      {dialog === 'settings' && <RoomSettings conversation={c} members={members} onClose={() => setDialog(null)} />}
      <Modal open={dialog === 'pinned'} title="Připnuté zprávy" onClose={() => setDialog(null)}>
        <ul className="nd-rows">
          {pinned.map((m) => (
            <li key={m.id}>
              <button type="button" className="nd-row nd-row--button" onClick={() => (setDialog(null), setTarget(m.id))}>
                <span className="nd-row__text nd-row__text--wrap">
                  <strong>{messageText(m)}</strong>
                  <span>{[nameOf(m.author_id), lastTime(m.created_at)].join(' · ')}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </section>
  );
}
