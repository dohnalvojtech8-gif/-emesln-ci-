import { NavLink, Outlet } from 'react-router-dom';

const TABS = [
  { to: '/evidence', label: 'Nákupy', end: true },
  { to: '/evidence/majetek', label: 'Majetek' },
  { to: '/evidence/opravy', label: 'Opravy' },
  { to: '/evidence/dokumenty', label: 'Dokumenty' },
];

export function EvidenceLayout() {
  return (
    <div className="nd-page">
      <nav className="nd-segmented nd-tabs" aria-label="Části evidence">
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
