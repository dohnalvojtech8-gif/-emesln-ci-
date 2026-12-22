import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Karta s fotkou; bez fotky ukáže ikonu druhu. */
export function PhotoCard({ to, url, icon: Icon, title, badge, children }: { to: string; url?: string | null; icon: LucideIcon; title: string; badge?: ReactNode; children?: ReactNode }) {
  return (
    <Link to={to} className="nd-goal">
      <span className="nd-goal__photo">{url ? <img src={url} alt="" loading="lazy" /> : <Icon size={30} aria-hidden />}</span>
      <span className="nd-goal__body">
        <span className="nd-goal__head">
          <strong>{title}</strong>
          {badge}
        </span>
        {children}
      </span>
    </Link>
  );
}

export function Facts({ list }: { list: [string, ReactNode][] }) {
  return (
    <dl className="nd-facts">
      {list.map(([label, value]) =>
        value ? (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}
