import { Check, CircleX, ListChecks, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { changeTask, type GuruTask } from '../api/guru';
import { Button, IconButton, Pill } from '../components';
import { Progress } from '../finance/ShareRows';
import { useAction } from '../hooks/useAction';
import { countLabel, diffDays, formatDate, todayISO } from '../lib/dates';
import { formatMoney, roundMoney } from '../lib/money';
import { TaskForm } from './TaskForm';

const LIMITED = ['limit', 'small'];

/** Slovní stav úkolu. U stropu záleží i na tom, jestli útrata neběží rychleji než čas. */
export function taskState(t: GuruTask, today = todayISO()): string {
  if (t.kind === 'check') return 'Čeká na potvrzení';
  const value = t.value ?? 0;
  const target = t.target!;
  if (!LIMITED.includes(t.kind)) return value >= target ? 'Splněno, jen tak dál' : `Zbývá ${formatMoney(target - value)}`;
  if (value > target) return `Strop překročený o ${formatMoney(value - target)}`;
  const passed = (diffDays(t.from_on, today) + 1) / (diffDays(t.from_on, t.to_on) + 1);
  return value > target * passed * 1.1 && passed < 1 ? `Jde to rychleji než čas, zbývá ${formatMoney(target - value)}` : `Zbývá ${formatMoney(target - value)}`;
}

export function TaskRow({ task: t }: { task: GuruTask }) {
  const [editing, setEditing] = useState(false);
  const { busy, run } = useAction();
  const days = diffDays(todayISO(), t.to_on);
  const over = LIMITED.includes(t.kind) && (t.value ?? 0) > t.target!;
  return (
    <li className="nd-task">
      <div className="nd-task__head">
        <span className="nd-row__icon nd-row__icon--violet" aria-hidden>
          <ListChecks size={17} />
        </span>
        <span className="nd-row__text nd-row__text--wrap">
          <strong>{t.title}</strong>
          <span>{days === 0 ? 'Vyhodnotí se zítra' : `Do ${formatDate(t.to_on)}, ${countLabel(days, 'den', 'dny', 'dní')}`}</span>
        </span>
        <IconButton variant="ghost" label={`Upravit: ${t.title}`} icon={<Pencil size={16} />} onClick={() => setEditing(true)} />
        <IconButton variant="ghost" label={`Zrušit: ${t.title}`} icon={<X size={16} />} disabled={busy} onClick={() => void run(() => changeTask(t.id, { status: 'cancelled' }), 'Úkol je zrušený.')} />
      </div>
      {t.kind === 'check' ? (
        <>
          <p className="nd-small nd-muted">{t.step}</p>
          <Button icon={<Check size={16} />} loading={busy} onClick={() => void run(() => changeTask(t.id, { status: 'done' }), 'Hotovo, dobrá práce.')}>
            Mám hotovo
          </Button>
        </>
      ) : (
        <>
          <Progress value={Math.max(0, t.value ?? 0)} max={t.target!} label={`${t.title}: ${formatMoney(t.value ?? 0)} z ${formatMoney(t.target!)}`} />
          <p className={`nd-small ${over ? 'nd-warning' : 'nd-muted'}`}>
            {formatMoney(t.value ?? 0)} z {formatMoney(t.target!)}. {taskState(t)}.
          </p>
        </>
      )}
      {editing && <TaskForm task={t} onClose={() => setEditing(false)} />}
    </li>
  );
}

/** Skončený úkol se skutečným výsledkem. */
export function FinishedTask({ task: t }: { task: GuruTask }) {
  const done = t.status === 'done';
  const result = t.kind === 'check' ? (done ? 'Potvrzeno' : 'Bez potvrzení') : `Výsledek ${formatMoney(t.result ?? 0)}, ${LIMITED.includes(t.kind) ? 'strop' : 'cíl'} ${formatMoney(t.target!)}`;
  // U stropu se výsledek srovná s tím, kolik to bývalo za stejně dlouhou dobu.
  const usual = t.baseline && t.result !== null ? roundMoney((t.baseline / 30.4) * (diffDays(t.from_on, t.to_on) + 1)) - t.result : 0;
  return (
    <li className="nd-row">
      <span className={`nd-row__icon nd-row__icon--${done ? 'green' : 'orange'}`} aria-hidden>
        {done ? <Check size={17} /> : <CircleX size={17} />}
      </span>
      <span className="nd-row__text nd-row__text--wrap">
        <strong>{t.title}</strong>
        <span>
          {formatDate(t.to_on)} · {result}
          {usual > 0 && ` · o ${formatMoney(usual)} méně než obvykle`}
        </span>
      </span>
      <Pill tone={done ? 'success' : 'orange'}>{done ? 'Splněno' : 'Nevyšlo'}</Pill>
    </li>
  );
}
