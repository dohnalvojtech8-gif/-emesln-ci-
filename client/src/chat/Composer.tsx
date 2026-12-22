import { Camera, File as FileIcon, Image, Link2, Mic, Plus, Send, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Draft, Message, RecordLink } from '../api/chat';
import { useCurrentUser } from '../auth/AuthContext';
import { IconButton, Modal } from '../components';
import { useToast } from '../hooks/useToast';
import { clock, messageText, recordKind } from './messages';
import { RecordPicker } from './RecordPicker';
import { canRecord, useRecorder } from './useRecorder';

const MAX_FILES = 10;
/** Rozepsaný text zůstane i po přepnutí do jiné konverzace. */
const drafts = new Map<string, string>();

function FileChip({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const created = URL.createObjectURL(file);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  return (
    <li>
      {url ? <img src={url} alt="" /> : <FileIcon size={18} aria-hidden />}
      <span>{file.name}</span>
      <IconButton variant="ghost" label={`Odebrat: ${file.name}`} icon={<X size={15} />} onClick={onRemove} />
    </li>
  );
}

export interface ComposerProps {
  conversation: string;
  reply: Message | null;
  editing: Message | null;
  nameOf: (id: string | null) => string;
  onSend: (draft: Draft) => Promise<boolean>;
  onEdit: (body: string) => Promise<boolean>;
  /** Zruší odpověď nebo úpravu. */
  onCancel: () => void;
  onTyping: (on: boolean) => void;
}

/** Psaní zprávy: text, fotky, video, dokumenty, hlas a odkaz na záznam. */
export function Composer({ conversation, reply, editing, nameOf, onSend, onEdit, onCancel, onTyping }: ComposerProps) {
  const toast = useToast();
  // Na společném zařízení nesmí rozepsaný text uvidět jiný přihlášený člen.
  const draftKey = `${useCurrentUser().id}:${conversation}`;
  const [text, setText] = useState(drafts.get(draftKey) ?? '');
  const [files, setFiles] = useState<File[]>([]);
  const [record, setRecord] = useState<RecordLink | null>(null);
  const [adding, setAdding] = useState<'menu' | 'record' | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const documents = useRef<HTMLInputElement>(null);
  const voice = useRecorder({ onDone: (file) => void onSend({ body: '', reply: reply?.id, files: [file] }), onError: (message) => toast(message, 'error') });

  const change = (value: string) => {
    setText(value);
    if (!editing) drafts.set(draftKey, value);
  };
  useEffect(() => {
    setText(editing ? editing.body : (drafts.get(draftKey) ?? ''));
    if (editing || reply) field.current?.focus();
  }, [editing, reply, draftKey]);
  // Pole roste s textem, nejvýš na šest řádků.
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [text, voice.seconds]);

  const ready = Boolean(text.trim() || files.length || record);
  const send = async () => {
    if (!ready) return;
    field.current?.focus();
    if (editing) {
      if (!text.trim() || !(await onEdit(text))) return;
      onCancel();
      return;
    }
    const draft: Draft = { body: text.trim(), reply: reply?.id, record, files };
    // Pole je hned volné pro další zprávu. Když odeslání selže, obsah se vrátí.
    change('');
    setFiles([]);
    setRecord(null);
    onCancel();
    onTyping(false);
    if (await onSend(draft)) return;
    setText((now) => now || text);
    drafts.set(draftKey, text);
    setFiles(files);
    setRecord(record);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    // Na dotykovém telefonu je Enter nový řádek, na počítači posílá.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      void send();
    }
    if (e.key === 'Escape' && (reply || editing)) onCancel();
  };
  const pick = (list: FileList | null) => {
    const added = [...(list ?? [])];
    if (files.length + added.length > MAX_FILES) toast(`Najednou jde poslat nejvýš ${MAX_FILES} souborů.`, 'error');
    setFiles([...files, ...added].slice(0, MAX_FILES));
    field.current?.focus();
  };
  const choose = (input: HTMLInputElement | null) => {
    setAdding(null);
    input?.click();
  };

  const context = editing ?? reply;
  const kind = record && recordKind(record.link);
  return (
    <div className="nd-composer">
      {context && (
        <div className="nd-composer__context">
          <span>
            <strong>{editing ? 'Úprava zprávy' : `Odpověď: ${nameOf(context.author_id)}`}</strong>
            <span>{messageText(context)}</span>
          </span>
          <IconButton variant="ghost" label={editing ? 'Zrušit úpravu' : 'Zrušit odpověď'} icon={<X size={18} />} onClick={onCancel} />
        </div>
      )}
      {!editing && (files.length > 0 || (record && kind)) && (
        <ul className="nd-composer__files" aria-label="Přílohy">
          {record && kind && (
            <li>
              <kind.icon size={18} aria-hidden />
              <span>{record.title}</span>
              <IconButton variant="ghost" label={`Odebrat: ${record.title}`} icon={<X size={15} />} onClick={() => setRecord(null)} />
            </li>
          )}
          {files.map((file, i) => (
            <FileChip key={`${file.name}${file.size}${i}`} file={file} onRemove={() => setFiles(files.filter((f) => f !== file))} />
          ))}
        </ul>
      )}
      {voice.seconds !== null ? (
        <div className="nd-composer__row" role="status">
          <IconButton variant="ghost" label="Zahodit nahrávku" icon={<Trash2 size={20} />} onClick={voice.cancel} />
          <span className="nd-composer__rec">
            <i aria-hidden /> Nahrávám {clock(voice.seconds)}
          </span>
          <IconButton variant="primary" label="Poslat hlasovou zprávu" icon={<Send size={18} />} onClick={voice.send} />
        </div>
      ) : (
        <div className="nd-composer__row">
          {!editing && <IconButton variant="ghost" label="Přidat přílohu" icon={<Plus size={22} />} onClick={() => setAdding('menu')} />}
          <textarea
            ref={field}
            className="nd-field__control"
            rows={1}
            maxLength={4000}
            aria-label="Zpráva"
            placeholder="Napiš zprávu"
            value={text}
            onChange={(e) => {
              change(e.target.value);
              if (!editing && e.target.value.trim()) onTyping(true);
            }}
            onKeyDown={onKeyDown}
            onPaste={(e) => e.clipboardData.files.length && !editing && pick(e.clipboardData.files)}
          />
          {ready || editing || !canRecord() ? (
            <IconButton variant="primary" label={editing ? 'Uložit úpravu' : 'Poslat'} icon={<Send size={18} />} disabled={!ready} onClick={() => void send()} />
          ) : (
            <IconButton variant="ghost" label="Nahrát hlasovou zprávu" icon={<Mic size={20} />} onClick={() => void voice.start()} />
          )}
        </div>
      )}
      <input ref={camera} type="file" hidden accept="image/*" capture="environment" aria-label="Vyfotit" onChange={(e) => (pick(e.target.files), (e.target.value = ''))} />
      <input ref={gallery} type="file" hidden multiple accept="image/*,video/mp4,video/webm,video/quicktime" aria-label="Fotka nebo video" onChange={(e) => (pick(e.target.files), (e.target.value = ''))} />
      <input ref={documents} type="file" hidden multiple accept="application/pdf,text/plain" aria-label="Dokument" onChange={(e) => (pick(e.target.files), (e.target.value = ''))} />
      <Modal open={adding === 'menu'} title="Přidat do zprávy" onClose={() => setAdding(null)}>
        <div className="nd-menu-list">
          <button type="button" onClick={() => choose(camera.current)}>
            <Camera size={18} aria-hidden /> Vyfotit
          </button>
          <button type="button" onClick={() => choose(gallery.current)}>
            <Image size={18} aria-hidden /> Fotka nebo video
          </button>
          <button type="button" onClick={() => choose(documents.current)}>
            <FileIcon size={18} aria-hidden /> Dokument PDF nebo text
          </button>
          <button type="button" onClick={() => setAdding('record')}>
            <Link2 size={18} aria-hidden /> Záznam z aplikace
          </button>
        </div>
      </Modal>
      {adding === 'record' && (
        <RecordPicker
          onClose={() => setAdding(null)}
          onPick={(r) => {
            setRecord(r);
            setAdding(null);
            field.current?.focus();
          }}
        />
      )}
    </div>
  );
}
