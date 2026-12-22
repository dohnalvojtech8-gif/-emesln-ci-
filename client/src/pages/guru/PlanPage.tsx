import { CheckCircle2, ListChecks } from 'lucide-react';
import { useCategories } from '../../api/finance';
import { guruOn, useGuru, useGuruPlan, useGuruSettings } from '../../api/guru';
import { Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { FinishedTask, TaskRow } from '../../guru/TaskRow';
import { TipCard } from '../../guru/TipCard';
import { tipsOf } from '../../guru/tips';
import { formatMoney } from '../../lib/money';

/** Doporučení, ze kterých si uživatel skládá plán, a výsledky dokončených úkolů. */
export function PlanPage() {
  const settings = useGuruSettings().data;
  const guru = useGuru();
  const plan = useGuruPlan();
  const categories = useCategories();
  const failed = [guru, plan, categories].find((q) => q.isError);
  if (failed) return <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!guru.data || !plan.data || !categories.data) return <LoadingState rows={8} />;
  const active = plan.data.filter((t) => t.status === 'active');
  const finished = plan.data.filter((t) => t.status === 'done' || t.status === 'missed');
  const tips = guruOn(settings, 'savings') ? tipsOf(guru.data, categories.data, plan.data) : [];
  const possible = tips.reduce((a, t) => a + (t.saving ?? 0), 0);

  return (
    <>
      {guruOn(settings, 'goals') && (
        <Card title="Můj plán" icon={<ListChecks size={18} />}>
          {active.length ? (
            <ul className="nd-tasks">
              {active.map((t) => (
                <TaskRow key={t.id} task={t} />
              ))}
            </ul>
          ) : (
            <EmptyState icon={<ListChecks size={20} />} title="Plán je prázdný" text={tips.length ? 'Vyber si níže jedno doporučení. Jeden úkol na měsíc stačí.' : 'Až guru najde něco, co se dá zlepšit, nabídne ti to tady.'} />
          )}
        </Card>
      )}

      {guruOn(settings, 'savings') && (
        <section className="nd-section" aria-labelledby="doporuceni">
          <h2 id="doporuceni" className="nd-section__title">
            Doporučení
          </h2>
          {tips.length ? (
            <>
              {possible > 0 && <p className="nd-muted">Kdyby vyšlo všechno, odhad je asi {formatMoney(Math.round(possible / 1000) * 1000)} měsíčně. Skutečný výsledek uvidíš až v hodnocení měsíce.</p>}
              <div className="nd-reports">
                {tips.map((t) => (
                  <TipCard key={t.id} tip={t} />
                ))}
              </div>
            </>
          ) : (
            <Card>
              <EmptyState
                icon={<CheckCircle2 size={20} />}
                title="Teď nemám žádné doporučení"
                text={guru.data.months.some((m) => m.whole) ? 'Nic z tvých záznamů si teď neříká o změnu.' : 'Doporučení stavím na celých měsících. První přijdou, až nějaký uplyne.'}
              />
            </Card>
          )}
        </section>
      )}

      {finished.length > 0 && (
        <Card title="Jak to dopadlo">
          <ul className="nd-rows">
            {finished.map((t) => (
              <FinishedTask key={t.id} task={t} />
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
