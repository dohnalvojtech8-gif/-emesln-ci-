import { Ellipsis, FileText, Pin } from 'lucide-react';
import { memo } from 'react';
import { Link } from 'react-router-dom';
import type { Emoji, Message } from '../api/chat';
import { isImage, type FileItem } from '../api/files';
import type { Member } from '../api/types';
import { IconButton, ProfileAvatar } from '../components';
import { displayName } from '../lib/format';
import { linkParts, messageText, messageTime, recordKind } from './messages';
import { VoicePlayer } from './VoicePlayer';

function Attachment({ file, onPhoto }: { file: FileItem; onPhoto: (file: FileItem) => void }) {
  if (isImage(file))
    return (
      <button type="button" className="nd-msg__photo" aria-label={`Zvětšit: ${file.title}`} onClick={() => onPhoto(file)}>
        {file.url && <img src={file.url} alt={file.title} loading="lazy" />}
      </button>
    );
  if (file.mime.startsWith('audio/')) return <VoicePlayer file={file} />;
  if (file.mime.startsWith('video/')) return <video className="nd-msg__video" src={file.url ?? undefined} controls playsInline preload="metadata" aria-label={file.title} />;
  return (
    <a className="nd-msg__file" href={file.url ?? undefined} target="_blank" rel="noreferrer">
      <FileText size={20} aria-hidden />
      <span>{file.title}</span>
    </a>
  );
}

export interface MessageBubbleProps {
  message: Message;
  mine: boolean;
  /** První z řady zpráv téhož člena: ukáže se jméno a fotka. */
  first: boolean;
  /** V soukromé konverzaci je jasné, kdo píše. */
  named: boolean;
  author?: Member;
  nameOf: (id: string | null) => string;
  highlighted: boolean;
  status?: string;
  me: string;
  onMenu: (message: Message) => void;
  onReact: (message: Message, emoji: Emoji | null) => void;
  onQuote: (id: string) => void;
  onPhoto: (file: FileItem) => void;
}

export const MessageBubble = memo(function MessageBubble({ message: m, mine, first, named, author, nameOf, highlighted, status, me, onMenu, onReact, onQuote, onPhoto }: MessageBubbleProps) {
  const reactions = new Map<Emoji, string[]>();
  for (const r of m.reactions) reactions.set(r.emoji, [...(reactions.get(r.emoji) ?? []), r.user_id]);
  const name = author ? displayName(author) : nameOf(m.author_id);
  const record = m.link ? recordKind(m.link) : null;
  return (
    <li id={`zprava-${m.id}`} className={`nd-msg${mine ? ' nd-msg--mine' : ''}${first ? ' nd-msg--first' : ''}${highlighted ? ' nd-msg--target' : ''}`}>
      {!mine && named && <span className="nd-msg__avatar">{first && author && <ProfileAvatar person={author} size={30} />}</span>}
      <div className="nd-msg__main">
        {!mine && named && first && <span className="nd-msg__author">{name}</span>}
        <div className="nd-msg__line">
          <div className={`nd-msg__bubble${m.deleted_at ? ' nd-msg__bubble--deleted' : ''}`}>
            {m.quote && (
              <button type="button" className="nd-msg__quote" onClick={() => onQuote(m.quote!.id)}>
                <strong>{nameOf(m.quote.author_id)}</strong>
                <span>{messageText(m.quote)}</span>
              </button>
            )}
            {m.attachments.map((f) => (
              <Attachment key={f.id} file={f} onPhoto={onPhoto} />
            ))}
            {record && (
              <Link to={m.link!} className="nd-msg__record">
                <record.icon size={20} aria-hidden />
                <span>
                  <strong>{m.link_title}</strong>
                  <span>{record.label}</span>
                </span>
              </Link>
            )}
            {(m.body || m.deleted_at) && (
              <p>
                {m.deleted_at
                  ? 'Zpráva je smazaná'
                  : linkParts(m.body).map((part, i) =>
                      part.url ? (
                        <a key={i} href={part.url} target="_blank" rel="noreferrer noopener">
                          {part.text}
                        </a>
                      ) : (
                        part.text
                      ),
                    )}
              </p>
            )}
            <span className="nd-msg__meta">
              {m.pinned_at && <Pin size={12} aria-label="Připnuto" />}
              {m.edited_at && !m.deleted_at && 'upraveno'}
              <time dateTime={m.created_at}>{messageTime(m.created_at)}</time>
            </span>
          </div>
          {!m.deleted_at && <IconButton className="nd-msg__menu" variant="ghost" label={`Možnosti zprávy: ${messageText(m).slice(0, 40)}`} icon={<Ellipsis size={18} />} onClick={() => onMenu(m)} />}
        </div>
        {reactions.size > 0 && (
          <div className="nd-msg__reactions">
            {[...reactions].map(([emoji, users]) => {
              const own = users.includes(me);
              return (
                <button key={emoji} type="button" aria-pressed={own} aria-label={`${emoji} ${users.map(nameOf).join(', ')}`} title={users.map(nameOf).join(', ')} onClick={() => onReact(m, own ? null : emoji)}>
                  {emoji} {users.length > 1 && users.length}
                </button>
              );
            })}
          </div>
        )}
        {status && <span className="nd-msg__status">{status}</span>}
      </div>
    </li>
  );
});
