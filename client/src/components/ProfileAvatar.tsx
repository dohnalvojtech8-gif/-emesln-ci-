import type { Accent } from '../api/types';

export interface ProfileAvatarProps {
  firstName: string;
  lastName: string;
  accent?: Accent;
  size?: number;
  online?: boolean;
  /** Zobrazit indikátor stavu (online / offline). */
  showStatus?: boolean;
}

export function ProfileAvatar({ firstName, lastName, accent = 'gold', size = 40, online, showStatus }: ProfileAvatarProps) {
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  return (
    <span
      className={`nd-avatar nd-avatar--${accent}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      role="img"
      aria-label={`${firstName} ${lastName}${showStatus ? (online ? ', online' : ', offline') : ''}`}
    >
      {initials}
      {showStatus && <span className={`nd-avatar__status${online ? ' nd-avatar__status--online' : ''}`} aria-hidden />}
    </span>
  );
}
