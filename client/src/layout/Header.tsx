import { Bell, LogOut, MessageCircle, PanelRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useUnreadMessages } from '../api/chat';
import { useUnreadCount } from '../api/notifications';
import { useAuth, useCurrentUser } from '../auth/AuthContext';
import { IconButton, NotificationBadge, ProfileAvatar } from '../components';
import { useToast } from '../hooks/useToast';
import { displayName } from '../lib/format';
import { BrandMark } from './Brand';

export function Header({ title, onToggleSide }: { title: string; onToggleSide: () => void }) {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const toast = useToast();
  const messages = useUnreadMessages();
  const unread = useUnreadCount().data ?? 0;
  return (
    <header className="nd-header">
      <span className="nd-header__brand">
        <BrandMark className="nd-brand__mark" />
      </span>
      <h1 className="nd-header__title">{title}</h1>
      <span className="nd-header__spacer" />
      <Link to="/chat" className="nd-header__bell" aria-label={messages ? `Chat, nepřečtených zpráv: ${messages}` : 'Chat'}>
        <MessageCircle size={20} aria-hidden />
        <NotificationBadge count={messages} tone="danger" />
      </Link>
      <Link to="/upozorneni" className="nd-header__bell" aria-label={unread ? `Upozornění, nových: ${unread}` : 'Upozornění'}>
        <Bell size={20} aria-hidden />
        <NotificationBadge count={unread} tone="danger" />
      </Link>
      <IconButton className="nd-header__side-toggle" variant="ghost" label="Panel domácnosti" icon={<PanelRight size={18} />} onClick={onToggleSide} />
      <Link to="/profil" className="nd-header__user" aria-label="Můj profil">
        <ProfileAvatar person={user} size={30} />
        <span className="nd-header__user-name">{displayName(user)}</span>
      </Link>
      <IconButton
        className="nd-header__logout"
        variant="ghost"
        label="Odhlásit se"
        icon={<LogOut size={18} />}
        onClick={() => logout().catch(() => toast('Odhlášení se nezdařilo.', 'error'))}
      />
    </header>
  );
}
