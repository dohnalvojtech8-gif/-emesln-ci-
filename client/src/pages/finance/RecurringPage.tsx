import { CalendarClock, Check, Plus, Repeat, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { awaitsVote, pendingTerms, useCategories, useRecurring, useUpcoming, voteRecurring, type RecurringWithVotes } from '../../api/finance';
import { useMemberName } from '../../api/hooks';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Card, EmptyState, ErrorState, FormField, LoadingState, Pill } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { FormModal } from '../../finance/FormModal';
import { repeatLabel } from '../../finance/RecurringForm';
import { CategoryIcon } from '../../finance/TransactionRow';
import { useAction } from '../../hooks/useAction';
import { formatDate, formatDay, todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

const STATUS: Record<string, { label: string; tone?: 'success' | 'danger' | 'orange' | 'violet' }> = {
  proposed: { label: 'Čeká na schválení', tone: 'violet' },
  active: { label: 'Platí', tone: 'success' },
  paused: { label: 'Pozastaveno', tone: 'orange' },
  rejected: { label: 'Odmítnuto', tone: 'danger' },
  ended: { label: 'Ukončeno' },
};
export const RecurringPill = ({ payment }: { payment: RecurringWithVotes }) => (
  <Pill tone={payment.proposal ? 'violet' : STATUS[payment.status]?.tone}>{payment.proposal ? 'Navržená změna' : STATUS[payment.status]?.label}</Pill>
);

/** Návrh, o kterém se hlasuje: podmínky, kdo už rozhodl a tlačítka. */
export function ProposalCard({ payment: p }: { payment: RecurringWithVotes }) {
  const user = useCurrentUser();
  const nameOf = useMemberName();
  const open = useOpenAction();
  const { busy, run } = useAction();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const terms = pendingTerms(p);
  if (!terms) return null;
  const votes = p.votes.filter((v) => v.round === p.round);
  const mine = terms.shares.find((s) => s.user_id === user.id);
  const canVote = awaitsVote(p, user.id) || votes.some((v) => v.user_id === user.id && v.decision === 'change');
  const changed = p.proposal && p.amount !== terms.amount;
  return (
    <Card title={`${p.proposal ? 'Změna: ' : ''}${terms.title}`} icon={<Repeat size={18} />} detailTo={`/finance/pravidelne/${p.id}`}>
      <p className="nd-lead">
        <strong>
          {formatMoney(terms.amount)} · {repeatLabel(terms.unit, terms.every).toLowerCase()}
        </strong>
        <span>
          Navrhuje {nameOf(terms.proposed_by)}, od {formatDate(terms.start_on)}
          {changed && `, dosud ${formatMoney(p.amount)}`}
        </span>
        {mine && <span>Tvůj podíl: {formatMoney(mine.amount)}</span>}
      </p>
      <ul className="nd-votes">
        {terms.shares.map((s) => {
          const vote = votes.find((v) => v.user_id === s.user_id);
          return (
            <li key={s.user_id}>
              <span>
                {nameOf(s.user_id)}, {formatMoney(s.amount)}
                {vote?.note && <em>„{vote.note}“</em>}
              </span>
              <Pill tone={vote ? (vote.decision === 'approved' ? 'success' : vote.decision === 'rejected' ? 'danger' : 'orange') : undefined}>
                {vote ? (vote.decision === 'approved' ? 'Souhlasí' : vote.decision === 'rejected' ? 'Odmítá' : 'Chce změnu') : 'Čeká se'}
              </Pill>
            </li>
          );
        })}
      </ul>
      <div className="nd-actions">
        {canVote && (
          <>
            <Button variant="primary" loading={busy} icon={<Check size={16} />} onClick={() => void run(() => voteRecurring(p.id, 'approved'), 'Schváleno.')}>
              Schválit
            </Button>
            <Button onClick={() => setAsking(true)}>Chci změnu</Button>
            <Button variant="danger" loading={busy} icon={<X size={16} />} onClick={() => void run(() => voteRecurring(p.id, 'rejected'), 'Odmítnuto.')}>
              Odmítnout
            </Button>
          </>
        )}
        <Button variant="ghost" onClick={() => open({ kind: 'recurring', edit: p })}>
          Upravit návrh
        </Button>
      </div>
      {asking && (
        <FormModal
          title="Co navrhuješ změnit?"
          submit="Odeslat"
          busy={busy}
          onClose={() => setAsking(false)}
          onSubmit={() => void run(() => voteRecurring(p.id, 'change', note), 'Vzkaz je odeslaný.').then((ok) => ok && setAsking(false))}
        >
          <FormField as="textarea" label="Vzkaz ostatním" value={note} maxLength={500} placeholder="Třeba: stačí levnější tarif" onChange={(e) => setNote(e.target.value)} />
          <p className="nd-muted nd-small">Kdokoli pak může návrh upravit a poslat znovu ke schválení. Konkrétní částky můžeš navrhnout rovnou přes „Upravit návrh“.</p>
        </FormModal>
      )}
    </Card>
  );
}

export function RecurringPage() {
  const user = useCurrentUser();
  const open = useOpenAction();
  const payments = useRecurring();
  const categories = useCategories().data ?? [];
  const planned = useUpcoming().data ?? [];
  const nextOf = (id: string) => planned.find((t) => t.recurring_id === id && t.due_on! >= todayISO())?.due_on;

  if (payments.isPending) return <LoadingState rows={6} />;
  if (payments.isError) return <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />;
  const all = payments.data;
  const pending = all.filter((p) => pendingTerms(p));
  const rest = all.filter((p) => p.status !== 'proposed').sort((a, b) => Number(a.status === 'ended') - Number(b.status === 'ended'));
  const groups = [
    { title: 'Společné', rows: rest.filter((p) => p.household_id) },
    { title: 'Moje', rows: rest.filter((p) => !p.household_id && p.owner_id === user.id) },
    { title: 'Sdílené se mnou', rows: rest.filter((p) => !p.household_id && p.owner_id !== user.id) },
  ].filter((g) => g.rows.length);

  return (
    <>
      <div className="nd-toolbar">
        <p className="nd-muted nd-small">Platby, které se opakují. Aplikace je připraví sama a připomene splatnost.</p>
        <Button variant="primary" icon={<Plus size={16} />} onClick={() => open({ kind: 'recurring' })}>
          Pravidelná platba
        </Button>
      </div>
      {pending.map((p) => (
        <ProposalCard key={p.id} payment={p} />
      ))}
      {!all.length && (
        <Card>
          <EmptyState icon={<CalendarClock size={20} />} title="Zatím žádná pravidelná platba" text="Přidej třeba nájem, tarif nebo předplatné." action={<Button onClick={() => open({ kind: 'recurring' })}>Přidat</Button>} />
        </Card>
      )}
      {groups.map((g) => (
        <Card key={g.title} title={g.title}>
          <ul className="nd-rows">
            {g.rows.map((p) => {
              const next = nextOf(p.id);
              return (
                <li key={p.id}>
                  <Link to={`/finance/pravidelne/${p.id}`} className={`nd-row${p.status === 'ended' ? ' nd-row--cancelled' : ''}`}>
                    <CategoryIcon category={categories.find((c) => c.id === p.category_id)} tone={p.type === 'income' ? 'green' : undefined} />
                    <span className="nd-row__text">
                      <strong>{p.title}</strong>
                      <span>
                        {repeatLabel(p.unit, p.every)}
                        {next && ` · další ${formatDay(next).toLowerCase()}`}
                      </span>
                    </span>
                    <span className="nd-row__end">
                      <strong className={p.type === 'income' ? 'nd-success' : undefined}>{formatMoney(p.amount)}</strong>
                      {(p.status !== 'active' || p.proposal) && <RecurringPill payment={p} />}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
    </>
  );
}
