import { LogOut, X } from 'lucide-react';
import { Fragment, useEffect, useRef, type TouchEvent } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useUnreadMessages } from '../api/chat';
import { useMembers } from '../api/hooks';
import { useAuth, useCurrentUser, useHousehold } from '../auth/AuthContext';
import { IconButton, NotificationBadge, ProfileAvatar } from '../components';
import { useRealtime } from '../hooks/useRealtime';
import { useToast } from '../hooks/useToast';
import { displayName, fullName } from '../lib/format';
import { NAV_GROUPS, NAV_ITEMS } from './navigation';

const SWIPE_TO_CLOSE = 70;

/** Boční panel na mobilu: plynule vyjede zprava, zajede klepnutím vedle, křížkem nebo tažením doprava. */
export function SidePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = useCurrentUser();
  const household = useHousehold();
  const { logout } = useAuth();
  const toast = useToast();
  const members = useMembers();
  const unread = useUnreadMessages();
  const { online } = useRealtime();
  const panel = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number; dx: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    touch.current = t ? { x: t.clientX, y: t.clientY, dx: 0 } : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    const start = touch.current;
    if (!t || !start || !panel.current) return;
    const dx = t.clientX - start.x;
    // Svislý pohyb je posouvání obsahu, ne zavírání.
    if (!start.dx && Math.abs(t.clientY - start.y) > Math.abs(dx)) {
      touch.current = null;
      return;
    }
    start.dx = Math.max(0, dx);
    if (start.dx > 6) {
      panel.current.classList.add('nd-panel--drag');
      panel.current.style.transform = `translateX(${start.dx}px)`;
    }
  };
  const onTouchEnd = () => {
    const moved = touch.current?.dx ?? 0;
    touch.current = null;
    panel.current?.classList.remove('nd-panel--drag');
    if (panel.current) panel.current.style.transform = '';
    if (moved > SWIPE_TO_CLOSE) onClose();
  };

  return (
    <>
      <div className={`nd-panel__scrim${open ? ' nd-panel__scrim--open' : ''}`} onClick={onClose} aria-hidden />
      <aside
        ref={panel}
        id="bocni-panel"
        className={`nd-panel${open ? ' nd-panel--open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Boční panel"
        inert={!open}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <div className="nd-panel__head">
          <ProfileAvatar person={user} size={42} />
          <span className="nd-panel__who">
            <strong>{fullName(user)}</strong>
            {household.name}
          </span>
          <IconButton variant="ghost" label="Zavřít panel" icon={<X size={20} />} onClick={onClose} />
        </div>
        {NAV_GROUPS.map((group) => (
          <Fragment key={group.id}>
            <h2 className="nd-panel__group">{group.label}</h2>
            {NAV_ITEMS.filter((item) => item.group === group.id).map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className="nd-panel__link" onClick={onClose}>
                <item.icon size={20} />
                {item.label}
                {item.to === '/chat' && <NotificationBadge count={unread} />}
              </NavLink>
            ))}
            {group.id === 'household' && (
              <div className="nd-panel__members">
                {members.data?.map((m) => (
                  <Link key={m.id} to={`/clenove/${m.id}`} className="nd-panel__member" onClick={onClose}>
                    <ProfileAvatar person={m} size={42} showStatus online={online.has(m.id)} />
                    {displayName(m)}
                  </Link>
                ))}
              </div>
            )}
          </Fragment>
        ))}
        <button type="button" className="nd-panel__link" onClick={() => logout().catch(() => toast('Odhlášení se nezdařilo.', 'error'))}>
          <LogOut size={20} />
          Odhlásit se
        </button>
      </aside>
    </>
  );
}
