import { NavLink } from 'react-router-dom';
import { useUnreadMessages } from '../api/chat';
import { useMembers } from '../api/hooks';
import { NotificationBadge, ProfileAvatar } from '../components';
import { useRealtime } from '../hooks/useRealtime';
import { displayName } from '../lib/format';
import { Brand } from './Brand';
import { NAV_ITEMS } from './navigation';

export function Sidebar() {
  const { online } = useRealtime();
  const members = useMembers();
  const unread = useUnreadMessages();
  return (
    <aside className="nd-sidebar" aria-label="Hlavní navigace">
      <Brand />
      <nav className="nd-nav">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className="nd-nav__link">
            <item.icon size={18} />
            {item.label}
            {item.to === '/chat' && <NotificationBadge count={unread} />}
          </NavLink>
        ))}
        <div className="nd-nav__members">
          <div className="nd-nav__section">Členové</div>
          {members.data?.map((m) => (
            <NavLink key={m.id} to={`/clenove/${m.id}`} className="nd-nav__link">
              <ProfileAvatar person={m} size={22} showStatus online={online.has(m.id)} />
              {displayName(m)}
            </NavLink>
          ))}
        </div>
      </nav>
    </aside>
  );
}
