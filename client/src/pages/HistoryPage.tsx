import { History } from 'lucide-react';
import { useState } from 'react';
import { useAudit, useMembers } from '../api/hooks';
import { Card, DataTable, EmptyState, ErrorState, LoadingState, operationLabel, Pill, Segmented, type Column } from '../components';
import type { AuditItem } from '../api/types';
import { describeChanges } from '../lib/audit';
import { displayName, formatDateTime } from '../lib/format';

type Scope = 'all' | 'shared' | 'private';

function ValueChange({ item }: { item: AuditItem }) {
  // U nového záznamu není co porovnávat, vše podstatné je v popisu.
  const changes = item.before ? describeChanges(item.before, item.after) : [];
  if (!changes.length) return <span className="nd-muted">–</span>;
  return (
    <span className="nd-changes">
      {changes.map((c) => (
        <span key={c.label}>
          <span className="nd-muted">{c.label}: </span>
          {c.from} <span className="nd-muted">změněno na</span> {c.to}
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
  const byId = new Map((members.data ?? []).map((m) => [m.id, m]));

  const columns: Column<AuditItem>[] = [
    { key: 'at', header: 'Datum a čas', render: (r) => formatDateTime(r.at), width: '170px' },
    { key: 'user', header: 'Uživatel', render: (r) => { const who = r.userId ? byId.get(r.userId) : undefined; return who ? displayName(who) : '–'; } },
    { key: 'op', header: 'Operace', render: (r) => operationLabel(r.operation) },
    { key: 'summary', header: 'Popis', render: (r) => r.summary || '–' },
    { key: 'change', header: 'Co se změnilo', render: (r) => <ValueChange item={r} /> },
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
