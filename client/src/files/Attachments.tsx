import { Camera, FileText, Paperclip, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { isImage, removeFile, uploadFile, useFiles, type FileEntity, type FileItem, type FileKind } from '../api/files';
import { useCurrentUser } from '../auth/AuthContext';
import { Button, Card, ErrorState, IconButton, LoadingState, Modal } from '../components';
import { useAction } from '../hooks/useAction';

/** Tlačítko, které vybere soubor nebo rovnou otevře fotoaparát. */
export function UploadButton({ entity, id, kind, label, camera, only = 'all', onDone }: { entity: FileEntity; id: string; kind: FileKind; label: string; camera?: boolean; only?: 'photo' | 'all'; onDone?: () => Promise<unknown> }) {
  const user = useCurrentUser();
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  return (
    <>
      <Button loading={busy} icon={only === 'photo' ? <Camera size={16} /> : <Paperclip size={16} />} onClick={() => input.current?.click()}>
        {label}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        multiple={only === 'all'}
        accept={only === 'photo' ? 'image/*' : 'image/*,application/pdf,text/plain'}
        capture={camera ? 'environment' : undefined}
        aria-label={label}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (!files.length) return;
          void run(
            async () => {
              for (const file of files) await uploadFile(user.id, file, { entity, id, kind });
              await onDone?.();
            },
            files.length > 1 ? 'Soubory jsou nahrané.' : 'Soubor je nahraný.',
          );
        }}
      />
    </>
  );
}

/** Fotka přes celou obrazovku. */
export function PhotoViewer({ file, onClose }: { file: FileItem; onClose: () => void }) {
  return (
    <div className="nd-viewer" role="dialog" aria-modal="true" aria-label={file.title} onClick={onClose}>
      {file.url && <img src={file.url} alt={file.title} />}
      <IconButton label="Zavřít fotku" icon={<X size={22} />} onClick={onClose} />
    </div>
  );
}

/** Fotky a dokumenty u záznamu. Vidí je každý, kdo vidí záznam; smazat je smí ten, kdo je nahrál. */
export function Attachments({ entity, id, kind = 'other', show = 'all', canAdd, title = 'Fotky a dokumenty' }: { entity: FileEntity; id: string; kind?: FileKind; show?: 'all' | 'photos' | 'documents'; canAdd: boolean; title?: string }) {
  const user = useCurrentUser();
  const files = useFiles(entity, id);
  const list = (files.data ?? []).filter((f) => show === 'all' || (f.kind === 'photo') === (show === 'photos'));
  const { busy, run } = useAction();
  const [shown, setShown] = useState<FileItem | null>(null);
  const [removing, setRemoving] = useState<FileItem | null>(null);
  if (!canAdd && !list.length) return null;
  return (
    <Card title={title} actions={canAdd && <UploadButton entity={entity} id={id} kind={kind} label="Přidat" only={show === 'photos' ? 'photo' : 'all'} />}>
      {files.isPending && <LoadingState rows={2} />}
      {files.isError && <ErrorState error={files.error} onRetry={() => void files.refetch()} />}
      {files.data && !list.length && <p className="nd-muted nd-small">Zatím tu nic není. Přidat jde {show === 'photos' ? 'fotku' : 'fotku nebo PDF'}.</p>}
      {list.length > 0 && (
        <ul className="nd-files">
          {list.map((f) => (
            <li key={f.id}>
              {isImage(f) ? (
                <button type="button" className="nd-files__open" aria-label={`Zvětšit: ${f.title}`} onClick={() => setShown(f)}>
                  {f.url && <img src={f.url} alt={f.title} loading="lazy" />}
                </button>
              ) : (
                <a className="nd-files__open" href={f.url ?? undefined} target="_blank" rel="noreferrer">
                  <FileText size={26} aria-hidden />
                  <span>{f.title}</span>
                </a>
              )}
              {f.owner_id === user.id && <IconButton label={`Smazat: ${f.title}`} icon={<Trash2 size={15} />} onClick={() => setRemoving(f)} />}
            </li>
          ))}
        </ul>
      )}
      {shown && <PhotoViewer file={shown} onClose={() => setShown(null)} />}
      <Modal
        open={removing !== null}
        title="Smazat soubor?"
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button onClick={() => setRemoving(null)}>Nechat</Button>
            <Button variant="danger" loading={busy} onClick={() => void run(() => removeFile(removing!), 'Soubor je smazaný.').then((ok) => ok && setRemoving(null))}>
              Smazat
            </Button>
          </>
        }
      >
        <p>Soubor zmizí všem, kdo ho vidí. Vrátit to nejde.</p>
      </Modal>
    </Card>
  );
}
