import { Sparkles } from 'lucide-react';
import { guruOn, useGuru, useGuruSettings } from '../../api/guru';
import { Card } from '../../components';
import { formatDate } from '../../lib/dates';
import { formatMoney } from '../../lib/money';

/** Kolik peněz je opravdu volných. Bez účtu nebo s vypnutým guru se karta neukazuje. */
export function SafeCard() {
  const on = guruOn(useGuruSettings().data);
  const m = useGuru(on).data?.money;
  if (!on || !m?.accounts) return null;
  return (
    <Card title="Bezpečně volné peníze" icon={<Sparkles size={18} />} detailTo="/guru" detailLabel="Finanční guru">
      <div className="nd-safehome">
        <p className="nd-safe__number">
          <strong className={m.safe > 0 ? 'nd-success' : 'nd-warning'}>{formatMoney(Math.max(0, m.safe))}</strong>
          <span className="nd-muted">odhad do {formatDate(m.until)}</span>
        </p>
        <dl className="nd-facts">
          <div>
            <dt>Na účtech teď</dt>
            <dd>{formatMoney(m.balance)}</dd>
          </div>
          <div>
            <dt>Čeká zaplatit</dt>
            <dd>{formatMoney(m.upcoming)}</dd>
          </div>
          <div>
            <dt>Běžné výdaje a rezerva</dt>
            <dd>{formatMoney(m.expected + m.reserve + m.goals - m.covered)}</dd>
          </div>
        </dl>
      </div>
      {m.ready < 0 && <p className="nd-warning nd-small">Na platby a běžné výdaje odhadem chybí {formatMoney(-m.ready)}.</p>}
    </Card>
  );
}
