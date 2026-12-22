import { WifiOff } from 'lucide-react';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ensurePlanned } from '../api/finance';
import { Drawer, ErrorBoundary, LoadingState } from '../components';
import { ActionsProvider } from '../finance/actions';
import { useNotifier } from '../hooks/useNotifier';
import { useOnline } from '../hooks/useOnline';
import { todayISO } from '../lib/dates';
import { BottomNav } from './BottomNav';
import { Header } from './Header';
import { HouseholdPanel } from './HouseholdPanel';
import { Sidebar } from './Sidebar';
import { SidePanel } from './SidePanel';
import { StatusBar } from './StatusBar';

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Domů'],
  [/^\/finance/, 'Finance'],
  [/^\/kalendar/, 'Kalendář'],
  [/^\/cile/, 'Cíle'],
  [/^\/prehledy/, 'Přehledy'],
  [/^\/guru/, 'Finanční guru'],
  [/^\/nakup/, 'Nákup'],
  [/^\/evidence/, 'Evidence'],
  [/^\/chat/, 'Chat'],
  [/^\/upozorneni/, 'Upozornění'],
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
  useNotifier();
  const online = useOnline();
  const today = todayISO();
  // Jednou denně připraví plánované platby; o nových řádcích dá vědět živé spojení.
  useEffect(() => {
    ensurePlanned().catch(() => {});
  }, [today]);
  const title = TITLES.find(([re]) => re.test(pathname))?.[1] ?? 'Náš domov';
  return (
    <ActionsProvider>
    <div className="nd-shell">
      <Sidebar />
      <div className="nd-shell__main">
        <Header title={title} onToggleSide={() => setSideOpen(true)} />
        {!online && (
          <p className="nd-offline" role="status">
            <WifiOff size={15} aria-hidden /> Bez připojení, vidíš naposledy načtená data
          </p>
        )}
        <main className="nd-shell__content" id="obsah">
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<LoadingState rows={6} />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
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
    </ActionsProvider>
  );
}
