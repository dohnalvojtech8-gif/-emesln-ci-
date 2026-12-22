import { PanelRight } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from './navigation';

export function BottomNav({ panelOpen, onOpenPanel }: { panelOpen: boolean; onOpenPanel: () => void }) {
  return (
    <nav className="nd-bottomnav" aria-label="Hlavní navigace">
      {NAV_ITEMS.filter((item) => item.bottom).map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className="nd-bottomnav__link">
          <item.icon size={22} />
          {item.label}
        </NavLink>
      ))}
      <button type="button" className="nd-bottomnav__link" aria-expanded={panelOpen} aria-controls="bocni-panel" onClick={onOpenPanel}>
        <PanelRight size={22} />
        Panel
      </button>
    </nav>
  );
}
