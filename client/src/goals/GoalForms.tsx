import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Sharing } from '../api/finance';
import { addGoalEntry, saveGoal, type Goal } from '../api/goals';
import { useHousehold } from '../auth/AuthContext';
import { FormField, Segmented } from '../components';
import { MoneyField, ScopeField, SharingField, sharingError } from '../finance/fields';
import { FormModal } from '../finance/FormModal';
import { useAction } from '../hooks/useAction';
import { todayISO } from '../lib/dates';
import { formatMoney, parseMoney, toInput } from '../lib/money';

const IDEAS = ['Rezerva', 'Dovolená', 'Auto', 'Vybavení', 'Oprava domu', 'Splacení dluhu'];

export function GoalForm({ edit, onClose }: { edit?: Goal; onClose: () => void }) {
  const household = useHousehold();
  const navigate = useNavigate();
  const { busy, run } = useAction();
  const [title, setTitle] = useState(edit?.title ?? '');
  const [targetText, setTarget] = useState(toInput(edit?.target));
  const [deadline, setDeadline] = useState(edit?.deadline ?? '');
  const [shared, setShared] = useState(edit ? edit.household_id !== null : false);
  const [sharing, setSharing] = useState<Sharing>({ visibility: edit?.visibility ?? 'private', allowed: edit?.allowed_user_ids ?? [] });
  const [note, setNote] = useState(edit?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const target = parseMoney(targetText);
    if (!title.trim()) return setError('Napiš, na co spoříš.');
    if (!target) return setError('Zadej cílovou částku.');
    if (!edit && deadline && deadline < todayISO()) return setError('Termín už uplynul.');
    const problem = sharingError(sharing, false);
    if (problem) return setError(problem);
    setError(null);
    let id = '';
    const ok = await run(async () => {
      id = await saveGoal({ title, note, target, deadline: deadline || null, householdId: shared ? household.id : null, sharing }, edit?.id);
    }, edit ? 'Změny jsou uložené.' : 'Cíl je založený.');
    if (!ok) return;
    onClose();
    if (!edit) navigate(`/cile/${id}`);
  };

  return (
    <FormModal title={edit ? 'Upravit cíl' : 'Nový cíl'} submit={edit ? 'Uložit změny' : 'Založit cíl'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <FormField label="Na co" value={title} maxLength={80} autoComplete="off" placeholder="Třeba dovolená" onChange={(e) => setTitle(e.target.value)} />
      {!edit && !title && (
        <div className="nd-chips">
          {IDEAS.map((i) => (
            <button key={i} type="button" className="nd-chip" onClick={() => setTitle(i)}>
              {i}
            </button>
          ))}
        </div>
      )}
      <MoneyField label="Kolik potřebuješ" value={targetText} onChange={setTarget} />
      <FormField label="Do kdy (nepovinné)" type="date" value={deadline} min={edit ? undefined : todayISO()} onChange={(e) => setDeadline(e.target.value)} />
      {!edit && (
        <ScopeField
          shared={shared}
          onChange={(next) => {
            setShared(next);
            setSharing({ visibility: next ? 'shared' : 'private', allowed: [] });
          }}
        />
      )}
      <SharingField shared={shared} value={sharing} onChange={setSharing} owner={edit?.owner_id} />
      <FormField as="textarea" label="Poznámka" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
    </FormModal>
  );
}

/** Vklad, nebo výběr. Odložené peníze nejsou výdaj, proto se do výdajů nepočítají. */
export function GoalEntryForm({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const { busy, run } = useAction();
  const [withdraw, setWithdraw] = useState(false);
  const [text, setText] = useState('');
  const [day, setDay] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const left = Math.max(0, goal.target - goal.saved);

  const submit = async () => {
    const amount = parseMoney(text);
    if (!amount) return setError('Zadej částku větší než nula.');
    if (withdraw && amount > goal.saved) return setError(`Vybrat jde nejvýš ${formatMoney(goal.saved)}.`);
    if (!day || day > todayISO()) return setError('Zadej dnešní nebo dřívější datum.');
    setError(null);
    if (await run(() => addGoalEntry(goal.id, withdraw ? -amount : amount, day, note), withdraw ? 'Výběr je zapsaný.' : 'Vklad je zapsaný.')) onClose();
  };
  return (
    <FormModal title={goal.title} submit={withdraw ? 'Zapsat výběr' : 'Zapsat vklad'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <p className="nd-lead">
        <span>Uloženo</span>
        <strong>
          {formatMoney(goal.saved)} z {formatMoney(goal.target)}
        </strong>
      </p>
      {goal.saved > 0 && (
        <Segmented
          label="Vklad nebo výběr"
          value={withdraw ? 'out' : 'in'}
          onChange={(v) => setWithdraw(v === 'out')}
          options={[
            { value: 'in', label: 'Vložit' },
            { value: 'out', label: 'Vybrat' },
          ]}
        />
      )}
      <MoneyField label="Částka" value={text} onChange={setText} hint={!withdraw && left > 0 ? `Do cíle zbývá ${formatMoney(left)}` : undefined} />
      <FormField label="Datum" type="date" value={day} max={todayISO()} onChange={(e) => setDay(e.target.value)} />
      <FormField label="Poznámka" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
    </FormModal>
  );
}
