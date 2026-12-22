import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { cancelEvent, changeSeries, useEvent, type EventKind } from '../../api/calendar';
import { useAudit, useMemberName, useMembers } from '../../api/hooks';
import { VISIBILITY_LABELS } from '../../api/types';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { DetailBar } from '../../chat/DetailBar';
import { reminderLabel } from '../../calendar/EventForm';
import { KINDS } from '../../calendar/kinds';
import { SeriesChoice } from '../../calendar/SeriesChoice';
import { ActivityTimeline, Button, Card, EmptyState, ErrorState, LoadingState, Modal, Pill } from '../../components';
import { Attachments } from '../../files/Attachments';
import { useOpenAction } from '../../finance/actions';
import { repeatLabel } from '../../finance/RepeatField';
import { useAction } from '../../hooks/useAction';
import { timeLabel } from '../../lib/calendar';
import { addDays, diffDays, formatDate, formatDay } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

export function EventPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const household = useHousehold();
  const nameOf = useMemberName();
  const members = useMembers().data ?? [];
  const open = useOpenAction();
  const { busy, run } = useAction();
  const [removing, setRemoving] = useState(false);
  const query = useEvent(id);
  const audit = useAudit({ entityId: id, limit: 50 });

  if (query.isPending) return <LoadingState rows={6} />;
  if (query.isError) return <ErrorState error={query.error} title="Událost se nepodařilo otevřít" onRetry={() => void query.refetch()} />;
  const e = query.data;
  const day = params.get('den') ?? e.starts_on;
  const back = `/kalendar?den=${day}`;
  if (e.cancelled) return <EmptyState title="Událost je zrušená" action={<Link className="nd-link" to={back}>Zpět do kalendáře</Link>} />;

  const kind = KINDS[e.kind as EventKind];
  const last = addDays(day, diffDays(e.starts_on, e.ends_on));
  const canEdit = e.owner_id === user.id || (e.visibility !== 'private' && (e.responsible_id === user.id || household.role === 'admin'));
  const facts: [string, string | null | undefined][] = [
    ['Datum', day === last ? formatDate(day) : `${formatDate(day)} – ${formatDate(last)}`],
    ['Čas', timeLabel({ day, end_day: day, start_time: e.start_time, end_time: e.end_time })],
    ['Místo', e.place],
    ['Částka', e.amount ? formatMoney(e.amount) : null],
    ['Účastníci', e.participant_ids.map(nameOf).join(', ')],
    ['Na starosti', e.responsible_id && nameOf(e.responsible_id)],
    ['Opakování', e.unit && `${repeatLabel(e.unit, e.every)}${e.until ? ` do ${formatDate(e.until)}` : ''}`],
    ['Připomenout', e.remind.map(reminderLabel).join(', ')],
    ['Zápis', nameOf(e.owner_id)],
    ['Kdo to vidí', e.visibility === 'selected' ? [e.owner_id, ...e.allowed_user_ids].map(nameOf).join(', ') : e.visibility === 'shared' ? 'Celá domácnost' : VISIBILITY_LABELS[e.visibility]],
    ['Poznámka', e.note],
  ];
  const remove = (action: () => Promise<unknown>) => void run(action, 'Událost je zrušená.').then((ok) => ok && navigate(back, { replace: true }));

  return (
    <div className="nd-page">
      <DetailBar to={back} back="Zpět do kalendáře" record={{ link: `/kalendar/${e.id}`, title: e.title }} />
      <Card>
        <div className="nd-detail-head">
          <div>
            <h2 className="nd-detail-head__title">{e.title}</h2>
            <div className="nd-detail-head__amount">
              <Pill tone="violet">
                <kind.icon size={13} aria-hidden /> {kind.label}
              </Pill>
              <span className="nd-muted">{formatDay(day)}</span>
            </div>
          </div>
          {canEdit && (
            <div className="nd-actions">
              <Button icon={<Pencil size={16} />} onClick={() => open({ kind: 'event', edit: e, day })}>
                Upravit
              </Button>
              <Button variant="danger" icon={<Trash2 size={16} />} onClick={() => setRemoving(true)}>
                Zrušit událost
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
      </Card>
      <Attachments entity="event" id={e.id} canAdd={canEdit} />
      <Card title="Historie události">
        {audit.data?.items.length ? <ActivityTimeline items={audit.data.items} members={members} details /> : <p className="nd-muted nd-small">Historii této události vidí její autor.</p>}
      </Card>
      {removing && e.unit && <SeriesChoice title="Co zrušit?" busy={busy} onChoose={(scope) => remove(() => changeSeries(e.id, day, scope, null))} onClose={() => setRemoving(false)} />}
      <Modal
        open={removing && !e.unit}
        title="Zrušit událost?"
        onClose={() => setRemoving(false)}
        footer={
          <>
            <Button onClick={() => setRemoving(false)}>Nechat</Button>
            <Button variant="danger" loading={busy} onClick={() => remove(() => cancelEvent(e.id))}>
              Zrušit událost
            </Button>
          </>
        }
      >
        <p>Událost zmizí z kalendáře všem, kdo ji vidí.</p>
      </Modal>
    </div>
  );
}
