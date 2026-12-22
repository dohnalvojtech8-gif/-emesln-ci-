import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { Score } from './score';
import { scoreLabel } from './score';

/** Skóre s rozpisem: co ho zvyšuje a co snižuje. Bez dostatku dat číslo neukáže. */
export function ScoreView({ score }: { score: Score }) {
  return (
    <div className="nd-score">
      {score.total === null ? (
        <div className="nd-score__head">
          <strong className="nd-score__none">Zatím málo dat</strong>
          <p className="nd-muted">Situaci ještě nedokážu spolehlivě vyhodnotit. Chybí {score.missing.join(', ')}.</p>
        </div>
      ) : (
        <div className="nd-score__head">
          <span className="nd-score__number" aria-label={`Skóre ${score.total} ze 100`}>
            <strong>{score.total}</strong> / 100
          </span>
          <span>
            <strong>{scoreLabel(score.total)}</strong>
            <span className="nd-muted nd-small">Orientační číslo o stavu peněz, ne o tobě.</span>
          </span>
        </div>
      )}
      {score.parts.length > 0 && (
        <ul className="nd-score__parts">
          {[...score.parts]
            .sort((a, b) => b.points / b.max - a.points / a.max)
            .map((p) => {
              const rate = p.points / p.max;
              const [Icon, tone, word] = rate >= 0.67 ? ([ArrowUpRight, 'nd-success', 'zvyšuje'] as const) : rate >= 0.34 ? ([Minus, 'nd-muted', 'drží uprostřed'] as const) : ([ArrowDownRight, 'nd-warning', 'snižuje'] as const);
              return (
                <li key={p.id}>
                  <span className="nd-score__part">
                    <Icon size={16} className={tone} aria-hidden />
                    <strong>{p.label}</strong>
                    <span className="nd-small nd-muted">
                      {word}, {p.points} z {p.max}
                    </span>
                  </span>
                  <span className="nd-bars__track" data-of aria-hidden>
                    <span className="nd-key--main" style={{ width: `${rate * 100}%` }} />
                  </span>
                  <span className="nd-small nd-muted">{p.text}</span>
                </li>
              );
            })}
        </ul>
      )}
      {score.total !== null && score.missing.length > 0 && <p className="nd-small nd-muted">Přesnější by bylo, kdyby nechybělo: {score.missing.join(', ')}.</p>}
    </div>
  );
}
