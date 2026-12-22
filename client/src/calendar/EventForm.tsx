import { useState } from 'react';
import { changeSeries, saveEvent, type CalendarEvent, type EventInput, type EventKind, type SeriesScope } from '../api/calendar';
import type { RepeatUnit, Sharing } from '../api/finance';
import { useMembers } from '../api/hooks';
import { FormField, ProfileAvatar, Switch } from '../components';
import { sharingError, SharingField } from '../finance/fields';
import { FormModal } from '../finance/FormModal';
import { EVERY_ERROR, parseEvery, RepeatField } from '../finance/RepeatField';
import { useAction } from '../hooks/useAction';
import { addDays, diffDays, todayISO } from '../lib/dates';
import { displayName } from '../lib/format';
import { parseMoney, toInput } from '../lib/money';
import { useNavigate } from 'react-router-dom';
import { KINDS } from './kinds';
import { SeriesChoice } from './SeriesChoice';

export const REMINDERS = [
  { value: 0, label: 'Na začátku' },
  { value: 60, label: 'Hodinu předem' },
  { value: 1440, label: 'Den předem' },
  { value: 10080, label: 'Týden předem' },
];
export const reminderLabel = (m: number) => REMINDERS.find((r) => r.value === m)?.label ?? (m < 120 ? `${m} minut předem` : `${Math.round(m / 60)} hodin předem`);

/** Nová událost je soukromá, dokud si uživatel sám nezvykne na společné. */
const SCOPE_KEY = 'nd-udalost-spolecna';

const plusHour = (t: string) => `${String(Math.min(23, Number(t.slice(0, 2)) + 1)).padStart(2, '0')}:${Number(t.slice(0, 2)) >= 23 ? '59' : t.slice(3, 5)}`;

