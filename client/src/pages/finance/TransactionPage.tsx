import { Ban, Check, Coins, Pencil, Repeat, Undo2 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { TYPE_LABELS, unpayShared, useAccounts, useCategories, useTransaction, type Transaction } from '../../api/finance';
import { useAudit, useMemberName, useMembers } from '../../api/hooks';
import { VISIBILITY_LABELS } from '../../api/types';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { DetailBar } from '../../chat/DetailBar';
import { ActivityTimeline, Button, Card, ErrorState, IconButton, LoadingState, Pill } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { ShareRow } from '../../finance/ShareRows';
import { MoneyText } from '../../finance/TransactionRow';
import { Attachments } from '../../files/Attachments';
import { useAction } from '../../hooks/useAction';
import { dueLabel, formatDate, todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

function StatusPill({ t }: { t: Transaction }) {
  if (t.status === 'cancelled') return <Pill tone="danger">Stornováno</Pill>;
  if (t.status === 'done') return <Pill tone="success">{t.bucket === 'income' ? 'Přišlo' : t.bucket === 'none' ? 'Provedeno' : 'Zaplaceno'}</Pill>;
  return t.due_on! < todayISO() ? <Pill tone="danger">Po splatnosti</Pill> : <Pill tone="orange">{t.bucket === 'income' ? 'Teprve přijde' : 'Nezaplaceno'}</Pill>;
}

export function TransactionPage() {
  const { id = '' } = useParams();
  const user = useCurrentUser();
  const household = useHousehold();
  const open = useOpenAction();
  const { busy, run } = useAction();
  const nameOf = useMemberName();
  const query = useTransaction(id);
  const members = useMembers().data ?? [];
  const category = useCategories().data;
  const account = useAccounts().data;
  const audit = useAudit({ entityId: id, limit: 50 });

  if (query.isPending) return <LoadingState rows={6} />;
  if (query.isError) return <ErrorState error={query.error} title="Záznam se nepodařilo otevřít" onRetry={() => void query.refetch()} />;

  const { transaction: t, shares, children } = query.data;
  const shared = t.household_id !== null;
  const active = t.status !== 'cancelled';
  const debt = ['loan', 'receivable', 'liability'].includes(t.type);
  const canEdit = active && (shared ? household.role === 'admin' || [t.owner_id, t.created_by, t.paid_by].includes(user.id) : t.owner_id === user.id);
  const contributions = children.filter((c) => c.type === 'contribution' && c.status !== 'cancelled');
  const related = children.filter((c) => c.type !== 'contribution');
  const settled = related.filter((c) => c.status !== 'cancelled').reduce((a, c) => a + c.amount, 0);
  const ownShare = shares.find((s) => s.user_id === user.id);
  const total = shares.reduce((a, s) => a + s.paid, 0);

  const facts: [string, string | null | undefined][] = [
    ['Druh', TYPE_LABELS[t.type]],
    ['Kategorie', category?.find((c) => c.id === t.category_id)?.name],
    ['Datum', t.occurred_on && formatDate(t.occurred_on)],
    ['Splatnost', t.due_on && formatDate(t.due_on)],
    [t.bucket === 'income' ? 'Plátce' : 'Příjemce', t.counterparty],
    ['Úhrada', shared && t.paid_by ? nameOf(t.paid_by) : null],
    ['Účet', account?.find((a) => a.id === t.account_id)?.name],
    ['Na účet', account?.find((a) => a.id === t.to_account_id)?.name],
    ['Zápis', t.created_by || !t.recurring_id ? nameOf(t.created_by) : 'Pravidelná platba'],
    ['Kdo to vidí', t.visibility === 'selected' ? [t.owner_id, ...t.allowed_user_ids].map(nameOf).join(', ') : t.visibility === 'shared' ? 'Celá domácnost' : VISIBILITY_LABELS[t.visibility]],
    ['Důvod storna', t.cancel_reason],
    ['Poznámka', t.note],
  ];

  return (
    <>
      <DetailBar to={t.household_id ? '/finance?pohled=domacnost' : '/finance'} back="Zpět na pohyby" record={{ link: `/finance/zaznam/${t.id}`, title: t.title }} />
      <Card>
        <div className="nd-detail-head">
          <div>
            <h2 className="nd-detail-head__title">{t.title}</h2>
            <div className="nd-detail-head__amount">
              <MoneyText transaction={t} />
              <StatusPill t={t} />
              {shared && <Pill tone="violet">Společné</Pill>}
            </div>
            {t.status === 'planned' && <p className="nd-muted nd-small">{dueLabel(t.due_on!)}</p>}
          </div>
          {active && (
            <div className="nd-actions">
              {t.status === 'planned' && (shared || t.owner_id === user.id) && (
                <Button variant="primary" icon={<Check size={16} />} onClick={() => open({ kind: 'pay', transaction: t, ownShareLeft: ownShare ? ownShare.amount - ownShare.paid : 0 })}>
                  {t.bucket === 'income' ? 'Peníze přišly' : 'Zaplatit'}
                </Button>
              )}
              {debt && settled < t.amount && t.owner_id === user.id && (
                <Button variant="primary" icon={<Coins size={16} />} onClick={() => open({ kind: 'child', parent: t, left: t.amount - settled })}>
                  Zapsat splátku
                </Button>
              )}
              {canEdit && (t.bucket === 'expense' || t.bucket === 'income') && (
                <Button icon={<Pencil size={16} />} onClick={() => open({ kind: t.bucket as 'expense' | 'income', edit: { transaction: t, shares } })}>
                  Upravit
                </Button>
              )}
              {canEdit && t.status === 'done' && t.bucket === 'expense' && settled < t.amount && (
                <Button icon={<Undo2 size={16} />} onClick={() => open({ kind: 'child', parent: t, left: t.amount - settled })}>
                  Vratka
                </Button>
              )}
              {canEdit && shared && t.status === 'done' && t.bucket === 'expense' && (
                <Button loading={busy} onClick={() => void run(() => unpayShared(t.id), 'Platba je zpátky mezi nezaplacenými.')}>
                  Zrušit úhradu
                </Button>
              )}
              {canEdit && (
                <Button variant="danger" icon={<Ban size={16} />} onClick={() => open({ kind: 'cancel', transaction: t })}>
                  Stornovat
                </Button>
              )}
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
      </Card>

      {shares.length > 0 && (
        <Card title="Podíly členů">
          <ul className="nd-rows">
            {shares.map((s) => {
              const member = members.find((m) => m.id === s.user_id);
              const openShare = active && s.paid < s.amount;
              return (
                <ShareRow
                  key={s.user_id}
                  member={member}
                  paid={s.paid}
                  amount={s.amount}
                  status={s.status}
                  action={
                    openShare ? (
                      <Button variant={s.user_id === user.id ? 'primary' : 'default'} onClick={() => open({ kind: 'contribute', share: s, member })}>
                        {s.user_id === user.id ? 'Zaplatit' : 'Zapsat'}
                      </Button>
                    ) : undefined
                  }
                />
              );
            })}
          </ul>
          <p className="nd-sumline">
            <span>Celkem vybráno</span>
            <strong>
              {formatMoney(total)} z {formatMoney(t.amount)}
            </strong>
          </p>
          {contributions.length > 0 && (
            <>
              <h3 className="nd-day">Příspěvky</h3>
              <ul className="nd-rows">
                {contributions.map((c) => (
                  <li key={c.id} className="nd-row">
                    <span className="nd-row__text">
                      <strong>{nameOf(c.owner_id)}</strong>
                      <span>
                        {formatDate(c.occurred_on!)}
                        {c.auto_cover ? ' · v rámci úhrady celé částky' : c.created_by !== c.owner_id ? ` · zápis: ${nameOf(c.created_by)}` : ''}
                      </span>
                    </span>
                    <strong>{formatMoney(c.amount)}</strong>
                    {active && !c.auto_cover && (household.role === 'admin' || [c.owner_id, c.created_by].includes(user.id)) && (
                      <IconButton variant="ghost" label={`Stornovat příspěvek: ${nameOf(c.owner_id)}`} icon={<Ban size={16} />} onClick={() => open({ kind: 'cancel', transaction: c })} />
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}

      {related.length > 0 && (
        <Card title={debt ? 'Splátky' : 'Vratky'}>
          <ul className="nd-rows">
            {related.map((c) => (
              <li key={c.id} className={`nd-row${c.status === 'cancelled' ? ' nd-row--cancelled' : ''}`}>
                <span className="nd-row__text">
                  <strong>{formatDate(c.day!)}</strong>
                  <span>{c.status === 'cancelled' ? 'Stornováno' : c.note}</span>
                </span>
                <MoneyText transaction={c} />
                {c.status !== 'cancelled' && c.owner_id === user.id && <IconButton variant="ghost" label="Stornovat" icon={<Ban size={16} />} onClick={() => open({ kind: 'cancel', transaction: c })} />}
              </li>
            ))}
          </ul>
          {debt && (
            <p className="nd-sumline">
              <span>Zbývá</span>
              <strong>{formatMoney(t.amount - settled)}</strong>
            </p>
          )}
        </Card>
      )}

      <Attachments entity="transaction" id={t.id} kind="receipt" title="Účtenky a dokumenty" canAdd={canEdit} />

      <Card title="Historie záznamu">
        {audit.data?.items.length ? <ActivityTimeline items={audit.data.items} members={members} details /> : <p className="nd-muted nd-small">Historii tohoto záznamu vidí jeho autor.</p>}
      </Card>
      {t.recurring_id && (
        <Link to={`/finance/pravidelne/${t.recurring_id}`} className="nd-link">
          <Repeat size={16} /> Otevřít pravidelnou platbu
        </Link>
      )}
    </>
  );
}
