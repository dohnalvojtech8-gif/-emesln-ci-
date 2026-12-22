import { NavLink, Outlet } from 'react-router-dom';

const TABS = [
  { to: '/finance', label: 'Pohyby', end: true },
  { to: '/finance/spolecne', label: 'Společné' },
  { to: '/finance/pravidelne', label: 'Pravidelné' },
  { to: '/finance/ucty', label: 'Účty' },
];

export function FinanceLayout() {
  return (
    <div className="nd-page">
      <nav className="nd-segmented nd-tabs" aria-label="Části financí">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
