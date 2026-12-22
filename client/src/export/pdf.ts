import type { Content, TableCell } from 'pdfmake/interfaces';
import { formatDate, todayISO } from '../lib/dates';
import { formatMoney } from '../lib/money';
import type { ExportCell, ExportColumn, ExportDocument, ExportTable } from './table';

const GREY = '#5b6070';

const cell = (v: ExportCell, kind: ExportColumn['kind']): TableCell => {
  if (v === null || v === '') return '';
  if (kind === 'money') return { text: formatMoney(Number(v)), alignment: 'right', noWrap: true };
  return kind === 'day' ? { text: formatDate(String(v)), noWrap: true } : String(v);
};
const table = (t: ExportTable): Content[] => [
  { text: t.name, style: 'section' },
  {
    layout: 'lightHorizontalLines',
    fontSize: 8.5,
    table: {
      headerRows: 1,
      // Nejdelší text dostane zbytek stránky, ostatní sloupce jen kolik potřebují.
      widths: t.columns.map((c) => (c.width >= 30 ? '*' : 'auto')),
      body: [t.columns.map((c) => ({ text: c.title, bold: true, alignment: c.kind === 'money' ? ('right' as const) : ('left' as const) })), ...t.rows.map((r) => r.map((v, i) => cell(v, t.columns[i]!.kind)))],
    },
  },
];

/** PDF vzniká celé v zařízení, data se nikam neposílají. */
export async function toPdf(doc: ExportDocument): Promise<Blob> {
  const [{ default: pdfMake }, { default: font }] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/fonts/Roboto')]);
  pdfMake.addFontContainer(font);
  return pdfMake
    .createPdf({
      info: { title: doc.title },
      pageSize: 'A4',
      pageMargins: [36, 40, 36, 44],
      defaultStyle: { font: 'Roboto', fontSize: 10 },
      styles: { title: { fontSize: 18, bold: true }, section: { fontSize: 12, bold: true, margin: [0, 18, 0, 6] } },
      footer: (page, pages) => ({ margin: [36, 12, 36, 0], fontSize: 8, color: GREY, columns: [`Náš domov, vytvořeno ${formatDate(todayISO())}`, { text: `${page} / ${pages}`, alignment: 'right' }] }),
      content: [
        { text: doc.title, style: 'title' },
        { text: doc.subtitle, color: GREY, margin: [0, 2, 0, 12] },
        { layout: 'noBorders', table: { widths: ['auto', 'auto'], body: doc.summary.map(([label, amount]) => [label, { text: formatMoney(amount), bold: true, alignment: 'right' }]) } },
        ...doc.tables.filter((t) => t.rows.length).flatMap(table),
      ],
    })
    .getBlob();
}
