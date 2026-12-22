import { Banknote, CalendarPlus, HandCoins, Receipt, Repeat, type LucideIcon } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { CalendarEvent } from '../api/calendar';
import type { Account, Recurring, ShareStatus, Transaction } from '../api/finance';
import type { Goal } from '../api/goals';
import type { Member } from '../api/types';
import { EventForm } from '../calendar/EventForm';
import { GoalEntryForm, GoalForm } from '../goals/GoalForms';
import { AccountForm, DebtForm, TransferForm } from './AccountForms';
import { MoneyForm, type MoneyFormProps } from './MoneyForm';
import { CancelForm, ChildForm, ContributeForm, PayBillForm, PayShareForm } from './PayForms';
import { RecurringForm } from './RecurringForm';

export type Action =
  | { kind: 'expense' | 'income'; edit?: MoneyFormProps['edit'] }
  | { kind: 'share' }
  | { kind: 'contribute'; share: ShareStatus; member?: Member }
  | { kind: 'pay'; transaction: Transaction; ownShareLeft?: number }
  | { kind: 'cancel'; transaction: Transaction }
  | { kind: 'child'; parent: Transaction; left: number }
  | { kind: 'recurring'; edit?: Recurring }
  | { kind: 'account'; edit?: Account }
  | { kind: 'transfer' }
  | { kind: 'debt' }
  | { kind: 'event'; edit?: CalendarEvent; day?: string }
  | { kind: 'goal'; edit?: Goal }
  | { kind: 'goalEntry'; goal: Goal };

export interface QuickAction {
  label: string;
  icon: LucideIcon;
  group: 'Peníze' | 'Domácnost';
  action: Action;
}

/** Rychlé akce pro tlačítko + na telefonu a dlaždice na počítači. Jen to, co už opravdu funguje. */
export const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Nový výdaj', icon: Receipt, group: 'Peníze', action: { kind: 'expense' } },
  { label: 'Nový příjem', icon: Banknote, group: 'Peníze', action: { kind: 'income' } },
  { label: 'Pravidelná platba', icon: Repeat, group: 'Peníze', action: { kind: 'recurring' } },
  { label: 'Zaplatit podíl', icon: HandCoins, group: 'Peníze', action: { kind: 'share' } },
  { label: 'Událost', icon: CalendarPlus, group: 'Domácnost', action: { kind: 'event' } },
];

const ActionsContext = createContext<(action: Action) => void>(() => {});
/** Otevře formulář odkudkoli z aplikace. */
export const useOpenAction = () => useContext(ActionsContext);

function ActionForm({ action, onClose }: { action: Action; onClose: () => void }) {
  switch (action.kind) {
    case 'expense':
    case 'income':
      return <MoneyForm kind={action.kind} edit={action.edit} onClose={onClose} />;
    case 'share':
      return <PayShareForm onClose={onClose} />;
    case 'contribute':
      return <ContributeForm share={action.share} member={action.member} onClose={onClose} />;
    case 'pay':
      return <PayBillForm transaction={action.transaction} ownShareLeft={action.ownShareLeft} onClose={onClose} />;
    case 'cancel':
      return <CancelForm transaction={action.transaction} onClose={onClose} />;
    case 'child':
      return <ChildForm parent={action.parent} left={action.left} onClose={onClose} />;
    case 'recurring':
      return <RecurringForm edit={action.edit} onClose={onClose} />;
    case 'account':
      return <AccountForm edit={action.edit} onClose={onClose} />;
    case 'transfer':
      return <TransferForm onClose={onClose} />;
    case 'debt':
      return <DebtForm onClose={onClose} />;
    case 'event':
      return <EventForm edit={action.edit} day={action.day} onClose={onClose} />;
    case 'goal':
      return <GoalForm edit={action.edit} onClose={onClose} />;
    case 'goalEntry':
      return <GoalEntryForm goal={action.goal} onClose={onClose} />;
  }
}

export function ActionsProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ action: Action; id: number } | null>(null);
  const open = useCallback((action: Action) => setCurrent({ action, id: Date.now() }), []);
  const close = useCallback(() => setCurrent(null), []);
  const form = useMemo(() => current && <ActionForm key={current.id} action={current.action} onClose={close} />, [current, close]);
  return (
    <ActionsContext.Provider value={open}>
      {children}
      {form}
    </ActionsContext.Provider>
  );
}
