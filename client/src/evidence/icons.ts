import { Armchair, Car, Hammer, Package, Plug, Smartphone, Sofa, Wrench, type LucideIcon } from 'lucide-react';
import type { ItemCategory, RepairState } from '../api/evidence';

export const ITEM_ICONS: Record<ItemCategory, LucideIcon> = { furniture: Sofa, electronics: Smartphone, appliances: Plug, tools: Hammer, equipment: Armchair, vehicles: Car, other: Package };
export const REPAIR_ICON = Wrench;
export const REPAIR_TONES: Record<RepairState, 'orange' | 'blue' | 'success' | 'danger'> = { planned: 'orange', working: 'blue', done: 'success', cancelled: 'danger' };
