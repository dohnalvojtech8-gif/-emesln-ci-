import { useState } from 'react';
import { addDocument, DOCUMENT_KINDS, fileTitle, updateDocument, type FileKind, type FileRow } from '../api/files';
import type { Sharing } from '../api/finance';
import { useCurrentUser } from '../auth/AuthContext';
import { FormField } from '../components';
import { PhotoField } from '../files/PhotoField';
import { SharingField, sharingError } from '../finance/fields';
import { FormModal } from '../finance/FormModal';
import { useAction } from '../hooks/useAction';

const EXPIRES: FileKind[] = ['contract', 'warranty', 'insurance'];

export function DocumentForm({ edit, onClose }: { edit?: FileRow; onClose: () => void }) {
  const user = useCurrentUser();
  const { busy, run } = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(edit?.title ?? '');
  const [kind, setKind] = useState<FileKind>((edit?.kind as FileKind) ?? 'contract');
  const [validUntil, setValidUntil] = useState(edit?.valid_until ?? '');
  const [sharing, setSharing] = useState<Sharing>({ visibility: edit?.visibility ?? 'private', allowed: edit?.allowed_user_ids ?? [] });
  const [note, setNote] = useState(edit?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const attached = edit?.entity_id != null;

  const submit = async () => {
    if (!edit && !file) return setError('Vyber soubor nebo vyfoť dokument.');
    if (!title.trim()) return setError('Napiš název.');
    const problem = sharingError(sharing, false);
    if (problem) return setError(problem);
    setError(null);
    const input = { title, kind, validUntil: validUntil || null, note, sharing };
    if (await run(() => (edit ? updateDocument(edit.id, input) : addDocument(user.id, file!, input)), edit ? 'Změny jsou uložené.' : 'Dokument je uložený.')) onClose();
  };
  return (
    <FormModal title={edit ? 'Upravit dokument' : 'Nový dokument'} submit={edit ? 'Uložit změny' : 'Uložit dokument'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      {!edit && (
        <PhotoField
          label="Dokument"
          value={file}
          onChange={(f) => {
            setFile(f);
            // Název z fotoaparátu nic neříká, z PDF obvykle ano.
            if (f && !title && !f.type.startsWith('image/')) setTitle(fileTitle(f));
          }}
        />
      )}
      <FormField label="Název" value={title} maxLength={120} autoComplete="off" placeholder="Třeba smlouva na elektřinu" onChange={(e) => setTitle(e.target.value)} />
      <fieldset className="nd-fieldset">
        <legend className="nd-field__label">Druh</legend>
        <div className="nd-chips">
          {(Object.keys(DOCUMENT_KINDS) as (keyof typeof DOCUMENT_KINDS)[]).map((k) => (
            <button key={k} type="button" className="nd-chip" aria-pressed={k === kind} onClick={() => setKind(k)}>
              {DOCUMENT_KINDS[k]}
            </button>
          ))}
        </div>
      </fieldset>
      {(EXPIRES.includes(kind) || validUntil) && <FormField label="Platí do (nepovinné)" type="date" value={validUntil} hint="Připomenu ti to měsíc předem a ukáže se to v kalendáři." onChange={(e) => setValidUntil(e.target.value)} />}
      {attached ? <p className="nd-muted nd-small">Dokument je přiložený k záznamu, vidí ho každý, kdo vidí ten záznam.</p> : <SharingField value={sharing} onChange={setSharing} />}
      <FormField as="textarea" label="Poznámka" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
    </FormModal>
  );
}
