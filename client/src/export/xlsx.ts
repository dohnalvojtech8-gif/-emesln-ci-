import type { CellObject, Row } from 'write-excel-file/universal-single-thread';
import type { ExportCell, ExportColumn, ExportDocument } from './table';

const head = (value: string): CellObject => ({ value, type: String, fontWeight: 'bold' });

function cell(v: ExportCell, kind: ExportColumn['kind']): CellObject | null {
  if (v === null || v === '') return null;
  if (kind === 'money') return { value: Number(v) / 100, type: Number, format: '#,##0.00 "Kč"' };
  if (kind === 'day') return { value: new Date(`${v}T00:00:00Z`), type: Date, format: 'd.m.yyyy' };
  return { value: String(v), type: String };
}

/** Sešit pro Excel: souhrn a pro každou tabulku vlastní list. */
export async function toXlsx(doc: ExportDocument): Promise<Blob> {
  const { default: write } = await import('write-excel-file/universal-single-thread');
  const summary: Row[] = [[head(doc.title)], [{ value: doc.subtitle, type: String }], [], ...doc.summary.map(([label, amount]): Row => [{ value: label, type: String }, cell(amount, 'money')])];
  return write([
    { sheet: 'Souhrn', data: summary, columns: [{ width: 34 }, { width: 18 }] },
    ...doc.tables.map((t) => ({
      sheet: t.name,
      stickyRowsCount: 1,
      columns: t.columns.map((c) => ({ width: c.width })),
      data: [t.columns.map((c) => head(c.title)), ...t.rows.map((r) => r.map((v, i) => cell(v, t.columns[i]!.kind)))],
    })),
  ]).toBlob();
}
