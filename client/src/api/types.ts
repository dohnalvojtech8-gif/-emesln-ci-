import type { Theme } from '../lib/theme';

export type Visibility = 'shared' | 'private' | 'selected';
export type Accent = 'gold' | 'blue' | 'violet' | 'green';

export const PROFILE_SECTIONS = ['overview', 'finances', 'assets', 'loans', 'goals', 'documents', 'tasks', 'activity'] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export const SECTION_LABELS: Record<ProfileSection, string> = {
  overview: 'Osobní přehled',
  finances: 'Finance',
  assets: 'Majetek',
  loans: 'Půjčky',
  goals: 'Cíle',
  documents: 'Dokumenty',
  tasks: 'Úkoly',
  activity: 'Historie aktivit',
};

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  shared: 'Společné',
  private: 'Soukromé',
  selected: 'Vybraní',
};

export interface SharingSetting {
  visibility: Visibility;
  allowedUserIds: string[];
}

export type MemberRole = 'admin' | 'member';

export const ROLE_LABELS: Record<MemberRole, string> = { admin: 'Správce', member: 'Člen' };

export interface Person {
  id: string;
  firstName: string;
  lastName: string;
  nickname: string;
  accent: Accent;
  avatarUrl: string | null;
}

export interface Member extends Person {
  role: MemberRole;
  joinedAt: string;
}

export interface OwnProfile extends Person {
  email: string;
  bio: string;
  avatarPath: string | null;
  settings: { language: 'cs' | 'en'; timezone: string; theme: Theme; calendarHidden: string[]; shoppingPhoto: boolean; shoppingVoice: boolean };
  sharing: Record<ProfileSection, SharingSetting>;
  /** Null, dokud si uživatel domácnost nezaloží nebo nepřijme pozvánku. */
  household: { id: string; name: string; role: MemberRole; joinedAt: string } | null;
}

export interface MemberProfile extends Member {
  isSelf: boolean;
  visibleSections: ProfileSection[];
  overview: { bio: string } | null;
}

export interface Invitation {
  id: string;
  email: string;
  role: MemberRole;
  createdAt: string;
  expiresAt: string;
}

export interface AuditItem {
  eventId: string;
  userId: string | null;
  at: string;
  operation: string;
  entityType: string;
  entityId: string;
  scope: 'shared' | 'private';
  summary: string;
  before: unknown;
  after: unknown;
}

export interface Paged<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}
