import { ChevronLeft } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { TYPE_LABELS, useCategories } from '../../api/finance';
import { useMemberName } from '../../api/hooks';
import { useRecords } from '../../api/reports';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { TransactionRow } from '../../finance/TransactionRow';
import { countLabel, dueLabel, formatDate, formatDay } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { rangeLabel } from '../../lib/period';
import { readFilter } from '../../lib/recordsLink';

/** Záznamy, ze kterých vzniklo číslo nebo sloupec v přehledu. */
export function RecordsPage() {
  const [params] = useSearchParams();
  const filter = readFilter(params);
  return filter ? <Records filter={filter} title={params.get('nazev')?.slice(0, 80) || 'Pohyby'} /> : <Navigate to="/prehledy" replace />;
}

function Records({ filter, title }: { filter: NonNullable<ReturnType<typeof readFilter>>; title: string }) {
  const navigate = useNavigate();
  const nameOf = useMemberName();
  const categories = new Map((useCategories().data ?? []).map((c) => [c.id, c]));
  const query = useRecords(filter);
  const first = query.data?.pages[0];
  const rows = query.data?.pages.flatMap((p) => p.rows) ?? [];
  const { from, to } = filter.range;
  return (
    <div className="nd-page">
      <Link
        to="/prehledy"
        className="nd-link"
        onClick={(e) => {
          // Zpět do stejného období, ze kterého uživatel přišel.
          if (window.history.state?.idx > 0) {
            e.preventDefault();
            void navigate(-1);
          }
        }}
      >
        <ChevronLeft size={16} /> Zpět na přehled
      </Link>
      <Card title={title}>
        <p className="nd-muted nd-small">
          {from === to ? formatDate(from) : rangeLabel('vlastni', filter.range)}, {filter.scope === 'mine' ? 'moje záznamy' : 'společné výdaje domácnosti'}
          {first && `, ${countLabel(first.count, 'záznam', 'záznamy', 'záznamů')}`}
          {!!first?.income && `, příjmy ${formatMoney(first.income)}`}
          {!!first?.expense && `, výdaje ${formatMoney(first.expense)}`}
        </p>
        {query.isPending && <LoadingState rows={6} />}
        {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
        {first?.count === 0 && <EmptyState title="Žádné záznamy" text="V tomhle období tu nic není." />}
        <ul className="nd-rows">
          {rows.map((t) => (
            <TransactionRow
              key={t.id}
              transaction={t}
              category={categories.get(t.category_id ?? '')}
              detail={[
                formatDay(t.day!),
                categories.get(t.category_id ?? '')?.name ?? TYPE_LABELS[t.type],
                t.status === 'planned' && (t.bucket === 'income' ? 'Teprve přijde' : dueLabel(t.due_on!)),
                filter.scope === 'household' && t.paid_by && `Úhrada: ${nameOf(t.paid_by)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
        </ul>
        {query.hasNextPage && (
          <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            Další záznamy
          </Button>
        )}
      </Card>
    </div>
  );
}
