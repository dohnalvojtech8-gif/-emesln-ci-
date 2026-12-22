/** Tabulka pro všechny formáty. Částky jsou v haléřích, dny ve tvaru 2026-12-24. */
export interface ExportColumn {
  title: string;
  kind: 'text' | 'money' | 'day';
  /** Šířka ve znacích. */
  width: number;
}
export type ExportCell = string | number | null;
export interface ExportTable {
  name: string;
  columns: ExportColumn[];
  rows: ExportCell[][];
}
export interface ExportDocument {
  title: string;
  subtitle: string;
  summary: [string, number][];
  tables: ExportTable[];
}

/** Text začínající jako vzorec by tabulkový program spustil. Apostrof z něj udělá obyčejný text. */
export const safeText = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

const quote = (s: string) => (/[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);

/** CSV se středníkem a desetinnou čárkou, jak ho čeká český Excel. */
export function toCsv(table: ExportTable): string {
  const cell = (v: ExportCell, kind: ExportColumn['kind']) => {
    if (v === null || v === '') return '';
    if (kind === 'money') return (Number(v) / 100).toFixed(2).replace('.', ',');
    return quote(kind === 'text' ? safeText(String(v)) : String(v));
  };
  const lines = [table.columns.map((c) => quote(c.title)), ...table.rows.map((r) => r.map((v, i) => cell(v, table.columns[i]!.kind)))];
  return `\ufeff${lines.map((l) => l.join(';')).join('\r\n')}\r\n`;
}
