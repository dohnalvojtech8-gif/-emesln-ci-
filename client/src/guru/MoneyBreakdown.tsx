import type { GuruMoney } from '../api/guru';
import { formatMoney } from '../lib/money';

/** Cesta od zůstatku k bezpečně volné částce, řádek po řádku. */
export function MoneyBreakdown({ money: m }: { money: GuruMoney }) {
  const rows: [string, number][] = [
    ['Na účtech teď', m.balance],
    ['Blížící se platby', -m.upcoming],
    ['Očekávané běžné výdaje', -m.expected],
    [m.own_reserve ? 'Tvoje rezerva' : 'Doporučená rezerva', -m.reserve],
    ...(m.goals > 0 ? [['Odloženo na cíle', -m.goals] as [string, number]] : []),
    ...(m.covered > 0 ? [['Kryje spořicí účet', m.covered] as [string, number]] : []),
  ];
  return (
    <table className="nd-breakdown">
      <tbody>
        {rows.map(([label, value], i) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>
              {value < 0 ? '−' : i > 0 && value > 0 ? '+' : ''}
              {formatMoney(Math.abs(value))}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">{m.safe >= 0 ? 'Bezpečně volné' : 'Chybí do rezervy'}</th>
          <td className={m.safe >= 0 ? 'nd-success' : 'nd-warning'}>{formatMoney(Math.abs(m.safe))}</td>
        </tr>
      </tfoot>
    </table>
  );
}
