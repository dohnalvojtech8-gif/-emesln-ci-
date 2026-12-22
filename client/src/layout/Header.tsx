import { LogOut, PanelRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth, useCurrentUser } from '../auth/AuthContext';
import { IconButton, ProfileAvatar } from '../components';
import { useToast } from '../hooks/useToast';
import { displayName } from '../lib/format';
import { BrandMark } from './Brand';

export function Header({ title, onToggleSide }: { title: string; onToggleSide: () => void }) {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const toast = useToast();
  return (
    <header className="nd-header">
      <span className="nd-header__brand">
        <BrandMark className="nd-brand__mark" />
      </span>
      <h1 className="nd-header__title">{title}</h1>
      <span className="nd-header__spacer" />
      <IconButton className="nd-header__side-toggle" variant="ghost" label="Panel domácnosti" icon={<PanelRight size={18} />} onClick={onToggleSide} />
      <Link to="/nastaveni" className="nd-header__user" aria-label="Můj profil a nastavení">
        <ProfileAvatar firstName={user.firstName} lastName={user.lastName} accent={user.accent} size={30} />
        <span className="nd-header__user-name">{displayName(user)}</span>
      </Link>
      <IconButton
        variant="ghost"
        label="Odhlásit se"
        icon={<LogOut size={18} />}
        onClick={() => logout().catch(() => toast('Odhlášení se nezdařilo.', 'error'))}
      />
    </header>
  );
}
