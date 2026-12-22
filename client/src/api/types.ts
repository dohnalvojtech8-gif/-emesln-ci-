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

export interface Member {
  id: string;
  firstName: string;
  lastName: string;
  nickname: string;
  accent: Accent;
  hasAvatar: boolean;
}

export interface OwnProfile extends Member {
  email: string;
  bio: string;
  settings: { language: 'cs' | 'en'; timezone: string; theme: Theme };
  sharing: Record<ProfileSection, SharingSetting>;
  memberSince: string;
}

export interface MemberProfile extends Member {
  isSelf: boolean;
  visibleSections: ProfileSection[];
  overview: { bio: string; memberSince: string } | null;
}

export interface AuditItem {
  eventId: string;
  userId: string;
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