/** Nová událost, nebo úprava. U opakované se po uložení zeptá, kterých termínů se změna týká. */
export function EventForm({ edit, day, onClose }: { edit?: CalendarEvent; day?: string; onClose: () => void }) {
  const members = useMembers().data ?? [];
  const navigate = useNavigate();
  const { busy, run } = useAction();
  const length = edit ? diffDays(edit.starts_on, edit.ends_on) : 0;
  const first = day ?? edit?.starts_on ?? todayISO();

  const [title, setTitle] = useState(edit?.title ?? '');
  const [startsOn, setStartsOn] = useState(first);
  const [endsOn, setEndsOn] = useState(addDays(first, length));
  const [allDay, setAllDay] = useState(edit ? !edit.start_time : false);
  const [startTime, setStartTime] = useState(edit?.start_time?.slice(0, 5) ?? '17:00');
  const [endTime, setEndTime] = useState(edit ? (edit.end_time?.slice(0, 5) ?? '') : '18:00');
  const [place, setPlace] = useState(edit?.place ?? '');
  const [sharing, setSharing] = useState<Sharing>({ visibility: edit?.visibility ?? (localStorage.getItem(SCOPE_KEY) === '1' ? 'shared' : 'private'), allowed: edit?.allowed_user_ids ?? [] });
  const [people, setPeople] = useState<string[]>(edit?.participant_ids ?? []);
  const [responsible, setResponsible] = useState(edit?.responsible_id ?? '');
  const [remind, setRemind] = useState<number[]>(edit?.remind ?? [60]);
  const [unit, setUnit] = useState<RepeatUnit | null>((edit?.unit as RepeatUnit) ?? null);
  const [every, setEvery] = useState(String(edit?.every ?? 1));
  const [until, setUntil] = useState(edit?.until ?? '');
  const [kind, setKind] = useState<EventKind>((edit?.kind as EventKind) ?? 'event');
  const [amountText, setAmount] = useState(toInput(edit?.amount ?? undefined));
  const [note, setNote] = useState(edit?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<EventInput | null>(null);

  const isPrivate = sharing.visibility === 'private';
  const visibleTo = members.filter((m) => sharing.visibility === 'shared' || m.id === edit?.owner_id || sharing.allowed.includes(m.id) || people.includes(m.id));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const finish = (input: EventInput, scope?: SeriesScope) =>
    run(
      async () => {
        if (!edit) {
          localStorage.setItem(SCOPE_KEY, input.sharing.visibility === 'shared' ? '1' : '0');
          return saveEvent(input);
        }
        if (!scope) return saveEvent(input, edit.id);
        const id = await changeSeries(edit.id, first, scope, input);
        // Upravený termín je teď samostatná událost, detail se proto přepne na ni.
        navigate(`/kalendar/${id}?den=${input.startsOn}`, { replace: true });
      },
      edit ? 'Změny jsou uložené.' : 'Událost je v kalendáři.',
    ).then((ok) => ok && onClose());

  const submit = () => {
    const amount = amountText.trim() ? parseMoney(amountText) : null;
    const times = parseEvery(every);
    if (!title.trim()) return setError('Napiš název události.');
    if (!startsOn || !endsOn) return setError('Zadej datum.');
    if (endsOn < startsOn) return setError('Konec nemůže být před začátkem.');
    if (!allDay && !startTime) return setError('Zadej čas, nebo zapni celý den.');
    if (!allDay && endTime && endsOn === startsOn && endTime < startTime) return setError('Konec nemůže být před začátkem.');
    if (amountText.trim() && !amount) return setError('Částka nemá správný tvar.');
    if (unit && !times) return setError(EVERY_ERROR);
    if (unit && until && until < startsOn) return setError('Opakování nemůže skončit před začátkem.');
    const problem = sharingError(sharing, people.length > 0 || responsible !== '');
    if (problem) return setError(problem);
    setError(null);
    const input: EventInput = {
      title,
      note,
      place,
      kind,
      startsOn,
      startTime: allDay ? null : startTime,
      endsOn,
      endTime: allDay || !endTime ? null : endTime,
      responsibleId: isPrivate ? null : responsible || null,
      participantIds: isPrivate ? [] : people,
      amount,
      remind: [...remind].sort((a, b) => a - b),
      unit,
      every: unit ? times! : 1,
      until: unit && until ? until : null,
      sharing,
    };
    if (edit?.unit) setAsking(input);
    else void finish(input);
  };

  if (asking) return <SeriesChoice title="Čeho se změna týká?" busy={busy} onChoose={(scope) => void finish(asking, scope)} onClose={() => setAsking(null)} />;

  return (
    <FormModal title={edit ? 'Upravit událost' : 'Nová událost'} submit={edit ? 'Uložit změny' : 'Uložit událost'} error={error} busy={busy} onSubmit={submit} onClose={onClose}>
      <FormField label="Název" value={title} maxLength={120} autoComplete="off" placeholder="Třeba zubař nebo oslava" onChange={(e) => setTitle(e.target.value)} />
      <Switch label="Celý den" checked={allDay} onChange={setAllDay} />
      <div className="nd-form__pair">
        <FormField
          label={allDay ? 'Od' : 'Datum'}
          type="date"
          value={startsOn}
          onChange={(e) => {
            const next = e.target.value;
            // Délka události zůstává stejná.
            if (next && startsOn) setEndsOn(addDays(next, Math.max(0, diffDays(startsOn, endsOn))));
            setStartsOn(next);
          }}
        />
        {allDay ? (
          <FormField label="Do" type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} />
        ) : (
          <FormField
            label="Začátek"
            type="time"
            value={startTime}
            onChange={(e) => {
              setStartTime(e.target.value);
              if (e.target.value && endTime && endTime <= e.target.value && endsOn === startsOn) setEndTime(plusHour(e.target.value));
            }}
          />
        )}
      </div>
      {!allDay && (
        <div className="nd-form__pair">
          <FormField label="Konec (nepovinné)" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          <FormField label="Místo" value={place} maxLength={120} autoComplete="off" onChange={(e) => setPlace(e.target.value)} />
        </div>
      )}
      {allDay && <FormField label="Místo" value={place} maxLength={120} autoComplete="off" onChange={(e) => setPlace(e.target.value)} />}
      <SharingField value={sharing} onChange={setSharing} owner={edit?.owner_id} />
      {!isPrivate && members.length > 1 && (
        <fieldset className="nd-fieldset">
          <legend className="nd-field__label">Kdo se účastní</legend>
          <div className="nd-chips">
            {members.map((m) => (
              <button key={m.id} type="button" className="nd-chip" aria-pressed={people.includes(m.id)} onClick={() => setPeople(toggle(people, m.id))}>
                <ProfileAvatar person={m} size={22} />
                {displayName(m)}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="nd-fieldset">
        <legend className="nd-field__label">Připomenout</legend>
        <div className="nd-chips">
          {REMINDERS.map((r) => (
            <button key={r.value} type="button" className="nd-chip" aria-pressed={remind.includes(r.value)} onClick={() => setRemind(toggle(remind, r.value))}>
              {r.label}
            </button>
          ))}
        </div>
      </fieldset>
      <RepeatField
        optional
        unit={unit}
        every={every}
        onChange={(u, n) => {
          setUnit(u);
          setEvery(n);
        }}
      />
      {unit && <FormField label="Opakovat do (nepovinné)" type="date" value={until} min={startsOn} onChange={(e) => setUntil(e.target.value)} />}
      <details className="nd-more">
        <summary>Další údaje</summary>
        <div className="nd-form">
          <FormField as="select" label="Druh" value={kind} onChange={(e) => setKind(e.target.value as EventKind)}>
            {(Object.keys(KINDS) as EventKind[]).map((k) => (
              <option key={k} value={k}>
                {KINDS[k].label}
              </option>
            ))}
          </FormField>
          {!isPrivate && members.length > 1 && (
            <FormField as="select" label="Kdo to má na starosti" value={responsible} onChange={(e) => setResponsible(e.target.value)}>
              <option value="">Nikdo konkrétní</option>
              {(sharing.visibility === 'selected' ? visibleTo : members).map((m) => (
                <option key={m.id} value={m.id}>
                  {displayName(m)}
                </option>
              ))}
            </FormField>
          )}
          <FormField label="Částka v Kč" inputMode="decimal" value={amountText} hint="Jen pro přehled v kalendáři. Výdaj se tím nezapíše." onChange={(e) => setAmount(e.target.value)} />
          {!allDay && <FormField label="Končí dne" type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} />}
          <FormField as="textarea" label="Poznámka" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />
        </div>
      </details>
    </FormModal>
  );
}
