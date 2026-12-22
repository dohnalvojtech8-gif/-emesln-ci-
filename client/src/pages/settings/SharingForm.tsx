import { useEffect, useState, type FormEvent } from 'react';
import { errorMessage } from '../../api/client';
import { useMembers } from '../../api/hooks';
import { saveSharing } from '../../api/profile';
import { PROFILE_SECTIONS, SECTION_LABELS, VISIBILITY_LABELS, type ProfileSection, type SharingSetting, type Visibility } from '../../api/types';
import { useAuth, useCurrentUser } from '../../auth/AuthContext';
import { Button, Segmented } from '../../components';
import { useToast } from '../../hooks/useToast';
import { displayName } from '../../lib/format';

export function SharingForm() {
  const user = useCurrentUser();
  const { refresh } = useAuth();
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
      await saveSharing(user.id, user.sharing, sharing);
      await refresh();
      toast('Nastavení sdílení bylo uloženo.', 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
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
                  {others.length === 0 && <span className="nd-muted">V domácnosti zatím nikdo další není.</span>}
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
