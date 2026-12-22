import { ChevronRight, Lightbulb } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addTask } from '../api/guru';
import { Button, Card, Pill } from '../components';
import { useAction } from '../hooks/useAction';
import { formatMoney } from '../lib/money';
import { TaskForm, taskFromTip } from './TaskForm';
import { CONFIDENCE, type Tip } from './tips';

const TONES = { high: 'success', medium: 'blue', low: 'orange' } as const;

/** Jedno doporučení se všemi pěti částmi. Odhad je vždy označený jako odhad. */
export function TipCard({ tip }: { tip: Tip }) {
  const [editing, setEditing] = useState(false);
  const { busy, run } = useAction();
  return (
    <Card title={tip.title} icon={<Lightbulb size={18} />}>
      <dl className="nd-tip">
        <div>
          <dt>Co guru zjistil</dt>
          <dd>
            {tip.found}
            {tip.to && (
              <>
                {' '}
                <Link className="nd-link" to={tip.to}>
                  Ukázat <ChevronRight size={14} aria-hidden />
                </Link>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Proč na tom záleží</dt>
          <dd>{tip.why}</dd>
        </div>
        <div>
          <dt>Orientační úspora</dt>
          <dd>{tip.saving ? <><strong>asi {formatMoney(Math.round(tip.saving / 1000) * 1000)} měsíčně</strong>, {tip.assumes}. Je to odhad, ne ušetřené peníze.</> : tip.assumes}</dd>
        </div>
        <div>
          <dt>Co udělat</dt>
          <dd>{tip.step}</dd>
        </div>
        <div>
          <dt>Jak jistý je odhad</dt>
          <dd>
            <Pill tone={TONES[tip.confidence]}>{CONFIDENCE[tip.confidence]}</Pill> {tip.confidenceWhy}
          </dd>
        </div>
      </dl>
      <div className="nd-tip__actions">
        <Button variant="primary" loading={busy} onClick={() => void run(() => addTask(taskFromTip(tip)), 'Úkol je v tvém plánu.')}>
          Přijmout do plánu
        </Button>
        <Button onClick={() => setEditing(true)}>Upravit</Button>
        <Button variant="ghost" disabled={busy} onClick={() => void run(() => addTask(taskFromTip(tip, 'rejected')), 'Dobře, tři měsíce to nebudu nabízet.')}>
          Nechci
        </Button>
      </div>
      {editing && <TaskForm tip={tip} onClose={() => setEditing(false)} />}
    </Card>
  );
}
