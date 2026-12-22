import { House, Settings, UserRound, Users, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

/**
 * Hlavní navigace (specifikace kap. 3): Domů, Kalendář, Přehledy, Evidence, Členové,
 * Můj profil, Finanční guru, Nastavení.
 * Zobrazují se jen hotové moduly – Kalendář, Přehledy, Evidence a Finanční guru
 * přibudou se svými fázemi, aby v aplikaci nebyly nefunkční odkazy.
 */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Domů', icon: House, end: true },
  { to: '/clenove', label: 'Členové', icon: Users },
  { to: '/profil', label: 'Můj profil', icon: UserRound },
  { to: '/nastaveni', label: 'Nastavení', icon: Settings },
];

export const MOBILE_NAV_ITEMS: NavItem[] = NAV_ITEMS;
