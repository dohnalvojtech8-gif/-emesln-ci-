import { Ban, CalendarClock, Eye, Pencil, Plus, Trash2, Vote, type LucideIcon } from 'lucide-react';
import type { AuditItem, Member } from '../api/types';
import { describeChanges } from '../lib/audit';
import { displayName, formatDateTime, formatRelative } from '../lib/format';

const OPERATION: Record<string, { icon: LucideIcon; tone: string; label: string }> = {
  create: { icon: Plus, tone: 'green', label: 'Vytvoření' },
  insert: { icon: Plus, tone: 'green', label: 'Vytvoření' },
  update: { icon: Pencil, tone: 'blue', label: 'Úprava' },
  delete: { icon: Trash2, tone: 'red', label: 'Smazání' },
  cancel: { icon: Ban, tone: 'red', label: 'Storno' },
  vote: { icon: Vote, tone: 'violet', label: 'Hlasování' },
  plan: { icon: CalendarClock, tone: 'blue', label: 'Naplánováno automaticky' },
  visibility_change: { icon: Eye, tone: 'violet', label: 'Změna viditelnosti' },
  permission_change: { icon: Eye, tone: 'violet', label: 'Změna oprávnění' },
};

export const operationLabel = (op: string) => OPERATION[op]?.label ?? op;

/** S `details` ukáže u úprav i původní a novou hodnotu. */
export function ActivityTimeline({ items, members, details }: { items: AuditItem[]; members: Member[]; details?: boolean }) {
  const byId = new Map(members.map((m) => [m.id, m]));
  return (
    <ol className="nd-timeline">
      {items.map((item) => {
        const meta = OPERATION[item.operation] ?? { icon: Pencil, tone: 'gold', label: item.operation };
        const Icon = meta.icon;
        const who = item.userId ? byId.get(item.userId) : undefined;
        return (
          <li key={item.eventId} className="nd-timeline__item">
            <span className={`nd-timeline__icon nd-timeline__icon--${meta.tone}`} aria-hidden>
              <Icon size={16} />
            </span>
            <div className="nd-timeline__text">
              <div>{item.summary || meta.label}</div>
              <div className="nd-timeline__meta">
                {item.operation === 'plan' ? meta.label : `${who ? displayName(who) : 'Bývalý člen'} · ${meta.label}`}
              </div>
              {details && item.before !== null && (
                <div className="nd-changes">
                  {describeChanges(item.before, item.after).map((c) => (
                    <span key={c.label}>
                      <span className="nd-muted">{c.label}: </span>
                      {c.from} <span className="nd-muted">změněno na</span> {c.to}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <time className="nd-timeline__time" dateTime={item.at} title={formatDateTime(item.at)}>
              {formatRelative(item.at)}
            </time>
          </li>
        );
      })}
    </ol>
  );
}
