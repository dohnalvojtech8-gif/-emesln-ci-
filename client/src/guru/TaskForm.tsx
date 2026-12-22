import { useState } from 'react';
import { addTask, changeTask, type GuruTask, type TaskKind } from '../api/guru';
import { FormField } from '../components';
import { FormModal } from '../finance/FormModal';
import { MoneyField } from '../finance/fields';
import { useAction } from '../hooks/useAction';
import { addDays, todayISO } from '../lib/dates';
import { formatMoney, parseMoney, toInput } from '../lib/money';
import type { Tip } from './tips';

export const TASK_DAYS = 30;
const TARGET: Record<Exclude<TaskKind, 'check'>, string> = { limit: 'Utratit nejvýš', small: 'Utratit nejvýš', save: 'Odložit aspoň', repay: 'Splatit aspoň' };

export const taskFromTip = (tip: Tip, status: 'active' | 'rejected' = 'active') => ({
  tip: tip.id,
  kind: tip.task.kind,
  title: tip.task.title,
  step: tip.step,
  category_id: tip.task.category_id,
  target: tip.task.target,
  baseline: tip.task.baseline,
  from_on: todayISO(),
  to_on: addDays(todayISO(), TASK_DAYS - 1),
  status,
});

/** Úprava návrhu před přijetím, nebo už běžícího úkolu. */
export function TaskForm({ tip, task, onClose }: { tip?: Tip; task?: GuruTask; onClose: () => void }) {
  const start = task ?? taskFromTip(tip!);
  const [title, setTitle] = useState(start.title);
  const [target, setTarget] = useState(toInput(start.target));
  const [until, setUntil] = useState(start.to_on);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const check = start.kind === 'check';

  // Částka v názvu úkolu se mění spolu s políčkem.
  const changeTarget = (text: string) => {
    const [from, to] = [parseMoney(target), parseMoney(text)];
    if (from && to) setTitle(title.replace(formatMoney(from), formatMoney(to)));
    setTarget(text);
  };

  const submit = async () => {
    const amount = check ? null : parseMoney(target);
    if (!title.trim()) return setError('Napiš, co chceš zvládnout.');
    if (!check && !amount) return setError('Zadej částku.');
    if (until < todayISO()) return setError('Konec musí být dnes nebo později.');
    const values = { title: title.trim(), target: amount, to_on: until };
    const ok = task ? await run(() => changeTask(task.id, values), 'Úkol je upravený.') : await run(() => addTask({ ...taskFromTip(tip!), ...values }), 'Úkol je v tvém plánu.');
    if (ok) onClose();
  };

  return (
    <FormModal title={task ? 'Upravit úkol' : 'Upravit návrh'} submit={task ? 'Uložit' : 'Přijmout do plánu'} error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <FormField label="Úkol" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      {!check && <MoneyField label={TARGET[start.kind as Exclude<TaskKind, 'check'>]} value={target} onChange={changeTarget} />}
      <FormField label="Vyhodnotit" type="date" value={until} min={todayISO()} max={addDays(start.from_on, 400)} onChange={(e) => e.target.value && setUntil(e.target.value)} hint="V tenhle den guru porovná výsledek s plánem." />
    </FormModal>
  );
}
