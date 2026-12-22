import { Download, FileSpreadsheet, FileText, Sheet } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { TYPE_LABELS, useCategories, type Category, type Transaction } from '../../api/finance';
import { useMembers } from '../../api/hooks';
import { loadRecords, type RecordFilter, type Report, type Scope } from '../../api/reports';
import type { Member } from '../../api/types';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Modal } from '../../components';
import { fileName, saveFile } from '../../export/save';
import { toCsv, type ExportDocument } from '../../export/table';
import { useToast } from '../../hooks/useToast';
import { displayName, fullName } from '../../lib/format';
import { rangeLabel, type Range } from '../../lib/period';

type Format = 'pdf' | 'xlsx' | 'csv';
const FORMATS = [
  { id: 'pdf', icon: FileText, label: 'PDF', text: 'K vytištění nebo poslání' },
  { id: 'xlsx', icon: FileSpreadsheet, label: 'Excel (XLSX)', text: 'Sešit se souhrnem a všemi záznamy' },
  { id: 'csv', icon: Sheet, label: 'CSV', text: 'Záznamy pro jiný program' },
] as const;
const STATES = { done: 'Zaplaceno', planned: 'Naplánováno', cancelled: 'Stornováno' };

async function allRecords(filter: RecordFilter): Promise<Transaction[]> {
  const rows: Transaction[] = [];
  for (;;) {
    const page = await loadRecords(filter, rows.length, 500);
    rows.push(...page.rows);
    if (rows.length >= page.count || !page.rows.length) return rows;
  }
}

export function buildDocument(title: string, subtitle: string, scope: Scope, report: Report, rows: Transaction[], categories: Category[], members: Member[]): ExportDocument {
  const category = new Map(categories.map((c) => [c.id, c.name]));
  const member = new Map(members.map((m) => [m.id, displayName(m)]));
  const t = report.totals;
  const mine = scope === 'mine';
  return {
    title,
    subtitle,
    summary: [
      ...(mine ? ([['Příjmy', t.income]] as [string, number][]) : []),
      ['Výdaje', t.expense],
      ...(mine ? ([['Rozdíl', t.income - t.expense]] as [string, number][]) : []),
      ['Z toho pravidelné výdaje', t.regular],
      ['Vratky (už odečtené)', t.refunds],
      ['Naplánované výdaje', t.planned_expense],
    ],
    tables: [
      {
        name: 'Kategorie',
        columns: [
          { title: 'Kategorie', kind: 'text', width: 30 },
          { title: 'Výdaje', kind: 'money', width: 16 },
        ],
        rows: report.categories.map((c) => [category.get(c.id ?? '') ?? 'Bez kategorie', c.amount]),
      },
      ...(report.members?.length
        ? [
            {
              name: 'Podíly členů',
              columns: [
                { title: 'Člen', kind: 'text' as const, width: 30 },
                { title: 'Podíl', kind: 'money' as const, width: 16 },
                { title: 'Zaplaceno', kind: 'money' as const, width: 16 },
              ],
              rows: report.members.map((m) => [member.get(m.user_id) ?? 'Bývalý člen', m.share, m.paid]),
            },
          ]
        : []),
      {
        name: 'Záznamy',
        columns: [
          { title: 'Datum', kind: 'day', width: 12 },
          { title: 'Název', kind: 'text', width: 34 },
          { title: 'Druh', kind: 'text', width: 14 },
          { title: 'Kategorie', kind: 'text', width: 20 },
          { title: 'Stav', kind: 'text', width: 14 },
          ...(mine ? [] : [{ title: 'Uhradil', kind: 'text' as const, width: 14 }]),
          { title: 'Částka', kind: 'money', width: 16 },
        ],
        rows: rows.map((r) => [
          r.period,
          r.title,
          TYPE_LABELS[r.type],
          category.get(r.category_id ?? '') ?? '',
          STATES[r.status],
          ...(mine ? [] : [member.get(r.paid_by ?? '') ?? '']),
          r.bucket === 'income' || r.bucket === 'refund' ? r.amount : -r.amount,
        ]),
      },
    ],
  };
}

/** Export přehledu. Data jdou přes stejná oprávnění jako obrazovka a soubor vzniká v zařízení. */
export function ExportMenu({ scope, range, label, report }: { scope: Scope; range: Range; label: string; report: Report }) {
  const user = useCurrentUser();
  const categories = useCategories().data ?? [];
  const members = useMembers().data ?? [];
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Format | null>(null);
  const toast = useToast();
  const title = scope === 'mine' ? `Můj přehled: ${label}` : `Přehled domácnosti: ${label}`;

  const save = async (format: Format) => {
    setBusy(format);
    try {
      const rows = await allRecords({ scope, range });
      const who = scope === 'mine' ? fullName(user) : (user.household?.name ?? 'Domácnost');
      const doc = buildDocument(title, `${who}, ${rangeLabel('vlastni', range)}`, scope, report, rows, categories, members);
      const blob =
        format === 'csv'
          ? new Blob([toCsv(doc.tables.at(-1)!)], { type: 'text/csv;charset=utf-8' })
          : format === 'xlsx'
            ? await (await import('../../export/xlsx')).toXlsx(doc)
            : await (await import('../../export/pdf')).toPdf(doc);
      await saveFile(blob, fileName(title, format));
      setOpen(false);
    } catch (err) {
      toast(errorMessage(err, 'Soubor se nepodařilo vytvořit.'), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Button icon={<Download size={16} />} onClick={() => setOpen(true)}>
        Export
      </Button>
      <Modal open={open} title={title} onClose={() => setOpen(false)}>
        <ul className="nd-rows">
          {FORMATS.map((f) => (
            <li key={f.id}>
              <button type="button" className="nd-row nd-row--button" disabled={busy !== null} onClick={() => void save(f.id)}>
                <span className="nd-row__icon" aria-hidden>
                  {busy === f.id ? <span className="nd-spinner" /> : <f.icon size={18} />}
                </span>
                <span className="nd-row__text">
                  <strong>{f.label}</strong>
                  <span>{busy === f.id ? 'Připravuji soubor' : f.text}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
