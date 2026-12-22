import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { QUICK_ACTIONS, useOpenAction, type QuickAction } from '../finance/actions';

const GROUPS = ['Peníze', 'Domácnost'] as const;

/** Kulaté + uprostřed spodní lišty (jen mobil): rozbalí nabídku, klepnutím jinam se zase složí. */
export function PlusMenu() {
  const [open, setOpen] = useState(false);
  const launch = useOpenAction();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector('button')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const choose = (item: QuickAction) => {
    setOpen(false);
    launch(item.action);
  };

  return (
    <>
      <div className={`nd-plus__scrim${open ? ' nd-plus__scrim--open' : ''}`} onClick={() => setOpen(false)} aria-hidden />
      <div ref={menu} id="nabidka-plus" className={`nd-plus__menu${open ? ' nd-plus__menu--open' : ''}`} role="group" aria-label="Rychlé akce" inert={!open}>
        {GROUPS.map((group) => {
          const items = QUICK_ACTIONS.filter((a) => a.group === group);
          if (!items.length) return null;
          return (
            <div key={group}>
              <h2 className="nd-plus__group">{group}</h2>
              <div className="nd-plus__grid">
                {items.map((item) => (
                  <button key={item.label} type="button" className="nd-plus__item" onClick={() => choose(item)}>
                    <span className="nd-plus__icon">
                      <item.icon size={20} aria-hidden />
                    </span>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <button ref={button} type="button" className={`nd-plus${open ? ' nd-plus--open' : ''}`} aria-label={open ? 'Zavřít nabídku' : 'Přidat'} aria-expanded={open} aria-controls="nabidka-plus" onClick={() => setOpen((o) => !o)}>
        <Plus size={28} aria-hidden />
      </button>
    </>
  );
}
