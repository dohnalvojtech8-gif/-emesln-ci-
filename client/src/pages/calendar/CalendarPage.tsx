import { CalendarPlus, ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useMemo, useRef, useState, type TouchEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCalendar, type CalendarItem } from '../../api/calendar';
import { saveCalendarHidden } from '../../api/profile';
import { useAuth, useCurrentUser } from '../../auth/AuthContext';
import { ItemRow } from '../../calendar/ItemRow';
import { MonthView, YearView } from '../../calendar/views';
import { Button, Card, EmptyState, ErrorState, IconButton, LoadingState, Modal, Segmented, Switch } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { useAction } from '../../hooks/useAction';
import { byDay, LAYERS, rangeOf, shift, type CalendarView } from '../../lib/calendar';
import { formatDate, formatDay, formatMonthOf, formatWeekday, todayISO, weekDays } from '../../lib/dates';

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: 'den', label: 'Den' },
  { value: 'tyden', label: 'Týden' },
  { value: 'mesic', label: 'Měsíc' },
  { value: 'rok', label: 'Rok' },
];
type Whose = 'vse' | 'moje' | 'domacnost';

function titleOf(view: CalendarView, day: string): string {
  if (view === 'den') return `${formatWeekday(day)} ${formatDate(day)}`;
  if (view === 'rok') return day.slice(0, 4);
  if (view === 'mesic') return formatMonthOf(day);
  const week = weekDays(day);
  return `${formatDate(week[0]!).replace(/\s?\d{4}$/, '')} – ${formatDate(week[6]!)}`;
}

function DayList({ items, day }: { items: CalendarItem[]; day: string }) {
  return (
    <ul className="nd-rows">
      {items.map((i) => (
        <li key={`${i.source}${i.id}${i.day}`}>
          <ItemRow item={i} day={day} />
        </li>
      ))}
    </ul>
  );
}

/** Co se do kalendáře promítá samo. Volba platí jen pro toho, kdo ji nastavil. */
function LayersModal({ onClose }: { onClose: () => void }) {
  const user = useCurrentUser();
  const { refresh } = useAuth();
  const { busy, run } = useAction();
  const hidden = user.settings.calendarHidden;
  return (
    <Modal open title="Co se má v kalendáři ukazovat" onClose={onClose}>
      <p className="nd-muted nd-small">Události ukazuje kalendář vždy. Tohle do něj přidává aplikace sama a nastavuje si to každý sám za sebe.</p>
      <div>
        {LAYERS.map((l) => (
          <Switch
            key={l.id}
            label={l.label}
            checked={!hidden.includes(l.id)}
            disabled={busy}
            onChange={(on) =>
              void run(async () => {
                await saveCalendarHidden(user.id, on ? hidden.filter((h) => h !== l.id) : [...hidden, l.id]);
                await refresh();
              })
            }
          />
        ))}
      </div>
    </Modal>
  );
}

export function CalendarPage() {
  const user = useCurrentUser();
  const open = useOpenAction();
  const [params, setParams] = useSearchParams();
  const [layers, setLayers] = useState(false);
  const [whose, setWhose] = useState<Whose>('vse');
  const touch = useRef<{ x: number; y: number } | null>(null);

  const today = todayISO();
  const view = VIEWS.find((v) => v.value === params.get('pohled'))?.value ?? 'mesic';
  const asked = params.get('den') ?? '';
  const day = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : today;
  const [from, to] = rangeOf(view, day);
  const query = useCalendar(from, to);

  const go = (next: { view?: CalendarView; day?: string }) => {
    const v = next.view ?? view;
    const d = next.day ?? day;
    setParams({ ...(v !== 'mesic' && { pohled: v }), ...(d !== today && { den: d }) }, { replace: true });
  };
  const days = useMemo(() => {
    const items = (query.data ?? []).filter((i) => whose === 'vse' || (whose === 'moje' ? i.owner_id === user.id : i.visibility === 'shared'));
    return byDay(items, from, to);
  }, [query.data, whose, user.id, from, to]);

  // Tažení prstem do strany přepne období.
  const onTouchStart = (e: TouchEvent) => (touch.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY });
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0]!.clientX - start.x;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2.5 * Math.abs(e.changedTouches[0]!.clientY - start.y)) go({ day: shift(view, day, dx < 0 ? 1 : -1) });
  };

  const add = (d: string) => (
    <Button icon={<CalendarPlus size={16} />} onClick={() => open({ kind: 'event', day: d })}>
      Přidat událost
    </Button>
  );
  const dayCard = (d: string, title = formatDay(d)) => {
    const items = days.get(d) ?? [];
    return (
      <Card title={title} actions={add(d)}>
        {query.isPending ? <LoadingState rows={2} /> : items.length ? <DayList items={items} day={d} /> : <p className="nd-muted nd-small">Na tenhle den nic není.</p>}
      </Card>
    );
  };

  return (
    <div className="nd-page">
      <div className="nd-toolbar">
        <div className="nd-month nd-month--wide">
          <IconButton variant="ghost" label="Předchozí" icon={<ChevronLeft size={20} />} onClick={() => go({ day: shift(view, day, -1) })} />
          <strong aria-live="polite">{titleOf(view, day)}</strong>
          <IconButton variant="ghost" label="Další" icon={<ChevronRight size={20} />} onClick={() => go({ day: shift(view, day, 1) })} />
          {(today < from || today > to || (view !== 'rok' && day !== today)) && <Button onClick={() => go({ day: today })}>Dnes</Button>}
        </div>
        <div className="nd-cal__tools">
          <Segmented<CalendarView> label="Zobrazení" value={view} options={VIEWS} onChange={(v) => go({ view: v })} />
          <IconButton label="Co ukazovat" icon={<SlidersHorizontal size={18} />} onClick={() => setLayers(true)} />
        </div>
      </div>
      <Segmented<Whose>
        label="Čí záznamy"
        value={whose}
        onChange={setWhose}
        options={[
          { value: 'vse', label: 'Vše' },
          { value: 'moje', label: 'Moje' },
          { value: 'domacnost', label: 'Domácnost' },
        ]}
      />
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}

      <div className={`nd-cal__body${query.isPlaceholderData ? ' nd-cal__body--loading' : ''}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {view === 'mesic' && (
          <>
            <MonthView day={day} today={today} days={days} onPick={(d) => go({ day: d })} />
            {dayCard(day)}
          </>
        )}
        {view === 'den' && dayCard(day, formatDay(day))}
        {view === 'tyden' && (
          <div className="nd-weeklist">
            {weekDays(day).map((d) => {
              const items = days.get(d) ?? [];
              return (
                <section key={d} className={`nd-weeklist__day${d === today ? ' nd-weeklist__day--today' : ''}`} aria-label={formatDay(d)}>
                  <button type="button" className="nd-weeklist__head" aria-label={`Otevřít den ${formatDay(d)}`} onClick={() => go({ view: 'den', day: d })}>
                    <span>{formatWeekday(d)}</span>
                    <strong>{Number(d.slice(8))}</strong>
                  </button>
                  {items.length ? <DayList items={items} day={d} /> : <p className="nd-muted nd-small">Volno</p>}
                </section>
              );
            })}
          </div>
        )}
        {view === 'rok' && <YearView day={day} today={today} days={days} onPick={(d) => go({ view: 'mesic', day: d })} />}
      </div>
      {view === 'tyden' && !query.isPending && days.size === 0 && <EmptyState title="Tento týden je volný" action={add(day)} />}
      {layers && <LayersModal onClose={() => setLayers(false)} />}
    </div>
  );
}
