import { ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RecordLink } from '../api/chat';
import { ShareToChat } from './ShareToChat';

/** Horní řádek detailu: zpět na seznam a poslat záznam do chatu. */
export function DetailBar({ to, back, record }: { to: string; back: string; record: RecordLink }) {
  return (
    <div className="nd-detail-bar">
      <Link to={to} className="nd-link">
        <ChevronLeft size={16} aria-hidden /> {back}
      </Link>
      <ShareToChat record={record} />
    </div>
  );
}
