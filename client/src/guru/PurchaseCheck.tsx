import { CircleAlert, CircleCheck, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { GuruMoney } from '../api/guru';
import { MoneyField } from '../finance/fields';
import { countLabel, formatDay } from '../lib/dates';
import { formatMoney, parseMoney } from '../lib/money';
import { checkPurchase } from './purchase';

const LOOK = {
  ok: { icon: CircleCheck, tone: 'nd-success', title: 'Vejde se do volných peněz' },
  reserve: { icon: CircleAlert, tone: 'nd-warning', title: 'Sáhneš do rezervy' },
  risk: { icon: ShieldAlert, tone: 'nd-danger', title: 'Může ohrozit blížící se platby' },
} as const;

/** „Můžu si to koupit?“ Ukáže důsledky, rozhodnutí nechá na uživateli. */
export function PurchaseCheck({ money: m }: { money: GuruMoney }) {
  const [text, setText] = useState('');
  const amount = parseMoney(text);
  const result = amount ? checkPurchase(m, amount) : null;
  const look = result && LOOK[result.level];
  return (
    <div className="nd-form">
      <MoneyField label="Kolik to stojí" value={text} onChange={setText} error={text && amount === null ? 'Zadej částku číslem.' : undefined} />
      <div aria-live="polite">
        {result && look && (
          <div className="nd-verdict">
            <look.icon size={22} className={look.tone} aria-hidden />
            <div>
              <strong>{look.title}</strong>
              {result.level === 'ok' && <p>Po nákupu ti zůstane bezpečně volných {formatMoney(result.safeAfter)}.</p>}
              {result.level === 'reserve' && <p>Platby do {formatDay(m.until)} zůstanou kryté, rezerva ale klesne o {formatMoney(result.fromReserve)}.</p>}
              {result.level === 'risk' && (
                <p>
                  Na platby a běžné výdaje do {formatDay(m.until)} by odhadem chybělo {formatMoney(result.short)}.
                  {result.uncovered.length > 0 && ` Nemuselo by zbýt na: ${result.uncovered.map((i) => `${i.title} (${formatMoney(i.amount)})`).join(', ')}.`}
                </p>
              )}
              {result.monthsToRecover !== null && <p className="nd-muted nd-small">Z toho, co ti měsíčně zbývá, to doženeš asi za {countLabel(result.monthsToRecover, 'měsíc', 'měsíce', 'měsíců')}.</p>}
              {result.level !== 'ok' && <p className="nd-muted nd-small">Rozhodnutí je na tobě. Guru jen ukazuje, co se stane s ostatními platbami.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
