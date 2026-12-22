import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { signed, type Category, type Transaction } from '../api/finance';
import { categoryIcon } from '../lib/icons';
import { formatMoney } from '../lib/money';

export function MoneyText({ transaction }: { transaction: Transaction }) {
  const value = signed(transaction);
  const income = value > 0 && transaction.bucket !== 'none';
  return (
    <strong className={`nd-row__amount${income ? ' nd-success' : ''}`}>
      {value > 0 ? '+' : value < 0 ? '−' : ''}
      {formatMoney(transaction.amount)}
    </strong>
  );
}

export function CategoryIcon({ category, tone }: { category?: Category; tone?: string }) {
  const Icon = categoryIcon(category?.icon);
  return (
    <span className={`nd-row__icon${tone ? ` nd-row__icon--${tone}` : ''}`} aria-hidden>
      <Icon size={17} />
    </span>
  );
}

export function TransactionRow({ transaction: t, category, detail }: { transaction: Transaction; category?: Category; detail: ReactNode }) {
  // Příspěvek nemá vlastní stránku, patří k výdaji.
  const target = t.type === 'contribution' && t.parent_id ? t.parent_id : t.id;
  return (
    <li>
      <Link to={`/finance/zaznam/${target}`} className={`nd-row${t.status === 'cancelled' ? ' nd-row--cancelled' : ''}`}>
        <CategoryIcon category={category} tone={t.bucket === 'income' ? 'green' : t.status === 'planned' ? 'orange' : undefined} />
        <span className="nd-row__text">
          <strong>{t.type === 'contribution' ? `Můj podíl: ${t.title}` : t.type === 'refund' ? `Vratka: ${t.title}` : t.title}</strong>
          <span>{detail}</span>
        </span>
        <MoneyText transaction={t} />
      </Link>
    </li>
  );
}
