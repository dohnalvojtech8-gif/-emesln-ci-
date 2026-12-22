import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { ErrorState, LoadingState } from './components';
import { RealtimeProvider } from './hooks/useRealtime';
import { AppShell } from './layout/AppShell';
import { InvitePage } from './pages/auth/InvitePage';
import { LoginPage } from './pages/auth/LoginPage';
import { OnboardingPage } from './pages/auth/OnboardingPage';
import { ForgotPasswordPage, NewPasswordPage } from './pages/auth/PasswordPages';
import { RegisterPage } from './pages/auth/RegisterPage';
import { AccountsPage } from './pages/finance/AccountsPage';
import { FinanceLayout } from './pages/finance/FinanceLayout';
import { CalendarPage } from './pages/calendar/CalendarPage';
import { EventPage } from './pages/calendar/EventPage';
import { MovementsPage } from './pages/finance/MovementsPage';
import { RecurringDetailPage } from './pages/finance/RecurringDetailPage';
import { RecurringPage } from './pages/finance/RecurringPage';
import { SharedPage } from './pages/finance/SharedPage';
import { TransactionPage } from './pages/finance/TransactionPage';
import { GoalPage } from './pages/goals/GoalPage';
import { GoalsPage } from './pages/goals/GoalsPage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { MemberProfilePage, MyProfilePage } from './pages/MemberProfilePage';
import { MembersPage } from './pages/MembersPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const { user, loading, error, recovering, refresh } = useAuth();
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
        <ErrorState error={error} title="Nepodařilo se načíst tvůj účet" onRetry={() => void refresh()} />
      </div>
    );
  }
  if (recovering) return <NewPasswordPage />;
  if (!user) {
    return (
      <Routes>
        <Route path="registrace" element={<RegisterPage />} />
        <Route path="zapomenute-heslo" element={<ForgotPasswordPage />} />
        <Route path="pozvanka/:token" element={<InvitePage />} />
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }
  if (!user.household) {
    return (
      <Routes>
        <Route path="pozvanka/:token" element={<InvitePage />} />
        <Route path="*" element={<OnboardingPage />} />
      </Routes>
    );
  }
  return (
    <RealtimeProvider userId={user.id} householdId={user.household.id}>
      <Routes>
        <Route path="pozvanka/:token" element={<InvitePage />} />
        <Route path="registrace" element={<Navigate to="/" replace />} />
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="finance" element={<FinanceLayout />}>
            <Route index element={<MovementsPage />} />
            <Route path="spolecne" element={<SharedPage />} />
            <Route path="pravidelne" element={<RecurringPage />} />
            <Route path="pravidelne/:id" element={<RecurringDetailPage />} />
            <Route path="ucty" element={<AccountsPage />} />
            <Route path="zaznam/:id" element={<TransactionPage />} />
          </Route>
          <Route path="kalendar" element={<CalendarPage />} />
          <Route path="kalendar/:id" element={<EventPage />} />
          <Route path="cile" element={<GoalsPage />} />
          <Route path="cile/:id" element={<GoalPage />} />
          <Route path="upozorneni" element={<NotificationsPage />} />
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
