import { Banknote, CalendarPlus, HandCoins, Receipt, Repeat, ScanLine, ShoppingCart, Wrench, type LucideIcon } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CalendarEvent } from '../api/calendar';
import type { Account, Recurring, ShareStatus, Transaction } from '../api/finance';
import type { Item, Repair } from '../api/evidence';
import type { FileRow } from '../api/files';
import type { Goal } from '../api/goals';
import type { Member } from '../api/types';
import { EventForm } from '../calendar/EventForm';
import { DocumentForm } from '../evidence/DocumentForm';
import { ItemForm, RetireForm } from '../evidence/ItemForms';
import { RepairForm } from '../evidence/RepairForm';
import { GoalEntryForm, GoalForm } from '../goals/GoalForms';
import { AccountForm, DebtForm, TransferForm } from './AccountForms';
import { MoneyForm, type MoneyFormProps } from './MoneyForm';
import { CancelForm, ChildForm, ContributeForm, PayBillForm, PayShareForm } from './PayForms';
import { RecurringForm } from './RecurringForm';

export type Action =
  | ({ kind: 'expense' | 'income' } & Omit<MoneyFormProps, 'kind' | 'onClose'>)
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
  | { kind: 'goalEntry'; goal: Goal }
  | { kind: 'item'; edit?: Item }
  | { kind: 'retire'; item: Item }
  | { kind: 'repair'; edit?: Repair; itemId?: string }
  | { kind: 'document'; edit?: FileRow };

export interface QuickAction {
  label: string;
  icon: LucideIcon;
  group: 'Peníze' | 'Domácnost';
  /** Otevře formulář, nebo stránku. */
  target: { action: Action } | { to: string };
  /** Na počítači se ukazuje šest nejčastějších. */
  desktop?: boolean;
}

/** Rychlé akce pro tlačítko + na telefonu a dlaždice na počítači. Jen to, co už opravdu funguje. */
export const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Nový výdaj', icon: Receipt, group: 'Peníze', target: { action: { kind: 'expense' } }, desktop: true },
  { label: 'Nový příjem', icon: Banknote, group: 'Peníze', target: { action: { kind: 'income' } }, desktop: true },
  { label: 'Pravidelná platba', icon: Repeat, group: 'Peníze', target: { action: { kind: 'recurring' } }, desktop: true },
  { label: 'Zaplatit podíl', icon: HandCoins, group: 'Peníze', target: { action: { kind: 'share' } }, desktop: true },
  { label: 'Nákup', icon: ShoppingCart, group: 'Domácnost', target: { to: '/nakup' }, desktop: true },
  { label: 'Událost', icon: CalendarPlus, group: 'Domácnost', target: { action: { kind: 'event' } }, desktop: true },
  { label: 'Vyfotit účtenku', icon: ScanLine, group: 'Domácnost', target: { action: { kind: 'expense', receipt: true } } },
  { label: 'Oprava', icon: Wrench, group: 'Domácnost', target: { action: { kind: 'repair' } } },
];

const ActionsContext = createContext<(action: Action) => void>(() => {});
/** Otevře formulář odkudkoli z aplikace. */
export const useOpenAction = () => useContext(ActionsContext);

/** Spustí rychlou akci z nabídky + nebo z dlaždice. */
export function useQuickAction() {
  const open = useOpenAction();
  const navigate = useNavigate();
  return ({ target }: QuickAction) => ('to' in target ? void navigate(target.to) : open(target.action));
}

function ActionForm({ action, onClose }: { action: Action; onClose: () => void }) {
  switch (action.kind) {
    case 'expense':
    case 'income':
      return <MoneyForm {...action} onClose={onClose} />;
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
    case 'item':
      return <ItemForm edit={action.edit} onClose={onClose} />;
    case 'retire':
      return <RetireForm item={action.item} onClose={onClose} />;
    case 'repair':
      return <RepairForm edit={action.edit} itemId={action.itemId} onClose={onClose} />;
    case 'document':
      return <DocumentForm edit={action.edit} onClose={onClose} />;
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
