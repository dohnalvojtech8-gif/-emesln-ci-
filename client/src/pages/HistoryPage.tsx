import { History } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAudit, useMembers } from '../api/hooks';
import { Card, DataTable, EmptyState, ErrorState, LoadingState, operationLabel, Pill, Segmented, type Column } from '../components';
import type { AuditItem } from '../api/types';
import { useRealtime } from '../hooks/useRealtime';
import { displayName, formatDateTime } from '../lib/format';

type Scope = 'all' | 'shared' | 'private';

function ValueChange({ item }: { item: AuditItem }) {
  if (!item.before && !item.after) return <span className="nd-muted">–</span>;
  const fmt = (v: unknown) => (v === null || v === undefined ? '–' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  const keys = Object.keys({ ...(item.before as object), ...(item.after as object) });
  return (
    <span style={{ fontSize: 'var(--nd-fs-xs)', display: 'flex', flexDirection: 'column', gap: 2 }}>
      {keys.slice(0, 4).map((k) => (
        <span key={k}>
          <span className="nd-muted">{k}: </span>
          <span style={{ color: 'var(--nd-danger)' }}>{fmt((item.before as Record<string, unknown> | null)?.[k])}</span>
          {' → '}
          <span style={{ color: 'var(--nd-success)' }}>{fmt((item.after as Record<string, unknown> | null)?.[k])}</span>
        </span>
      ))}
    </span>
  );
}

export function HistoryPage() {
  const [scope, setScope] = useState<Scope>('all');
  const [page, setPage] = useState(1);
  const audit = useAudit({ scope, page, limit: 25 });
  const members = useMembers();
  const { markActivitySeen } = useRealtime();
  const byId = new Map((members.data ?? []).map((m) => [m.id, m]));

  useEffect(() => {
    markActivitySeen();
  }, [markActivitySeen, audit.data]);

  const columns: Column<AuditItem>[] = [
    { key: 'at', header: 'Datum a čas', render: (r) => formatDateTime(r.at), width: '170px' },
    { key: 'user', header: 'Uživatel', render: (r) => (byId.get(r.userId) ? displayName(byId.get(r.userId)!) : '–') },
    { key: 'op', header: 'Operace', render: (r) => operationLabel(r.operation) },
    { key: 'summary', header: 'Popis', render: (r) => r.summary || '–' },
    { key: 'change', header: 'Původní → nová hodnota', render: (r) => <ValueChange item={r} /> },
    {
      key: 'scope',
      header: 'Viditelnost',
      render: (r) => <Pill tone={r.scope === 'shared' ? 'success' : 'violet'}>{r.scope === 'shared' ? 'Společné' : 'Soukromé'}</Pill>,
    },
  ];

  return (
    <div className="nd-page">
      <Card
        title="Historie změn"
        icon={<History size={18} />}
        actions={
          <Segmented<Scope>
            label="Filtr historie"
            value={scope}
            onChange={(v) => {
              setScope(v);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'Vše' },
              { value: 'shared', label: 'Společné' },
              { value: 'private', label: 'Moje soukromé' },
            ]}
          />
        }
      >
        <p className="nd-muted" style={{ fontSize: 'var(--nd-fs-sm)' }}>
          Auditní záznamy nelze upravit ani smazat. Opravy se zapisují jako nové události.
        </p>
        {audit.isPending && <LoadingState rows={6} />}
        {audit.isError && <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />}
        {audit.data && (
          <DataTable
            caption="Historie změn"
            columns={columns}
            rows={audit.data.items}
            rowKey={(r) => r.eventId}
            empty={<EmptyState title="Žádné záznamy" text="V tomto filtru zatím nic není." />}
            pagination={{ page: audit.data.page, limit: audit.data.limit, total: audit.data.total, onPage: setPage }}
          />
        )}
      </Card>
    </div>
  );
}
