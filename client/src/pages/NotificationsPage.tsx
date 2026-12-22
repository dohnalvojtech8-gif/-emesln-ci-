import { Bell, CalendarDays, CheckCheck, CircleAlert, HandCoins, MessageCircle, Pencil, Settings, Sparkles, Target, Users, Vote, Wrench, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { markRead, useNotifications, type Notification } from '../api/notifications';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../components';
import { useAction } from '../hooks/useAction';
import { formatDateTime, formatRelative } from '../lib/format';

const LOOK: Record<string, { icon: LucideIcon; tone: string }> = {
  chat: { icon: MessageCircle, tone: 'blue' },
  due: { icon: CircleAlert, tone: 'orange' },
  share: { icon: HandCoins, tone: 'orange' },
  event: { icon: CalendarDays, tone: 'violet' },
  change: { icon: Pencil, tone: 'blue' },
  proposal: { icon: Vote, tone: 'violet' },
  decision: { icon: Vote, tone: 'green' },
  member: { icon: Users, tone: 'blue' },
  goal: { icon: Target, tone: 'gold' },
  repair: { icon: Wrench, tone: 'blue' },
  guru: { icon: Sparkles, tone: 'violet' },
};

function Row({ n }: { n: Notification }) {
  const look = LOOK[n.type] ?? { icon: Bell, tone: 'blue' };
  const { run } = useAction();
  return (
    <Link to={n.link} className={`nd-row${n.read_at ? '' : ' nd-row--new'}`} onClick={() => !n.read_at && void run(() => markRead(n.id))}>
      <span className={`nd-row__icon nd-row__icon--${look.tone}`} aria-hidden>
        <look.icon size={17} />
      </span>
      <span className="nd-row__text nd-row__text--wrap">
        <strong>{n.title}</strong>
        <span>{[n.body, formatRelative(n.created_at)].filter(Boolean).join(' · ')}</span>
      </span>
      {!n.read_at && (
        <span className="nd-new" title={formatDateTime(n.created_at)}>
          Nové
        </span>
      )}
    </Link>
  );
}

export function NotificationsPage() {
  const [pages, setPages] = useState(1);
  const list = useNotifications(pages);
  const { busy, run } = useAction();
  const items = list.data?.items ?? [];
  return (
    <div className="nd-page">
      <Card
        title="Upozornění"
        icon={<Bell size={18} />}
        actions={
          items.some((n) => !n.read_at) && (
            <Button loading={busy} icon={<CheckCheck size={16} />} onClick={() => void run(() => markRead())}>
              Přečíst vše
            </Button>
          )
        }
      >
        {list.isPending && <LoadingState rows={5} />}
        {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
        {list.data && !items.length && <EmptyState icon={<Bell size={20} />} title="Žádná upozornění" text="Splatnosti, změny a pozvánky k událostem se objeví tady." />}
        <ul className="nd-rows">
          {items.map((n) => (
            <li key={n.id}>
              <Row n={n} />
            </li>
          ))}
        </ul>
        {list.data && list.data.total > items.length && (
          <Button loading={list.isFetching} onClick={() => setPages((p) => p + 1)}>
            Starší upozornění
          </Button>
        )}
      </Card>
      <Link to="/nastaveni?tab=upozorneni" className="nd-link">
        <Settings size={16} /> Nastavit upozornění
      </Link>
    </div>
  );
}
