import { Search } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useRecords, type RecordLink } from '../api/chat';
import { ErrorState, LoadingState, Modal } from '../components';
import { formatDate } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { recordKind } from './messages';

/** Výběr záznamu, na který má zpráva odkázat. Nabízí jen to, co uživatel sám vidí. */
export function RecordPicker({ onPick, onClose }: { onPick: (record: RecordLink) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const records = useRecords(useDeferredValue(text));
  return (
    <Modal open title="Záznam z aplikace" onClose={onClose}>
      <label className="nd-search">
        <Search size={16} aria-hidden />
        <input type="search" aria-label="Hledat záznam" placeholder="Hledat podle názvu" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {records.isPending && <LoadingState rows={5} />}
      {records.isError && <ErrorState error={records.error} onRetry={() => void records.refetch()} />}
      {records.data && !records.data.length && <p className="nd-muted nd-small">Nic takového tu není.</p>}
      <ul className="nd-rows">
        {records.data?.map((r) => {
          const kind = recordKind(r.link);
          return (
            <li key={r.id}>
              <button type="button" className="nd-row nd-row--button" onClick={() => onPick({ link: r.link, title: r.title })}>
                <span className="nd-row__icon nd-row__icon--violet" aria-hidden>
                  <kind.icon size={17} />
                </span>
                <span className="nd-row__text">
                  <strong>{r.title}</strong>
                  <span>{[kind.label, r.day && formatDate(r.day)].filter(Boolean).join(' · ')}</span>
                </span>
                {r.amount !== null && <strong className="nd-row__amount">{formatMoney(r.amount)}</strong>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="nd-muted nd-small">Do zprávy se vloží název a odkaz. Podrobnosti uvidí jen ten, kdo má k záznamu přístup.</p>
    </Modal>
  );
}
