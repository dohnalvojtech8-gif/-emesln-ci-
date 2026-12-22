import { ChevronRight } from 'lucide-react';
import type { SeriesScope } from '../api/calendar';
import { Modal } from '../components';

const CHOICES: { scope: SeriesScope; label: string; text: string }[] = [
  { scope: 'one', label: 'Jen tento termín', text: 'Ostatní zůstanou, jak jsou.' },
  { scope: 'following', label: 'Tento a všechny další', text: 'Dřívější termíny zůstanou, jak jsou.' },
  { scope: 'future', label: 'Celá budoucí série', text: 'Všechny termíny ode dneška. Minulé se nezmění.' },
];

export function SeriesChoice({ title, busy, onChoose, onClose }: { title: string; busy: boolean; onChoose: (scope: SeriesScope) => void; onClose: () => void }) {
  return (
    <Modal open title={title} onClose={onClose}>
      <ul className="nd-rows">
        {CHOICES.map((c) => (
          <li key={c.scope}>
            <button type="button" className="nd-row nd-row--button" disabled={busy} onClick={() => onChoose(c.scope)}>
              <span className="nd-row__text">
                <strong>{c.label}</strong>
                <span>{c.text}</span>
              </span>
              <ChevronRight size={18} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
