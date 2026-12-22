import { Banknote, CalendarDays, CircleAlert, CreditCard, HandCoins, ShoppingCart, Target, Wrench, type LucideIcon } from 'lucide-react';
import type { CalendarItem, EventKind } from '../api/calendar';

export const KINDS: Record<EventKind, { label: string; icon: LucideIcon; tone: string }> = {
  event: { label: 'Událost', icon: CalendarDays, tone: 'violet' },
  payment: { label: 'Platba', icon: CreditCard, tone: 'orange' },
  installment: { label: 'Splátka', icon: HandCoins, tone: 'orange' },
  payday: { label: 'Výplata', icon: Banknote, tone: 'green' },
  plan: { label: 'Finanční plán', icon: Target, tone: 'gold' },
  shopping: { label: 'Nákup', icon: ShoppingCart, tone: 'blue' },
  repair: { label: 'Oprava', icon: Wrench, tone: 'blue' },
  deadline: { label: 'Důležitý termín', icon: CircleAlert, tone: 'red' },
};

/** Barva jen doplňuje ikonu a popisek, nikdy není jediným rozlišením. */
export const toneOf = (i: Pick<CalendarItem, 'kind' | 'done'>) => (i.done ? 'green' : KINDS[i.kind].tone);
