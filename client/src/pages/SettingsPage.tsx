import { Check, KeyRound, Palette, ShieldCheck, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError, fieldErrors } from '../api/client';
import { useMembers } from '../api/hooks';
import { PROFILE_SECTIONS, SECTION_LABELS, VISIBILITY_LABELS, type Accent, type OwnProfile, type ProfileSection, type SharingSetting, type Visibility } from '../api/types';
import { useAuth, useCurrentUser } from '../auth/AuthContext';
import { Button, Card, FormField, Segmented } from '../components';
import { useToast } from '../hooks/useToast';
import { displayName } from '../lib/format';
import { applyTheme, THEMES, type Theme } from '../lib/theme';

type Tab = 'profil' | 'vzhled' | 'sdileni' | 'zabezpeceni';

const ACCENTS: { value: Accent; label: string }[] = [
  { value: 'gold', label: 'Zlatá' },
  { value: 'blue', label: 'Modrá' },
  { value: 'violet', label: 'Fialová' },
  { value: 'green', label: 'Zelená' },
];

const TIMEZONES = ['Europe/Prague', 'Europe/Bratislava', 'Europe/Vienna', 'Europe/Berlin', 'Europe/London', 'UTC'];

function ProfileForm() {
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    nickname: user.nickname,
    bio: user.bio,
    accent: user.accent,
    language: user.settings.language,
    timezone: user.settings.timezone,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const { profile } = await api.patch<{ profile: OwnProfile }>('/profile', {
        firstName: form.firstName,
        lastName: form.lastName,
        nickname: form.nickname,
        bio: form.bio,
        accent: form.accent,
        settings: { language: form.language, timezone: form.timezone },
      });
      setUser(profile);
      toast('Profil byl uložen.', 'success');
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(err instanceof ApiError ? err.message : 'Uložení se nezdařilo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="nd-form" onSubmit={submit}>
      <div className="nd-form__row">
        <FormField label="Jméno" required value={form.firstName} onChange={set('firstName')} error={errors.firstName} maxLength={60} />
        <FormField label="Příjmení" required value={form.lastName} onChange={set('lastName')} error={errors.lastName} maxLength={60} />
        <FormField label="Přezdívka" value={form.nickname} onChange={set('nickname')} error={errors.nickname} maxLength={40} />
      </div>
      <FormField as="textarea" label="O mně" value={form.bio} onChange={set('bio')} error={errors.bio} maxLength={500} hint="Viditelné podle nastavení sdílení „Osobní přehled“." />
      <div className="nd-form__row">
        <FormField as="select" label="Barva profilu" value={form.accent} onChange={set('accent')}>
          {ACCENTS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </FormField>
        <FormField as="select" label="Jazyk" value={form.language} onChange={set('language')} hint="Aplikace je zatím v češtině.">
          <option value="cs">Čeština</option>
          <option value="en">English</option>
        </FormField>
        <FormField as="select" label="Časové pásmo" value={form.timezone} onChange={set('timezone')} error={errors['settings.timezone']}>
          {[...new Set([form.timezone, ...TIMEZONES])].map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </FormField>
      </div>
      <FormField label="E-mail pro přihlášení" value={user.email} disabled readOnly />
      <div className="nd-form__actions">
        <Button type="submit" variant="primary" loading={busy}>
          Uložit profil
        </Button>
      </div>
    </form>
  );
}

function SharingForm() {
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const toast = useToast();
  const members = useMembers();
  const others = (members.data ?? []).filter((m) => m.id !== user.id);
  const [sharing, setSharing] = useState<Record<ProfileSection, SharingSetting>>(user.sharing);
  const [busy, setBusy] = useState(false);
  useEffect(() => setSharing(user.sharing), [user.sharing]);

  const update = (section: ProfileSection, patch: Partial<SharingSetting>) =>
    setSharing((s) => ({ ...s, [section]: { ...s[section], ...patch } }));

  const invalid = PROFILE_SECTIONS.some((s) => sharing[s].visibility === 'selected' && sharing[s].allowedUserIds.length === 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { profile } = await api.put<{ profile: OwnProfile }>('/profile/sharing', sharing);
      setUser(profile);
      toast('Nastavení sdílení bylo uloženo.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Uložení se nezdařilo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="nd-form" onSubmit={submit}>
      <p className="nd-muted" style={{ fontSize: 'var(--nd-fs-sm)' }}>
        Urči, které části svého profilu uvidí ostatní. Soukromé údaje server ostatním nevydá ani přímým dotazem.
      </p>
      <div>
        {PROFILE_SECTIONS.map((section) => {
          const setting = sharing[section];
          return (
            <div key={section} className="nd-sharing-row">
              <strong style={{ fontSize: 'var(--nd-fs-sm)', fontWeight: 600 }}>{SECTION_LABELS[section]}</strong>
              <Segmented<Visibility>
                label={`Viditelnost: ${SECTION_LABELS[section]}`}
                value={setting.visibility}
                onChange={(v) => update(section, { visibility: v, allowedUserIds: v === 'selected' ? setting.allowedUserIds : [] })}
                options={(['private', 'selected', 'shared'] as const).map((v) => ({ value: v, label: VISIBILITY_LABELS[v] }))}
              />
              {setting.visibility === 'selected' && (
                <div className="nd-sharing-row__members">
                  {others.map((m) => (
                    <label key={m.id} className="nd-check">
                      <input
                        type="checkbox"
                        checked={setting.allowedUserIds.includes(m.id)}
                        onChange={(e) =>
                          update(section, {
                            allowedUserIds: e.target.checked
                              ? [...setting.allowedUserIds, m.id]
                              : setting.allowedUserIds.filter((id) => id !== m.id),
                          })
                        }
                      />
                      {displayName(m)}
                    </label>
                  ))}
                  {setting.allowedUserIds.length === 0 && <span className="nd-field__error">Vyber alespoň jednoho člena.</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="nd-form__actions">
        <Button type="submit" variant="primary" loading={busy} disabled={invalid}>
          Uložit sdílení
        </Button>
      </div>
    </form>
  );
}

function ThemePicker() {
  const user = useCurrentUser();
  const { setUser } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState<Theme | null>(null);

  const choose = async (theme: Theme) => {
    if (theme === user.settings.theme) return;
    const previous = user.settings.theme;
    applyTheme(theme); // okamžitý náhled
    setSaving(theme);
    try {
      const { profile } = await api.patch<{ profile: OwnProfile }>('/profile', { settings: { theme } });
      setUser(profile);
      toast('Vzhled byl uložen.', 'success');
    } catch (err) {
      applyTheme(previous);
      toast(err instanceof ApiError ? err.message : 'Uložení se nezdařilo.', 'error');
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

function PasswordForm() {
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) {
      setErrors({ confirm: 'Hesla se neshodují.' });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await api.post('/auth/password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      toast('Heslo bylo změněno. Ostatní zařízení byla odhlášena.', 'success');
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(Object.keys(fe).length ? fe : { currentPassword: err instanceof ApiError ? err.message : 'Změna se nezdařila.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="nd-form" onSubmit={submit}>
      <FormField
        label="Současné heslo"
        type="password"
        autoComplete="current-password"
        required
        value={form.currentPassword}
        onChange={(e) => setForm((f) => ({ ...f, currentPassword: e.target.value }))}
        error={errors.currentPassword}
      />
      <div className="nd-form__row">
        <FormField
          label="Nové heslo"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          value={form.newPassword}
          onChange={(e) => setForm((f) => ({ ...f, newPassword: e.target.value }))}
          error={errors.newPassword}
          hint="Alespoň 10 znaků."
        />
        <FormField
          label="Nové heslo znovu"
          type="password"
          autoComplete="new-password"
          required
          value={form.confirm}
          onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
          error={errors.confirm}
        />
      </div>
      <div className="nd-form__actions">
        <Button type="submit" variant="primary" loading={busy} disabled={!form.currentPassword || form.newPassword.length < 10}>
          Změnit heslo
        </Button>
      </div>
    </form>
  );
}

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (['profil', 'vzhled', 'sdileni', 'zabezpeceni'] as const).find((t) => t === params.get('tab')) ?? 'profil';
  const setTab = (t: Tab) => setParams(t === 'profil' ? {} : { tab: t }, { replace: true });

  const meta = {
    profil: { title: 'Profil', icon: <UserRound size={18} />, body: <ProfileForm /> },
    vzhled: { title: 'Vzhled', icon: <Palette size={18} />, body: <ThemePicker /> },
    sdileni: { title: 'Viditelnost údajů', icon: <ShieldCheck size={18} />, body: <SharingForm /> },
    zabezpeceni: { title: 'Heslo a zabezpečení', icon: <KeyRound size={18} />, body: <PasswordForm /> },
  }[tab];

  return (
    <div className="nd-page">
      <Segmented<Tab>
        label="Sekce nastavení"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'profil', label: 'Profil' },
          { value: 'vzhled', label: 'Vzhled' },
          { value: 'sdileni', label: 'Sdílení' },
          { value: 'zabezpeceni', label: 'Zabezpečení' },
        ]}
      />
      <Card title={meta.title} icon={meta.icon}>
        {meta.body}
      </Card>
    </div>
  );
}
