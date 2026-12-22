import { FileText, Image, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DOCUMENT_KINDS, isImage, useDocuments } from '../../api/files';
import { useMemberName } from '../../api/hooks';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { useOpenAction } from '../../finance/actions';
import { useMore } from '../../hooks/useMore';
import { diffDays, formatDate, todayISO } from '../../lib/dates';

type Kind = keyof typeof DOCUMENT_KINDS;
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function DocumentsPage() {
  const open = useOpenAction();
  const nameOf = useMemberName();
  const docs = useDocuments();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind | null>(null);
  const today = todayISO();
  const all = docs.data ?? [];
  const used = (Object.keys(DOCUMENT_KINDS) as Kind[]).filter((k) => all.some((d) => d.kind === k));
  const shown = all.filter((d) => (!kind || d.kind === kind) && plain(`${d.title} ${d.note}`).includes(plain(text.trim())));
  const [visible, more] = useMore(shown);
  const add = (
    <Button variant="primary" icon={<Plus size={16} />} onClick={() => open({ kind: 'document' })}>
      Přidat dokument
    </Button>
  );
  return (
    <>
      {all.length > 0 && (
        <>
          <div className="nd-toolbar">
            <label className="nd-search">
              <Search size={16} aria-hidden />
              <input type="search" aria-label="Hledat v dokumentech" placeholder="Hledat" value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            {add}
          </div>
          {used.length > 1 && (
            <div className="nd-chips">
              {used.map((k) => (
                <button key={k} type="button" className="nd-chip" aria-pressed={k === kind} onClick={() => setKind(k === kind ? null : k)}>
                  {DOCUMENT_KINDS[k]}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <Card>
        {docs.isPending && <LoadingState rows={5} />}
        {docs.isError && <ErrorState error={docs.error} onRetry={() => void docs.refetch()} />}
        {docs.data && !all.length && <EmptyState icon={<FileText size={20} />} title="Zatím žádné dokumenty" text="Smlouvy, záruky, pojištění i účtenky na jednom místě. U každého určíš, kdo ho uvidí." action={add} />}
        {all.length > 0 && !shown.length && <p className="nd-muted nd-small">Nic takového tu není.</p>}
        <ul className="nd-rows">
          {visible.map((d) => {
            const left = d.valid_until ? diffDays(today, d.valid_until) : null;
            return (
              <li key={d.id}>
                <Link to={`/evidence/dokumenty/${d.id}`} className="nd-row">
                  <span className="nd-row__icon" aria-hidden>
                    {isImage(d) ? <Image size={17} /> : <FileText size={17} />}
                  </span>
                  <span className="nd-row__text">
                    <strong>{d.title}</strong>
                    <span className={left !== null && left <= 30 ? 'nd-warning' : undefined}>
                      {[DOCUMENT_KINDS[d.kind as Kind], nameOf(d.owner_id), d.valid_until && (left! < 0 ? `platnost skončila ${formatDate(d.valid_until)}` : `platí do ${formatDate(d.valid_until)}`)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        {more}
      </Card>
    </>
  );
}
