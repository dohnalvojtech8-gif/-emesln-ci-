import { Archive, CalendarDays, ChartColumn, House, MessageCircle, Settings, ShoppingCart, Sparkles, Target, UserRound, Users, Wallet, type LucideIcon } from 'lucide-react';

export type NavGroup = 'overview' | 'household' | 'account';
export const NAV_GROUPS: { id: NavGroup; label: string }[] = [
  { id: 'overview', label: 'Přehled' },
  { id: 'household', label: 'Domácnost' },
  { id: 'account', label: 'Můj účet' },
];

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  group: NavGroup;
  end?: boolean;
  /** Patří do spodní lišty na mobilu; ostatní stránky jsou v bočním panelu. */
  bottom?: boolean;
}

/** Hlavní navigace (specifikace kap. 3). Zobrazují se jen hotové moduly, aby v aplikaci nebyly nefunkční odkazy. */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Domů', icon: House, group: 'overview', end: true, bottom: true },
  { to: '/finance', label: 'Finance', icon: Wallet, group: 'overview', bottom: true },
  { to: '/kalendar', label: 'Kalendář', icon: CalendarDays, group: 'overview', bottom: true },
  { to: '/prehledy', label: 'Přehledy', icon: ChartColumn, group: 'overview' },
  { to: '/guru', label: 'Finanční guru', icon: Sparkles, group: 'overview' },
  { to: '/cile', label: 'Cíle', icon: Target, group: 'overview' },
  { to: '/chat', label: 'Chat', icon: MessageCircle, group: 'household' },
  { to: '/nakup', label: 'Nákup', icon: ShoppingCart, group: 'household' },
  { to: '/evidence', label: 'Evidence', icon: Archive, group: 'household' },
  { to: '/clenove', label: 'Členové', icon: Users, group: 'household' },
  { to: '/profil', label: 'Můj profil', icon: UserRound, group: 'account' },
  { to: '/nastaveni', label: 'Nastavení', icon: Settings, group: 'account' },
];
