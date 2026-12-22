import { NavLink } from 'react-router-dom';
import { NotificationBadge } from '../components';
import { useRealtime } from '../hooks/useRealtime';
import { MOBILE_NAV_ITEMS } from './navigation';

export function BottomNav() {
  const { unseenActivity } = useRealtime();
  return (
    <nav className="nd-bottomnav" aria-label="Hlavní navigace">
      {MOBILE_NAV_ITEMS.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className="nd-bottomnav__link">
          <item.icon size={22} />
          {item.label}
          {item.badge === 'activity' && <NotificationBadge count={unseenActivity} />}
        </NavLink>
      ))}
    </nav>
  );
}
