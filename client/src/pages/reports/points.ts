import type { RecordFilter, SeriesPoint } from '../../api/reports';
import type { ColumnPoint } from '../../charts/Columns';
import { shortMonth } from '../../lib/dates';
import { stepLabel, stepRange, type Range, type Step } from '../../lib/period';
import { recordsLink } from '../../lib/recordsLink';

/** Krátký popisek pod sloupcem nebo bodem. */
export const shortLabel = (day: string, step: Step) => (step === 'month' ? shortMonth(day) : `${Number(day.slice(8))}.${step === 'week' ? `${Number(day.slice(5, 7))}.` : ''}`);

/** Sloupce grafu; každý vede na záznamy svého úseku. */
export function points(series: SeriesPoint[], step: Step, range: Range, filter: Pick<RecordFilter, 'scope' | 'side'>, pick: (p: SeriesPoint) => number[]): ColumnPoint[] {
  return series.map((p) => ({
    key: p.day,
    short: shortLabel(p.day, step),
    title: stepLabel(p.day, step, range),
    values: pick(p),
    to: recordsLink({ ...filter, range: stepRange(p.day, step, range) }),
  }));
}
