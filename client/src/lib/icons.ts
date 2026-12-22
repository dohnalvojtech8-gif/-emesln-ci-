import {
  Briefcase, Bus, Car, Fuel, Gift, HeartPulse, House, KeyRound, PartyPopper, Repeat, Shirt, ShoppingCart, Smartphone, Sofa, Store, Tag,
  Utensils, Wallet, Wrench, Zap, type LucideIcon,
} from 'lucide-react';

/** Ikony kategorií a dlaždic; v databázi je jen jejich název. */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  tag: Tag, house: House, 'key-round': KeyRound, zap: Zap, smartphone: Smartphone, 'shopping-cart': ShoppingCart, utensils: Utensils, bus: Bus,
  fuel: Fuel, car: Car, shirt: Shirt, 'heart-pulse': HeartPulse, 'party-popper': PartyPopper, repeat: Repeat, sofa: Sofa, wrench: Wrench,
  briefcase: Briefcase, wallet: Wallet, store: Store, gift: Gift,
};

export const categoryIcon = (name: string | null | undefined): LucideIcon => CATEGORY_ICONS[name ?? ''] ?? Tag;

const WORDS: [string, RegExp][] = [
  ['groceries', /albert|lidl|kaufland|tesco|billa|penny|globus|potravin|rohlik|kosik|pekarn|\bmaso\b|zelenin/],
  ['fuel', /benzin|nafta|tankov|orlen|\bshell\b|\bomv\b|\bmol\b/],
  ['rent', /najem/],
  ['energy', /elektr|\bplyn|\bvoda\b|energi|\bcez\b|\beon\b|topen/],
  ['phone', /operator|\bo2\b|t-mobile|vodafone|internet|\btarif/],
  ['restaurants', /restaurac|\bobed|vecer|pizz|kebab|\bkav|burger|wolt|bolt food/],
  ['transport', /\bvlak|autobus|\bmhd\b|jizden|litack|\btaxi|\buber\b|\bbolt\b|ceske drahy/],
  ['car', /servis aut|pneu|\bmyck|dalnic|\bstk\b|povinne ruceni/],
  ['subscriptions', /netflix|spotify|\bhbo\b|disney|youtube|icloud|predplat/],
  ['health', /lekar|\bleky?\b|doktor|\bzubar|\bdm\b|rossmann/],
  ['clothing', /oblecen|\bboty\b|\bbund|zalando|\btric/],
  ['fun', /\bkin[oa]\b|koncert|hospod|\bpiv[oa]\b|vstupenk/],
  ['repairs', /\boprav|instalater|elektrikar/],
  ['equipment', /ikea|nabytek|\bprack|lednic|\bjysk\b|\bobi\b|hornbach|bauhaus/],
  ['salary', /vyplat|\bmzda\b/],
  ['business', /zakazk|podnikan/],
];

/** Podle názvu navrhne vestavěnou kategorii, aby se nemusela vybírat ručně. */
export const guessCategoryKey = (title: string): string | null => {
  const t = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return WORDS.find(([, re]) => re.test(t))?.[0] ?? null;
};
