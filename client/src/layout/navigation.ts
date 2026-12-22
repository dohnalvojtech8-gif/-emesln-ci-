import { History, LayoutDashboard, Settings, UserRound, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: 'activity';
  end?: boolean;
}

/**
 * Navigace obsahuje pouze hotové moduly (žádné nefunkční odkazy).
 * Další moduly se sem přidávají s každou etapou.
 */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Přehled', icon: LayoutDashboard, end: true },
  { to: '/historie', label: 'Historie', icon: History, badge: 'activity' },
  { to: '/nastaveni', label: 'Nastavení', icon: Settings },
];

export const MOBILE_NAV_ITEMS: NavItem[] = [
  NAV_ITEMS[0]!,
  NAV_ITEMS[1]!,
  { to: '/clenove', label: 'Členové', icon: UserRound },
  NAV_ITEMS[2]!,
];
