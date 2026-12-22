import { Check } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { saveTheme } from '../../api/profile';
import { useAuth, useCurrentUser } from '../../auth/AuthContext';
import { useToast } from '../../hooks/useToast';
import { applyTheme, THEMES, type Theme } from '../../lib/theme';

export function ThemePicker() {
  const user = useCurrentUser();
  const { refresh } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState<Theme | null>(null);

  const choose = async (theme: Theme) => {
    if (theme === user.settings.theme) return;
    const previous = user.settings.theme;
    applyTheme(theme); // okamžitý náhled
    setSaving(theme);
    try {
      await saveTheme(user.id, theme);
      await refresh();
      toast('Vzhled byl uložen.', 'success');
    } catch (err) {
      applyTheme(previous);
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="nd-form">
      <p className="nd-muted" style={{ fontSize: 'var(--nd-fs-sm)' }}>
        Vzhled si nastavuje každý člen sám. Ostatním se tvoje volba nezmění.
      </p>
      <div className="nd-theme-grid" role="radiogroup" aria-label="Motiv aplikace">
        {THEMES.map((t) => {
          const active = user.settings.theme === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={active}
              className="nd-theme-option"
              disabled={saving !== null}
              onClick={() => void choose(t.value)}
            >
              <span className="nd-theme-option__preview" style={{ background: t.swatch[0] }} aria-hidden>
                <span style={{ background: t.swatch[1] }} />
                <span style={{ background: t.swatch[2] }} />
              </span>
              <span className="nd-theme-option__label">
                {t.label}
                {active && (
                  <span className="nd-pill nd-pill--success">
                    <Check size={12} /> Aktivní
                  </span>
                )}
              </span>
              <span className="nd-theme-option__desc">{t.description}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
