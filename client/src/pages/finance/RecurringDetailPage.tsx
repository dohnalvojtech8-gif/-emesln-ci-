import { Pause, Pencil, Play, Square } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { setRecurringStatus, sharesOf, useAccounts, useCategories, useRecurring } from '../../api/finance';
import { useAudit, useMemberName, useMembers } from '../../api/hooks';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { DetailBar } from '../../chat/DetailBar';
import { ActivityTimeline, Button, Card, EmptyState, ErrorState, LoadingState, Modal } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { repeatLabel } from '../../finance/RepeatField';
import { useAction } from '../../hooks/useAction';
import { formatDate } from '../../lib/dates';
import { formatDateTime } from '../../lib/format';
import { formatMoney } from '../../lib/money';
import { ProposalCard, RecurringPill } from './RecurringPage';

const DECISIONS = { approved: 'Souhlasí', rejected: 'Odmítá', change: 'Chce změnu' } as const;

export function RecurringDetailPage() {
  const { id = '' } = useParams();
  const user = useCurrentUser();
  const household = useHousehold();
  const nameOf = useMemberName();
  const members = useMembers().data ?? [];
  const open = useOpenAction();
  const { busy, run } = useAction();
  const [ending, setEnding] = useState(false);
  const payments = useRecurring();
  const category = useCategories().data;
  const account = useAccounts().data;
  const audit = useAudit({ entityId: id, limit: 50 });

  if (payments.isPending) return <LoadingState rows={6} />;
  if (payments.isError) return <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />;
  const p = payments.data.find((x) => x.id === id);
  if (!p) return <EmptyState title="Platba nebyla nalezena" action={<Link className="nd-link" to="/finance/pravidelne">Zpět na pravidelné platby</Link>} />;

  const shares = sharesOf(p);
  const shared = p.household_id !== null;
  const canManage = p.owner_id === user.id || (shared && (household.role === 'admin' || shares.some((s) => s.user_id === user.id)));
  const set = (status: 'active' | 'paused' | 'ended', done: string) => run(() => setRecurringStatus(p.id, status), done);
  const facts: [string, string | null | undefined][] = [
    ['Opakování', repeatLabel(p.unit, p.every)],
    ['Začátek', formatDate(p.start_on)],
    ['Konec', p.end_on && formatDate(p.end_on)],
    ['Kategorie', category?.find((c) => c.id === p.category_id)?.name],
    ['Účet', account?.find((a) => a.id === p.account_id)?.name],
    [shared ? 'Návrh od' : 'Vlastník', nameOf(p.owner_id)],
    ['Vytvořeno', formatDateTime(p.created_at)],
    ['Poznámka', p.note],
  ];

  return (
    <>
      <DetailBar to="/finance/pravidelne" back="Zpět na pravidelné platby" record={{ link: `/finance/pravidelne/${p.id}`, title: p.title }} />
      <ProposalCard payment={p} />
      <Card>
        <div className="nd-detail-head">
          <div>
            <h2 className="nd-detail-head__title">{p.title}</h2>
            <div className="nd-detail-head__amount">
              <strong>{formatMoney(p.amount)}</strong>
              <RecurringPill payment={p} />
            </div>
          </div>
          {canManage && p.status !== 'ended' && (
            <div className="nd-actions">
              <Button icon={<Pencil size={16} />} onClick={() => open({ kind: 'recurring', edit: p })}>
                {shared ? 'Navrhnout změnu' : 'Upravit'}
              </Button>
              {p.status === 'active' && (
                <Button loading={busy} icon={<Pause size={16} />} onClick={() => void set('paused', 'Platba je pozastavená.')}>
                  Pozastavit
                </Button>
              )}
              {p.status === 'paused' && (
                <Button loading={busy} icon={<Play size={16} />} onClick={() => void set('active', 'Platba zase běží.')}>
                  Obnovit
                </Button>
              )}
              <Button variant="danger" icon={<Square size={16} />} onClick={() => setEnding(true)}>
                Ukončit
              </Button>
            </div>
          )}
        </div>
        <dl className="nd-facts">
          {facts.map(([label, value]) =>
            value ? (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
        {shares.length > 0 && (
          <ul className="nd-votes">
            {shares.map((s) => (
              <li key={s.user_id}>
                <span>{nameOf(s.user_id)}</span>
                <strong>{formatMoney(s.amount)}</strong>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {p.votes.length > 0 && (
        <Card title="Schvalování">
          <ul className="nd-votes">
            {[...p.votes].reverse().map((v) => (
              <li key={`${v.round}${v.user_id}`}>
                <span>
                  {nameOf(v.user_id)}: {DECISIONS[v.decision]}
                  {v.note && <em>„{v.note}“</em>}
                </span>
                <span className="nd-muted nd-small">{formatDateTime(v.at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Historie platby">{audit.data?.items.length ? <ActivityTimeline items={audit.data.items} members={members} details /> : <p className="nd-muted nd-small">Zatím žádné změny.</p>}</Card>
      <Modal
        open={ending}
        title="Ukončit platbu?"
        onClose={() => setEnding(false)}
        footer={
          <>
            <Button onClick={() => setEnding(false)}>Nechat</Button>
            <Button variant="danger" loading={busy} onClick={() => void set('ended', 'Platba je ukončená.').then((ok) => ok && setEnding(false))}>
              Ukončit
            </Button>
          </>
        }
      >
        <p>Další termíny se už nepřipraví a budoucí nezaplacené se stornují. Zaplacené zůstanou. Vrátit to nejde.</p>
      </Modal>
    </>
  );
}
