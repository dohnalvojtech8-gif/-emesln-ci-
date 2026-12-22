import { Ban, Check, Pencil, PiggyBank, RotateCcw, Target } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { cancelGoalEntry, setGoalStatus, useGoalEntries, useGoals } from '../../api/goals';
import { removeFile } from '../../api/files';
import { useMemberName } from '../../api/hooks';
import { VISIBILITY_LABELS } from '../../api/types';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { DetailBar } from '../../chat/DetailBar';
import { Button, Card, EmptyState, ErrorState, IconButton, LoadingState, Modal } from '../../components';
import { PhotoViewer, UploadButton } from '../../files/Attachments';
import { useOpenAction } from '../../finance/actions';
import { Progress } from '../../finance/ShareRows';
import { GoalPill, monthlyNeed, percent } from '../../goals/GoalCard';
import { useAction } from '../../hooks/useAction';
import { countLabel, formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

export function GoalPage() {
  const { id = '' } = useParams();
  const user = useCurrentUser();
  const household = useHousehold();
  const nameOf = useMemberName();
  const open = useOpenAction();
  const { busy, run } = useAction();
  const goals = useGoals();
  const entries = useGoalEntries(id);
  const [photo, setPhoto] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  if (goals.isPending) return <LoadingState rows={6} />;
  if (goals.isError) return <ErrorState error={goals.error} onRetry={() => void goals.refetch()} />;
  const g = goals.data.find((x) => x.id === id);
  if (!g) return <EmptyState title="Cíl nebyl nalezen" action={<Link className="nd-link" to="/cile">Zpět na cíle</Link>} />;

  const shared = g.household_id !== null;
  const canEdit = g.owner_id === user.id || (shared && household.role === 'admin');
  const canAdd = g.status === 'active' && (shared || g.owner_id === user.id);
  const need = monthlyNeed(g);
  const list = entries.data ?? [];
  const byMember = new Map<string | null, number>();
  for (const e of list) if (!e.cancelled) byMember.set(e.user_id, (byMember.get(e.user_id) ?? 0) + e.amount);
  const facts: [string, string | null][] = [
    ['Zbývá', g.saved < g.target ? formatMoney(g.target - g.saved) : 'Nic, cíl je splněný'],
    ['Termín', g.deadline && formatDate(g.deadline)],
    ['Odkládat měsíčně', need && `${formatMoney(need.amount)} po ${countLabel(need.months, 'měsíc', 'měsíce', 'měsíců')}`],
    ['Založení', nameOf(g.owner_id)],
    ['Kdo to vidí', g.visibility === 'selected' ? [g.owner_id, ...g.allowed_user_ids].map(nameOf).join(', ') : g.visibility === 'shared' ? 'Celá domácnost' : VISIBILITY_LABELS[g.visibility]],
    ['Poznámka', g.note],
  ];

  return (
    <div className="nd-page">
      <DetailBar to="/cile" back="Zpět na cíle" record={{ link: `/cile/${g.id}`, title: g.title }} />
      <Card className="nd-goal-detail">
        <div className="nd-goal-detail__photo">
          {g.photo?.url ? (
            <button type="button" aria-label="Zvětšit fotku" onClick={() => setPhoto(true)}>
              <img src={g.photo.url} alt={g.title} />
            </button>
          ) : (
            <Target size={44} aria-hidden />
          )}
          {canEdit && (
            <UploadButton
              entity="goal"
              id={g.id}
              kind="photo"
              only="photo"
              label={g.photo ? 'Změnit fotku' : 'Přidat fotku'}
              onDone={async () => {
                if (g.photo?.owner_id === user.id) await removeFile(g.photo);
              }}
            />
          )}
        </div>
        <div className="nd-detail-head">
          <div>
            <h2 className="nd-detail-head__title">{g.title}</h2>
            <div className="nd-detail-head__amount">
              <strong>{formatMoney(g.saved)}</strong>
              <span className="nd-muted">z {formatMoney(g.target)}</span>
              <GoalPill goal={g} />
            </div>
          </div>
          <div className="nd-actions">
            {canAdd && (
              <Button variant="primary" icon={<PiggyBank size={16} />} onClick={() => open({ kind: 'goalEntry', goal: g })}>
                {shared ? 'Přispět' : 'Vložit nebo vybrat'}
              </Button>
            )}
            {canEdit && g.status === 'active' && (
              <Button icon={<Pencil size={16} />} onClick={() => open({ kind: 'goal', edit: g })}>
                Upravit
              </Button>
            )}
            {canEdit && g.status === 'active' && g.saved >= g.target && (
              <Button loading={busy} icon={<Check size={16} />} onClick={() => void run(() => setGoalStatus(g.id, 'done'), 'Cíl je dokončený.')}>
                Dokončit
              </Button>
            )}
            {canEdit && g.status === 'active' && (
              <Button variant="danger" icon={<Ban size={16} />} onClick={() => setCancelling(true)}>
                Zrušit cíl
              </Button>
            )}
            {canEdit && g.status !== 'active' && (
              <Button loading={busy} icon={<RotateCcw size={16} />} onClick={() => void run(() => setGoalStatus(g.id, 'active'), 'Cíl je zase aktivní.')}>
                Obnovit
              </Button>
            )}
          </div>
        </div>
        <Progress value={g.saved} max={g.target} label={`Uloženo ${percent(g)} %`} />
        <p className="nd-muted nd-small">Splněno {percent(g)} %</p>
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

      {shared && byMember.size > 0 && (
        <Card title="Kdo kolik vložil">
          <ul className="nd-votes">
            {[...byMember].sort((a, b) => b[1] - a[1]).map(([member, amount]) => (
              <li key={member ?? 'x'}>
                <span>{nameOf(member)}</span>
                <strong>{formatMoney(amount)}</strong>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Vklady a výběry">
        {entries.isPending && <LoadingState rows={3} />}
        {entries.isError && <ErrorState error={entries.error} onRetry={() => void entries.refetch()} />}
        {entries.data && !list.length && <p className="nd-muted nd-small">Zatím žádný vklad.</p>}
        <ul className="nd-rows">
          {list.map((e) => (
            <li key={e.id} className={`nd-row${e.cancelled ? ' nd-row--cancelled' : ''}`}>
              <span className="nd-row__text">
                <strong>{e.amount > 0 ? 'Vklad' : 'Výběr'}</strong>
                <span>{[formatDate(e.day), nameOf(e.user_id), e.cancelled ? 'stornováno' : e.note].filter(Boolean).join(' · ')}</span>
              </span>
              <strong className={`nd-row__amount${e.amount > 0 ? ' nd-success' : ''}`}>
                {e.amount > 0 ? '+' : ''}
                {formatMoney(e.amount)}
              </strong>
              {!e.cancelled && e.user_id === user.id && <IconButton variant="ghost" label="Stornovat" icon={<Ban size={16} />} onClick={() => void run(() => cancelGoalEntry(e.id), 'Záznam je stornovaný.')} />}
            </li>
          ))}
        </ul>
      </Card>
      {photo && g.photo && <PhotoViewer file={g.photo} onClose={() => setPhoto(false)} />}
      <Modal
        open={cancelling}
        title="Zrušit cíl?"
        onClose={() => setCancelling(false)}
        footer={
          <>
            <Button onClick={() => setCancelling(false)}>Nechat</Button>
            <Button variant="danger" loading={busy} onClick={() => void run(() => setGoalStatus(g.id, 'cancelled'), 'Cíl je zrušený.').then((ok) => ok && setCancelling(false))}>
              Zrušit cíl
            </Button>
          </>
        }
      >
        <p>Cíl se přesune mezi uzavřené. Vklady v něm zůstanou zapsané a cíl jde kdykoli obnovit.</p>
      </Modal>
    </div>
  );
}
