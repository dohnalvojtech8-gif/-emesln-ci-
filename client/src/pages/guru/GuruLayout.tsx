import { Settings, Sparkles } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { guruOn, saveGuruSettings, useGuruSettings } from '../../api/guru';
import { useCurrentUser } from '../../auth/AuthContext';
import { Button, Card, EmptyState, ErrorState, LoadingState } from '../../components';
import { useAction } from '../../hooks/useAction';

export function GuruLayout() {
  const user = useCurrentUser();
  const settings = useGuruSettings();
  const { busy, run } = useAction();
  if (settings.isPending) return <LoadingState rows={6} />;
  if (settings.isError) return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
  const s = settings.data;
  if (!s.enabled) {
    return (
      <Card>
        <EmptyState
          icon={<Sparkles size={20} />}
          title="Finanční guru je vypnutý"
          text="Nic nepočítá a neposílá upozornění. Zapnutím se podívá na tvoje záznamy a spočítá, kolik peněz máš opravdu volných."
          action={
            <Button variant="primary" loading={busy} onClick={() => void run(() => saveGuruSettings(user.id, { enabled: true }), 'Guru je zapnutý.')}>
              Zapnout
            </Button>
          }
        />
      </Card>
    );
  }
  const tabs = [
    { to: '/guru', label: 'Přehled', end: true, show: true },
    { to: '/guru/rozbor', label: 'Rozbor', show: guruOn(s, 'income') || guruOn(s, 'spending') || guruOn(s, 'unusual') },
    { to: '/guru/plan', label: 'Plán', show: guruOn(s, 'goals') || guruOn(s, 'savings') },
    { to: '/guru/mesic', label: 'Měsíc', show: guruOn(s, 'monthly') || guruOn(s, 'compare') },
    { to: '/guru/lekce', label: 'Lekce', show: guruOn(s, 'lessons') },
  ];
  return (
    <div className="nd-page">
        <nav className="nd-segmented nd-tabs" aria-label="Části Finančního guru">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <NavLink key={t.to} to={t.to} end={t.end}>
                {t.label}
              </NavLink>
            ))}
        </nav>
      <Outlet />
      <Link className="nd-link" to="/nastaveni?tab=guru">
        <Settings size={16} aria-hidden /> Nastavení guru
      </Link>
    </div>
  );
}
