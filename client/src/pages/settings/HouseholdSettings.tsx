import { Copy, Share2, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { createInvitation, inviteLink, removeMember, renameHousehold, revokeInvitation, setRole } from '../../api/household';
import { useInvitations, useMembers } from '../../api/hooks';
import { ROLE_LABELS, type Member, type MemberRole } from '../../api/types';
import { useAuth, useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { Button, ErrorState, FormField, LoadingState, Modal, Pill, ProfileAvatar } from '../../components';
import { useAction } from '../../hooks/useAction';
import { useToast } from '../../hooks/useToast';
import { displayName, formatDateTime, fullName } from '../../lib/format';

function NameForm() {
  const household = useHousehold();
  const [name, setName] = useState(household.name);
  const { busy, run } = useAction();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => renameHousehold(household.id, name), 'Název je uložený.');
  };
  return (
    <form className="nd-inline-form" onSubmit={submit}>
      <FormField label="Název domácnosti" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      <Button type="submit" variant="primary" loading={busy} disabled={!name.trim() || name.trim() === household.name}>
        Uložit
      </Button>
    </form>
  );
}

function MemberRow({ member, admin, self, onRemove }: { member: Member; admin: boolean; self: boolean; onRemove: () => void }) {
  const { busy, run } = useAction();
  return (
    <li className="nd-person-row">
      <ProfileAvatar person={member} size={40} />
      <span className="nd-person-row__text">
        <strong>{displayName(member)}</strong>
        <span className="nd-muted">{fullName(member)}</span>
      </span>
      {admin ? (
        <select
          className="nd-field__control nd-person-row__role"
          aria-label={`Role: ${fullName(member)}`}
          value={member.role}
          disabled={busy}
          onChange={(e) => void run(() => setRole(member.id, e.target.value as MemberRole), 'Role je změněná.')}
        >
          {(['admin', 'member'] as const).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      ) : (
        <Pill tone={member.role === 'admin' ? 'violet' : undefined}>{ROLE_LABELS[member.role]}</Pill>
      )}
      {(admin || self) && (
        <Button variant="ghost" onClick={onRemove}>
          {self ? 'Odejít' : 'Odebrat'}
        </Button>
      )}
    </li>
  );
}

function Invitations() {
  const toast = useToast();
  const invitations = useInvitations(true);
  const { busy, run } = useAction();
  const [email, setEmail] = useState('');
  const [role, setInviteRole] = useState<MemberRole>('member');
  const [created, setCreated] = useState<{ email: string; link: string } | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const token = await createInvitation(email, role);
      setCreated({ email: email.trim().toLowerCase(), link: inviteLink(token) });
      setEmail('');
    });
  };
  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Odkaz je zkopírovaný.', 'success');
    } catch {
      toast('Odkaz se nepodařilo zkopírovat, označ ho prosím ručně.', 'error');
    }
  };

  return (
    <>
      <form className="nd-inline-form" onSubmit={submit}>
        <FormField label="E-mail nového člena" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <FormField as="select" label="Role" value={role} onChange={(e) => setInviteRole(e.target.value as MemberRole)}>
          <option value="member">{ROLE_LABELS.member}</option>
          <option value="admin">{ROLE_LABELS.admin}</option>
        </FormField>
        <Button type="submit" variant="primary" icon={<UserPlus size={16} />} loading={busy} disabled={!email.trim()}>
          Vytvořit pozvánku
        </Button>
      </form>
      {created && (
        <div className="nd-invite" role="status">
          <p>
            Pozvánka pro <strong>{created.email}</strong> je připravená. E-mail neposíláme, odkaz pošli svou cestou. Znovu už ho neukážeme.
          </p>
          <input className="nd-field__control" readOnly value={created.link} aria-label="Odkaz s pozvánkou" onFocus={(e) => e.target.select()} />
          <div className="nd-form__actions">
            <Button icon={<Copy size={16} />} onClick={() => void copy(created.link)}>
              Kopírovat
            </Button>
            {typeof navigator.share === 'function' && (
              <Button
                icon={<Share2 size={16} />}
                onClick={() => void navigator.share({ title: 'Náš domov', text: 'Pozvánka do naší domácnosti', url: created.link }).catch(() => undefined)}
              >
                Poslat
              </Button>
            )}
          </div>
        </div>
      )}
      {invitations.isPending && <LoadingState rows={2} />}
      {invitations.isError && <ErrorState error={invitations.error} onRetry={() => void invitations.refetch()} />}
      {!!invitations.data?.length && (
        <ul className="nd-person-list">
          {invitations.data.map((i) => (
            <li key={i.id} className="nd-person-row">
              <span className="nd-person-row__text">
                <strong>{i.email}</strong>
                <span className="nd-muted">
                  {ROLE_LABELS[i.role]}, platí do {formatDateTime(i.expiresAt)}
                </span>
              </span>
              <Button variant="ghost" disabled={busy} onClick={() => void run(() => revokeInvitation(i.id), 'Pozvánka je zrušená.')}>
                Zrušit
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function HouseholdSettings() {
  const user = useCurrentUser();
  const household = useHousehold();
  const { refresh } = useAuth();
  const admin = household.role === 'admin';
  const members = useMembers();
  const { busy, run } = useAction();
  const [leaving, setLeaving] = useState<Member | null>(null);
  const self = leaving?.id === user.id;
  const last = members.data?.length === 1;

  const confirm = async () => {
    if (!leaving) return;
    if (await run(() => removeMember(leaving.id), self ? undefined : 'Člen je odebraný.')) {
      setLeaving(null);
      if (self) await refresh();
    }
  };

  return (
    <div className="nd-stack">
      {admin ? <NameForm key={household.name} /> : <p>{household.name}</p>}
      <section>
        <h3 className="nd-subtitle">Členové</h3>
        {members.isPending && <LoadingState rows={3} />}
        {members.isError && <ErrorState error={members.error} onRetry={() => void members.refetch()} />}
        <ul className="nd-person-list">
          {members.data?.map((m) => (
            <MemberRow key={m.id} member={m} admin={admin} self={m.id === user.id} onRemove={() => setLeaving(m)} />
          ))}
        </ul>
        <p className="nd-muted nd-small">Správce zve a odebírá členy. Do soukromých údajů ostatních nevidí.</p>
      </section>
      {admin && (
        <section>
          <h3 className="nd-subtitle">Pozvat dalšího člena</h3>
          <Invitations />
        </section>
      )}
      <Modal
        open={!!leaving}
        title={self ? 'Odejít z domácnosti?' : `Odebrat: ${leaving ? fullName(leaving) : ''}?`}
        onClose={() => setLeaving(null)}
        footer={
          <>
            <Button onClick={() => setLeaving(null)}>Zpět</Button>
            <Button variant="danger" loading={busy} onClick={() => void confirm()}>
              {self ? 'Odejít' : 'Odebrat'}
            </Button>
          </>
        }
      >
        <p>
          {self && last
            ? 'Jsi poslední člen. Po odchodu už tuhle domácnost ani její společná data nikdo neotevře.'
            : self
              ? 'Přestaneš vidět společná data. Vrátit se můžeš jen na novou pozvánku.'
              : 'Přestane vidět společná data domácnosti. Jeho osobní údaje mu zůstanou.'}
        </p>
      </Modal>
    </div>
  );
}
