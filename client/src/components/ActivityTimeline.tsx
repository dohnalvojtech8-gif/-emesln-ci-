import { Eye, KeyRound, LogIn, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react';
import type { AuditItem, Member } from '../api/types';
import { displayName, formatDateTime, formatRelative } from '../lib/format';

const OPERATION: Record<string, { icon: LucideIcon; tone: string; label: string }> = {
  create: { icon: Plus, tone: 'green', label: 'Vytvoření' },
  update: { icon: Pencil, tone: 'blue', label: 'Úprava' },
  delete: { icon: Trash2, tone: 'red', label: 'Smazání' },
  visibility_change: { icon: Eye, tone: 'violet', label: 'Změna viditelnosti' },
  permission_change: { icon: Eye, tone: 'violet', label: 'Změna oprávnění' },
  login: { icon: LogIn, tone: 'gold', label: 'Přihlášení' },
  password_change: { icon: KeyRound, tone: 'gold', label: 'Změna hesla' },
};

export const operationLabel = (op: string) => OPERATION[op]?.label ?? op;

export function ActivityTimeline({ items, members }: { items: AuditItem[]; members: Member[] }) {
  const byId = new Map(members.map((m) => [m.id, m]));
  return (
    <ol className="nd-timeline">
      {items.map((item) => {
        const meta = OPERATION[item.operation] ?? { icon: Pencil, tone: 'gold', label: item.operation };
        const Icon = meta.icon;
        const who = byId.get(item.userId);
        return (
          <li key={item.eventId} className="nd-timeline__item">
            <span className={`nd-timeline__icon nd-timeline__icon--${meta.tone}`} aria-hidden>
              <Icon size={16} />
            </span>
            <div className="nd-timeline__text">
              <div>{item.summary || meta.label}</div>
              <div className="nd-timeline__meta">
                {who ? displayName(who) : 'Neznámý člen'} · {meta.label}
              </div>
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
