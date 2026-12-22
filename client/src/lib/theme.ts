export const THEMES = [
  { value: 'midnight', label: 'Midnight', description: 'Antracit, elektrická fialová a modrá', swatch: ['#0b0c10', '#8b5cf6', '#3b82f6'], meta: '#0b0c10' },
  { value: 'emerald', label: 'Emerald', description: 'Antracit a smaragdová', swatch: ['#0a0d0c', '#10b981', '#6ee7b7'], meta: '#0a0d0c' },
  { value: 'luxury', label: 'Luxury', description: 'Černá a zlatá', swatch: ['#0a0a0c', '#e8b84a', '#b8860b'], meta: '#0a0a0c' },
  { value: 'clean', label: 'Clean', description: 'Světlý a čistý', swatch: ['#f4f5f8', '#4f46e5', '#ffffff'], meta: '#f4f5f8' },
] as const;

export type Theme = (typeof THEMES)[number]['value'];
export const DEFAULT_THEME: Theme = 'midnight';
const STORAGE_KEY = 'md-theme';

export const isTheme = (v: unknown): v is Theme => THEMES.some((t) => t.value === v);

/** Použije motiv na celé aplikaci a zapamatuje si ho pro příští načtení (ještě před přihlášením). */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', THEMES.find((t) => t.value === theme)?.meta ?? '#0b0c10');
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* soukromý režim prohlížeče – motiv se jen nezapamatuje */
  }
}

export function storedTheme(): Theme {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return isTheme(v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}
