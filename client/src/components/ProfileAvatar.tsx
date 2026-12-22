import type { Person } from '../api/types';

export interface ProfileAvatarProps {
  person: Pick<Person, 'firstName' | 'lastName'> & Partial<Pick<Person, 'accent' | 'avatarUrl'>>;
  size?: number;
  online?: boolean;
  /** Zobrazit indikátor stavu (online / offline). */
  showStatus?: boolean;
}

export function ProfileAvatar({ person, size = 40, online, showStatus }: ProfileAvatarProps) {
  const { firstName, lastName, accent = 'gold', avatarUrl } = person;
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  return (
    <span
      className={`nd-avatar nd-avatar--${accent}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      role="img"
      aria-label={`${firstName} ${lastName}`.trim() + (showStatus ? (online ? ', online' : ', offline') : '')}
    >
      {avatarUrl ? <img className="nd-avatar__photo" src={avatarUrl} alt="" /> : initials}
      {showStatus && <span className={`nd-avatar__status${online ? ' nd-avatar__status--online' : ''}`} aria-hidden />}
    </span>
  );
}
