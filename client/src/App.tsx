import { WifiOff } from 'lucide-react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { EmptyState, ErrorState, LoadingState } from './components';
import { useOnline } from './hooks/useOnline';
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
import { ChatPage } from './pages/chat/ChatPage';
import { DocumentPage } from './pages/evidence/DocumentPage';
import { DocumentsPage } from './pages/evidence/DocumentsPage';
import { EvidenceLayout } from './pages/evidence/EvidenceLayout';
import { ItemPage } from './pages/evidence/ItemPage';
import { ItemsPage } from './pages/evidence/ItemsPage';
import { PurchasePage } from './pages/evidence/PurchasePage';
import { PurchasesPage } from './pages/evidence/PurchasesPage';
import { RepairPage } from './pages/evidence/RepairPage';
import { RepairsPage } from './pages/evidence/RepairsPage';
import { AnalysisPage } from './pages/guru/AnalysisPage';
import { GuruLayout } from './pages/guru/GuruLayout';
import { GuruPage } from './pages/guru/GuruPage';
import { LessonsPage } from './pages/guru/LessonsPage';
import { MonthPage } from './pages/guru/MonthPage';
import { PlanPage } from './pages/guru/PlanPage';
import { RecordsPage } from './pages/reports/RecordsPage';
import { ReportsPage } from './pages/reports/ReportsPage';
import { ShoppingPage } from './pages/shopping/ShoppingPage';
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
  const online = useOnline();
  if (loading) {
    return (
      <div className="nd-auth">
        {online ? (
          <LoadingState label="Načítám Náš domov…" />
        ) : (
          <EmptyState icon={<WifiOff size={20} />} title="Jsi bez připojení k internetu" text="Data domácnosti se do telefonu neukládají. Jakmile se připojíš, aplikace se sama načte." />
        )}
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
          <Route path="prehledy" element={<ReportsPage />} />
          <Route path="prehledy/zaznamy" element={<RecordsPage />} />
          <Route path="guru" element={<GuruLayout />}>
            <Route index element={<GuruPage />} />
            <Route path="rozbor" element={<AnalysisPage />} />
            <Route path="plan" element={<PlanPage />} />
            <Route path="mesic" element={<MonthPage />} />
            <Route path="lekce" element={<LessonsPage />} />
          </Route>
          <Route path="chat" element={<ChatPage />} />
          <Route path="chat/:id" element={<ChatPage />} />
          <Route path="nakup" element={<ShoppingPage />} />
          <Route path="evidence" element={<EvidenceLayout />}>
            <Route index element={<PurchasesPage />} />
            <Route path="nakup/:id" element={<PurchasePage />} />
            <Route path="majetek" element={<ItemsPage />} />
            <Route path="majetek/:id" element={<ItemPage />} />
            <Route path="opravy" element={<RepairsPage />} />
            <Route path="opravy/:id" element={<RepairPage />} />
            <Route path="dokumenty" element={<DocumentsPage />} />
            <Route path="dokumenty/:id" element={<DocumentPage />} />
          </Route>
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
