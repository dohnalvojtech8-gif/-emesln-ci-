import { BookOpen, Bookmark, BookmarkCheck, Check, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { saveGuruSettings, useGuru, useGuruSettings, type LessonState } from '../../api/guru';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Card, Pill } from '../../components';
import { LESSONS } from '../../guru/lessons';
import { useAction } from '../../hooks/useAction';
import { countLabel } from '../../lib/dates';

export function LessonsPage() {
  const user = useCurrentUser();
  const states = useGuruSettings().data?.lessons ?? {};
  const facts = useGuru().data;
  const [params, setParams] = useSearchParams();
  const open = params.get('lekce');
  const [showHidden, setShowHidden] = useState(false);
  const { busy, run } = useAction();

  const set = (id: string, state: LessonState | null, done: string) => {
    const next = { ...states };
    if (state) next[id] = state;
    else delete next[id];
    return run(() => saveGuruSettings(user.id, { lessons: next }), done);
  };
  const reason = (l: (typeof LESSONS)[number]) => (facts ? l.reason(facts) : null);
  // Nejdřív co se hodí právě teď, přečtené nakonec.
  const order = (l: (typeof LESSONS)[number]) => (states[l.id] === 'read' ? 2 : 0) + (reason(l) ? 0 : 1);
  const visible = LESSONS.filter((l) => states[l.id] !== 'hidden' || showHidden).sort((a, b) => order(a) - order(b));
  const hidden = LESSONS.filter((l) => states[l.id] === 'hidden').length;

  return (
    <>
      <div className="nd-reports">
        {visible.map((l) => {
          const state = states[l.id];
          const why = reason(l);
          const isOpen = open === l.id;
          return (
            <Card key={l.id} title={l.title} icon={<BookOpen size={18} />}>
              <p className="nd-lessonmeta">
                {why && state !== 'read' && <Pill tone="violet">Pro tebe</Pill>}
                {state === 'read' && <Pill tone="success">Přečteno</Pill>}
                {state === 'saved' && <Pill tone="gold">Uloženo</Pill>}
                {state === 'hidden' && <Pill>Skrytá</Pill>}
                <span className="nd-small nd-muted">
                  {why ?? 'Obecná lekce.'} {countLabel(l.minutes, 'minuta', 'minuty', 'minut')} čtení.
                </span>
              </p>
              {isOpen && (
                <div className="nd-lesson">
                  {l.text.map((t) => (
                    <p key={t}>{t}</p>
                  ))}
                  <p className="nd-lesson__step">
                    <strong>Zkus to:</strong> {l.step}
                  </p>
                </div>
              )}
              <div className="nd-tip__actions">
                <Button variant={isOpen ? 'default' : 'primary'} aria-expanded={isOpen} onClick={() => setParams(isOpen ? {} : { lekce: l.id }, { replace: true })}>
                  {isOpen ? 'Zavřít' : 'Přečíst'}
                </Button>
                {state === 'hidden' ? (
                  <Button disabled={busy} onClick={() => void set(l.id, null, 'Lekce je zpátky.')}>
                    Vrátit
                  </Button>
                ) : (
                  <>
                    {isOpen && state !== 'read' && (
                      <Button variant="primary" icon={<Check size={16} />} disabled={busy} onClick={() => void set(l.id, 'read', 'Označeno jako přečtené.')}>
                        Mám přečteno
                      </Button>
                    )}
                    <Button icon={state === 'saved' ? <BookmarkCheck size={16} /> : <Bookmark size={16} />} aria-pressed={state === 'saved'} disabled={busy} onClick={() => void set(l.id, state === 'saved' ? null : 'saved', state === 'saved' ? 'Odebráno z uložených.' : 'Lekce je uložená.')}>
                      {state === 'saved' ? 'Uloženo' : 'Uložit'}
                    </Button>
                    <Button variant="ghost" icon={<EyeOff size={16} />} disabled={busy} onClick={() => void set(l.id, 'hidden', 'Lekce je skrytá.')}>
                      Skrýt
                    </Button>
                  </>
                )}
              </div>
            </Card>
          );
        })}
      </div>
      {hidden > 0 && (
        <Button variant="ghost" onClick={() => setShowHidden(!showHidden)}>
          {showHidden ? 'Skryté neukazovat' : `Ukázat skryté (${hidden})`}
        </Button>
      )}
    </>
  );
}
