import { History, Lock, UserRound } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useMemberProfile } from '../api/hooks';
import { PROFILE_SECTIONS, SECTION_LABELS } from '../api/types';
import { Card, EmptyState, ErrorState, LinkButton, LoadingState, Pill, ProfileAvatar } from '../components';
import { useCurrentUser } from '../auth/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { displayName, formatDateTime, fullName } from '../lib/format';

export function MyProfilePage() {
  return <ProfileView id={useCurrentUser().id} />;
}

export function MemberProfilePage() {
  const { id = '' } = useParams();
  return <ProfileView id={id} />;
}

function ProfileView({ id }: { id: string }) {
  const profile = useMemberProfile(id);
  const { online } = useRealtime();

  if (profile.isPending) return <LoadingState />;
  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} title="Profil se nepodařilo načíst" />;
  const p = profile.data;

  return (
    <div className="nd-page">
      <Card>
        <div className="nd-profile-head">
          <ProfileAvatar firstName={p.firstName} lastName={p.lastName} accent={p.accent} size={72} showStatus online={online.has(p.id)} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="nd-profile-head__name">{fullName(p)}</div>
            <div className="nd-muted">{p.nickname ? `„${p.nickname}“` : displayName(p)}</div>
          </div>
          {p.isSelf && (
            <LinkButton to="/nastaveni">Upravit profil</LinkButton>
          )}
        </div>
      </Card>

      <div className="nd-dashboard">
        <Card title="Osobní přehled" icon={<UserRound size={18} />}>
          {p.overview ? (
            <>
              <p>{p.overview.bio || <span className="nd-muted">Bez popisu.</span>}</p>
              <p className="nd-muted" style={{ fontSize: 'var(--nd-fs-sm)' }}>
                Členem od {formatDateTime(p.overview.memberSince)}
              </p>
            </>
          ) : (
            <EmptyState icon={<Lock size={20} />} title="Soukromé" text={`${displayName(p)} tuto část profilu nesdílí.`} />
          )}
        </Card>
        <Card title={p.isSelf ? 'Co sdílím' : 'Co s tebou sdílí'} icon={<Lock size={18} />}>
          <div className="nd-section-list">
            {PROFILE_SECTIONS.map((s) => {
              const visible = p.visibleSections.includes(s);
              return (
                <Pill key={s} tone={visible ? 'success' : undefined}>
                  {SECTION_LABELS[s]}: {visible ? 'viditelné' : 'skryté'}
                </Pill>
              );
            })}
          </div>
        </Card>
        {p.isSelf && (
          <Card title="Historie" icon={<History size={18} />} detailTo="/historie" detailLabel="Otevřít">
            <p className="nd-muted" style={{ fontSize: 'var(--nd-fs-sm)' }}>
              Tvoje soukromé změny a společné události domácnosti. Záznamy nelze upravit ani smazat.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
