import { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Drawer } from '../components';
import { BottomNav } from './BottomNav';
import { Header } from './Header';
import { HouseholdPanel } from './HouseholdPanel';
import { Sidebar } from './Sidebar';
import { SidePanel } from './SidePanel';
import { StatusBar } from './StatusBar';

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Domů'],
  [/^\/profil/, 'Můj profil'],
  [/^\/historie/, 'Historie změn'],
  [/^\/nastaveni/, 'Nastavení'],
  [/^\/clenove\/.+/, 'Profil člena'],
  [/^\/clenove/, 'Členové'],
];

export function AppShell() {
  const { pathname } = useLocation();
  const [sideOpen, setSideOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const closePanel = useCallback(() => setPanelOpen(false), []);
  const closeSide = useCallback(() => setSideOpen(false), []);
  const title = TITLES.find(([re]) => re.test(pathname))?.[1] ?? 'Náš domov';
  return (
    <div className="nd-shell">
      <Sidebar />
      <div className="nd-shell__main">
        <Header title={title} onToggleSide={() => setSideOpen(true)} />
        <main className="nd-shell__content" id="obsah">
          <Outlet />
        </main>
      </div>
      <aside className="nd-shell__side" aria-label="Panel domácnosti">
        <HouseholdPanel />
      </aside>
      <StatusBar />
      <BottomNav panelOpen={panelOpen} onOpenPanel={() => setPanelOpen(true)} />
      <SidePanel open={panelOpen} onClose={closePanel} />
      <Drawer open={sideOpen} title="Domácnost" onClose={closeSide}>
        <HouseholdPanel onNavigate={closeSide} />
      </Drawer>
    </div>
  );
}
