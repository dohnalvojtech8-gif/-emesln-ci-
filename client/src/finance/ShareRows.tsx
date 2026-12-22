import type { ReactNode } from 'react';
import { SHARE_LABELS, type ShareState } from '../api/finance';
import type { Member } from '../api/types';
import { Pill, ProfileAvatar } from '../components';
import { displayName } from '../lib/format';
import { formatAmount, formatMoney } from '../lib/money';

const TONES: Record<ShareState, 'success' | 'danger' | 'gold' | 'orange' | undefined> = { paid: 'success', overdue: 'danger', partial: 'orange', unpaid: undefined, cancelled: undefined };
export const SharePill = ({ status }: { status: ShareState }) => <Pill tone={TONES[status]}>{SHARE_LABELS[status]}</Pill>;

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <span className="nd-progress" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${percent}%` }} />
    </span>
  );
}

/** Řádek člena: kolik už zaplatil z toho, co má. */
export function ShareRow({ member, name, paid, amount, status, action }: { member?: Member; name?: string; paid: number; amount: number; status: ShareState; action?: ReactNode }) {
  const label = member ? displayName(member) : (name ?? 'Bývalý člen');
  return (
    <li className="nd-share">
      {member ? <ProfileAvatar person={member} size={34} /> : <span className="nd-row__icon" aria-hidden />}
      <span className="nd-share__body">
        <span className="nd-share__line">
          <span>{label}</span>
          <span>
            {formatAmount(paid)} / {formatMoney(amount)}
          </span>
        </span>
        <Progress value={paid} max={amount} label={`${label}: zaplaceno`} />
      </span>
      {action ?? <SharePill status={status} />}
    </li>
  );
}
