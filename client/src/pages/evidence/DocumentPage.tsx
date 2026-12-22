import { Download, FileText, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DOCUMENT_KINDS, isImage, removeFile, useDocuments, type FileItem } from '../../api/files';
import { useAudit, useMemberName, useMembers } from '../../api/hooks';
import { VISIBILITY_LABELS } from '../../api/types';
import { useCurrentUser } from '../../auth/AuthContext';
import { DetailBar } from '../../chat/DetailBar';
import { ActivityTimeline, Button, Card, EmptyState, ErrorState, LoadingState, Modal, Pill } from '../../components';
import { Facts } from '../../evidence/PhotoCard';
import { useOpenAction } from '../../finance/actions';
import { useAction } from '../../hooks/useAction';
import { formatDate } from '../../lib/dates';
import { formatDateTime } from '../../lib/format';

const RECORD: Record<string, [string, (id: string) => string]> = {
  transaction: ['platbě', (id) => `/finance/zaznam/${id}`],
  event: ['události', (id) => `/kalendar/${id}`],
  goal: ['cíli', (id) => `/cile/${id}`],
  item: ['věci z majetku', (id) => `/evidence/majetek/${id}`],
  repair: ['opravě', (id) => `/evidence/opravy/${id}`],
  purchase: ['nákupu', (id) => `/evidence/nakup/${id}`],
};
const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} kB` : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

export function DocumentPage() {
  const { id = '' } = useParams();
  const user = useCurrentUser();
  const nameOf = useMemberName();
  const members = useMembers().data ?? [];
  const navigate = useNavigate();
  const open = useOpenAction();
  const { busy, run } = useAction();
  const [removing, setRemoving] = useState(false);
  const docs = useDocuments();
  const audit = useAudit({ entityId: id, limit: 50 });
  if (docs.isPending) return <LoadingState rows={6} />;
  if (docs.isError) return <ErrorState error={docs.error} onRetry={() => void docs.refetch()} />;
  const d: FileItem | undefined = docs.data.find((x) => x.id === id);
  if (!d) return <EmptyState title="Dokument nebyl nalezen" action={<Link className="nd-link" to="/evidence/dokumenty">Zpět na dokumenty</Link>} />;
  const record = d.entity_type && d.entity_id ? RECORD[d.entity_type] : null;
  const own = d.owner_id === user.id;
  return (
    <>
      <DetailBar to="/evidence/dokumenty" back="Zpět na dokumenty" record={{ link: `/evidence/dokumenty/${d.id}`, title: d.title }} />
      <Card>
        <div className="nd-detail-head">
          <div>
            <h2 className="nd-detail-head__title">{d.title}</h2>
            <div className="nd-detail-head__amount">
              <Pill tone="violet">{DOCUMENT_KINDS[d.kind as keyof typeof DOCUMENT_KINDS]}</Pill>
              <span className="nd-muted nd-small">{size(d.size)}</span>
            </div>
          </div>
          <div className="nd-actions">
            {d.url && (
              <a className="nd-btn nd-btn--primary" href={d.url} target="_blank" rel="noreferrer">
                <Download size={16} aria-hidden /> Otevřít
              </a>
            )}
            {own && (
              <Button icon={<Pencil size={16} />} onClick={() => open({ kind: 'document', edit: d })}>
                Upravit
              </Button>
            )}
            {own && (
              <Button variant="danger" icon={<Trash2 size={16} />} onClick={() => setRemoving(true)}>
                Smazat
              </Button>
            )}
          </div>
        </div>
        {isImage(d) && d.url ? (
          <a href={d.url} target="_blank" rel="noreferrer">
            <img className="nd-docpreview" src={d.url} alt={d.title} />
          </a>
        ) : (
          <span className="nd-muted">
            <FileText size={40} aria-hidden />
          </span>
        )}
        <Facts
          list={[
            ['Platí do', d.valid_until && formatDate(d.valid_until)],
            ['Patří k', record && <Link className="nd-link" to={record[1](d.entity_id!)}>Otevřít záznam: {record[0]}</Link>],
            ['Nahrání', `${nameOf(d.owner_id)}, ${formatDateTime(d.created_at)}`],
            ['Kdo to vidí', record ? 'Kdo vidí připojený záznam' : d.visibility === 'selected' ? [d.owner_id, ...d.allowed_user_ids].map(nameOf).join(', ') : d.visibility === 'shared' ? 'Celá domácnost' : VISIBILITY_LABELS[d.visibility]],
            ['Poznámka', d.note],
          ]}
        />
      </Card>
      {!!audit.data?.items.length && (
        <Card title="Historie dokumentu">
          <ActivityTimeline items={audit.data.items} members={members} details />
        </Card>
      )}
      <Modal
        open={removing}
        title="Smazat dokument?"
        onClose={() => setRemoving(false)}
        footer={
          <>
            <Button onClick={() => setRemoving(false)}>Nechat</Button>
            <Button variant="danger" loading={busy} onClick={() => void run(() => removeFile(d), 'Dokument je smazaný.').then((ok) => ok && navigate('/evidence/dokumenty', { replace: true }))}>
              Smazat
            </Button>
          </>
        }
      >
        <p>Soubor zmizí všem, kdo ho vidí. Vrátit to nejde.</p>
      </Modal>
    </>
  );
}
