import { WifiOff } from 'lucide-react';
import { type ComponentType, lazy } from 'react';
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
import { DashboardPage } from './pages/DashboardPage';

/** Stránka se stáhne, až když ji uživatel otevře, aby aplikace rychle naběhla i na pomalém připojení. */
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) => lazy(async () => ({ default: (await load())[name] }));
const AccountsPage = page(() => import('./pages/finance/AccountsPage'), 'AccountsPage');
const FinanceLayout = page(() => import('./pages/finance/FinanceLayout'), 'FinanceLayout');
const CalendarPage = page(() => import('./pages/calendar/CalendarPage'), 'CalendarPage');
const EventPage = page(() => import('./pages/calendar/EventPage'), 'EventPage');
const MovementsPage = page(() => import('./pages/finance/MovementsPage'), 'MovementsPage');
const RecurringDetailPage = page(() => import('./pages/finance/RecurringDetailPage'), 'RecurringDetailPage');
const RecurringPage = page(() => import('./pages/finance/RecurringPage'), 'RecurringPage');
const SharedPage = page(() => import('./pages/finance/SharedPage'), 'SharedPage');
const TransactionPage = page(() => import('./pages/finance/TransactionPage'), 'TransactionPage');
const ChatPage = page(() => import('./pages/chat/ChatPage'), 'ChatPage');
const DocumentPage = page(() => import('./pages/evidence/DocumentPage'), 'DocumentPage');
const DocumentsPage = page(() => import('./pages/evidence/DocumentsPage'), 'DocumentsPage');
const EvidenceLayout = page(() => import('./pages/evidence/EvidenceLayout'), 'EvidenceLayout');
const ItemPage = page(() => import('./pages/evidence/ItemPage'), 'ItemPage');
const ItemsPage = page(() => import('./pages/evidence/ItemsPage'), 'ItemsPage');
const PurchasePage = page(() => import('./pages/evidence/PurchasePage'), 'PurchasePage');
const PurchasesPage = page(() => import('./pages/evidence/PurchasesPage'), 'PurchasesPage');
const RepairPage = page(() => import('./pages/evidence/RepairPage'), 'RepairPage');
const RepairsPage = page(() => import('./pages/evidence/RepairsPage'), 'RepairsPage');
const AnalysisPage = page(() => import('./pages/guru/AnalysisPage'), 'AnalysisPage');
const GuruLayout = page(() => import('./pages/guru/GuruLayout'), 'GuruLayout');
const GuruPage = page(() => import('./pages/guru/GuruPage'), 'GuruPage');
const LessonsPage = page(() => import('./pages/guru/LessonsPage'), 'LessonsPage');
const MonthPage = page(() => import('./pages/guru/MonthPage'), 'MonthPage');
const PlanPage = page(() => import('./pages/guru/PlanPage'), 'PlanPage');
const RecordsPage = page(() => import('./pages/reports/RecordsPage'), 'RecordsPage');
const ReportsPage = page(() => import('./pages/reports/ReportsPage'), 'ReportsPage');
const ShoppingPage = page(() => import('./pages/shopping/ShoppingPage'), 'ShoppingPage');
const GoalPage = page(() => import('./pages/goals/GoalPage'), 'GoalPage');
const GoalsPage = page(() => import('./pages/goals/GoalsPage'), 'GoalsPage');
const HistoryPage = page(() => import('./pages/HistoryPage'), 'HistoryPage');
const MemberProfilePage = page(() => import('./pages/MemberProfilePage'), 'MemberProfilePage');
const MyProfilePage = page(() => import('./pages/MemberProfilePage'), 'MyProfilePage');
const MembersPage = page(() => import('./pages/MembersPage'), 'MembersPage');
const NotificationsPage = page(() => import('./pages/NotificationsPage'), 'NotificationsPage');
const NotFoundPage = page(() => import('./pages/NotFoundPage'), 'NotFoundPage');
const SettingsPage = page(() => import('./pages/SettingsPage'), 'SettingsPage');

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
