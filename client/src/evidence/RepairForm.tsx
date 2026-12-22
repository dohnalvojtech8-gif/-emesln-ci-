import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { REPAIR_STATES, saveRepair, useItems, type Repair, type RepairState } from '../api/evidence';
import { uploadFile } from '../api/files';
import type { Sharing } from '../api/finance';
import { useMembers } from '../api/hooks';
import { useCurrentUser, useHousehold } from '../auth/AuthContext';
import { FormField, ProfileAvatar } from '../components';
import { PhotoField } from '../files/PhotoField';
import { ScopeField, SharingField, sharingError } from '../finance/fields';
import { FormModal } from '../finance/FormModal';
import { useAction } from '../hooks/useAction';
import { todayISO } from '../lib/dates';
import { displayName } from '../lib/format';
import { toInput } from '../lib/money';
import { optionalMoney } from './ItemForms';

export function RepairForm({ edit, itemId, onClose }: { edit?: Repair; itemId?: string; onClose: () => void }) {
  const user = useCurrentUser();
  const household = useHousehold();
  const members = useMembers().data ?? [];
  const items = (useItems().data ?? []).filter((i) => i.status === 'owned' || i.id === edit?.item_id);
  const navigate = useNavigate();
  const { busy, run } = useAction();
  const [title, setTitle] = useState(edit?.title ?? '');
  const [photo, setPhoto] = useState<File | null>(null);
  const [state, setState] = useState<RepairState>((edit?.status as RepairState) ?? 'planned');
  const [plannedOn, setPlannedOn] = useState(edit?.planned_on ?? '');
  const [doneOn, setDoneOn] = useState(edit?.done_on ?? todayISO());
  const [shared, setShared] = useState(edit ? edit.household_id !== null : true);
  const [sharing, setSharing] = useState<Sharing>({ visibility: edit?.visibility ?? 'shared', allowed: edit?.allowed_user_ids ?? [] });
  const [responsible, setResponsible] = useState<string | null>(edit?.responsible_id ?? null);
  const [cost, setCost] = useState(toInput(edit?.cost));
  const [item, setItem] = useState(edit?.item_id ?? itemId ?? '');
  const [place, setPlace] = useState(edit?.place ?? '');
  const [material, setMaterial] = useState(edit?.material ?? '');
  const [note, setNote] = useState(edit?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const isPrivate = sharing.visibility === 'private';

  const submit = async () => {
    const amount = optionalMoney(cost);
    if (!title.trim()) return setError('Napiš, co je potřeba opravit.');
    if (amount === undefined || amount === 0) return setError('Cena nemá správný tvar.');
    if (state === 'done' && (!doneOn || doneOn > todayISO())) return setError('Zadej, kdy byla oprava hotová.');
    const problem = sharingError(sharing, responsible !== null && responsible !== user.id);
    if (problem) return setError(problem);
    setError(null);
    let id = '';
    const ok = await run(async () => {
      id = await saveRepair(
        { title, note, place, material, state, plannedOn: plannedOn || null, doneOn, responsibleId: isPrivate ? null : responsible, cost: amount, itemId: item || null, householdId: shared ? household.id : null, sharing },
        edit?.id,
      );
      if (photo) await uploadFile(user.id, photo, { entity: 'repair', id, kind: 'photo' });
    }, edit ? 'Změny jsou uložené.' : 'Oprava je zapsaná.');
    if (!ok) return;
    onClose();
    if (!edit) navigate(`/evidence/opravy/${id}`);
  };

  return (
    <FormModal title={edit ? 'Upravit opravu' : 'Nová oprava'} submit={edit ? 'Uložit změny' : 'Uložit opravu'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <FormField label="Co opravit" value={title} maxLength={120} autoComplete="off" placeholder="Třeba kapající kohoutek" onChange={(e) => setTitle(e.target.value)} />
      {!edit && <PhotoField label="Fotka" value={photo} onChange={setPhoto} />}
      <div className="nd-form__row">
        <FormField as="select" label="Stav" value={state} onChange={(e) => setState(e.target.value as RepairState)}>
          {(Object.keys(REPAIR_STATES) as RepairState[])
            .filter((s) => edit || s !== 'cancelled')
            .map((s) => (
              <option key={s} value={s}>
                {REPAIR_STATES[s]}
              </option>
            ))}
        </FormField>
        {state === 'done' ? (
          <FormField label="Hotovo dne" type="date" value={doneOn} max={todayISO()} onChange={(e) => setDoneOn(e.target.value)} />
        ) : (
          <FormField label="Termín (ukáže se v kalendáři)" type="date" value={plannedOn} onChange={(e) => setPlannedOn(e.target.value)} />
        )}
      </div>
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
      {!isPrivate && members.length > 1 && (
        <fieldset className="nd-fieldset">
          <legend className="nd-field__label">Kdo to má na starosti</legend>
          <div className="nd-chips">
            {members.map((m) => (
              <button key={m.id} type="button" className="nd-chip" aria-pressed={responsible === m.id} onClick={() => setResponsible(responsible === m.id ? null : m.id)}>
                <ProfileAvatar person={m} size={22} />
                {displayName(m)}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="nd-form__row">
        <FormField label="Cena v Kč" inputMode="decimal" value={cost} hint="Výdaj pak zapíšeš jedním tlačítkem z detailu." onChange={(e) => setCost(e.target.value)} />
        <FormField label="Místo" value={place} maxLength={120} autoComplete="off" onChange={(e) => setPlace(e.target.value)} />
      </div>
      {items.length > 0 && (
        <FormField as="select" label="Patří k věci z majetku" value={item} onChange={(e) => setItem(e.target.value)}>
          <option value="">Žádná</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.title}
            </option>
          ))}
        </FormField>
      )}
      <FormField label="Materiál" value={material} maxLength={1000} onChange={(e) => setMaterial(e.target.value)} />
      <FormField as="textarea" label="Popis" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
    </FormModal>
  );
}
