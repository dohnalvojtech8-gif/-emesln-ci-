import { Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { ErrorState, LoadingState } from './components';
import { RealtimeProvider } from './hooks/useRealtime';
import { AppShell } from './layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { LoginPage } from './pages/LoginPage';
import { MemberProfilePage, MyProfilePage } from './pages/MemberProfilePage';
import { MembersPage } from './pages/MembersPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const { user, loading, error } = useAuth();
  if (loading) {
    return (
      <div className="nd-auth">
        <LoadingState label="Načítám Náš domov…" />
      </div>
    );
  }
  if (error && !user) {
    return (
      <div className="nd-auth">
        <ErrorState error={error} title="Server je nedostupný" onRetry={() => window.location.reload()} />
      </div>
    );
  }
  if (!user) return <LoginPage />;
  return (
    <RealtimeProvider userId={user.id}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="historie" element={<HistoryPage />} />
          <Route path="nastaveni" element={<SettingsPage />} />
          <Route path="clenove" element={<MembersPage />} />
          <Route path="clenove/:id" element={<MemberProfilePage />} />
          <Route path="profil" element={<MyProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </RealtimeProvider>
  );
}
