import { Bell, Download, House, ShoppingCart, Smartphone, KeyRound, Palette, ShieldCheck, Sparkles, UserRound, Wallet } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Card, Segmented } from '../components';
import { FinanceSettings } from './settings/FinanceSettings';
import { GuruSettingsForm } from './settings/GuruSettingsForm';
import { HouseholdSettings } from './settings/HouseholdSettings';
import { InstallGuide } from './settings/InstallGuide';
import { MyDataForm } from './settings/MyDataForm';
import { NotificationSettings } from './settings/NotificationSettings';
import { PasswordForm } from './settings/PasswordForm';
import { ProfileForm } from './settings/ProfileForm';
import { SharingForm } from './settings/SharingForm';
import { ShoppingSettings } from './settings/ShoppingSettings';
import { ThemePicker } from './settings/ThemePicker';

const TABS = [
  { value: 'profil', label: 'Profil' },
  { value: 'domacnost', label: 'Domácnost' },
  { value: 'finance', label: 'Finance' },
  { value: 'guru', label: 'Guru' },
  { value: 'nakupy', label: 'Nákupy' },
  { value: 'upozorneni', label: 'Upozornění' },
  { value: 'vzhled', label: 'Vzhled' },
  { value: 'sdileni', label: 'Sdílení' },
  { value: 'zabezpeceni', label: 'Heslo' },
  { value: 'data', label: 'Moje data' },
  { value: 'aplikace', label: 'Instalace' },
] as const;
type Tab = (typeof TABS)[number]['value'];

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.value === params.get('tab'))?.value ?? 'profil';
  const setTab = (t: Tab) => setParams(t === 'profil' ? {} : { tab: t }, { replace: true });

  const meta = {
    profil: { title: 'Profil', icon: <UserRound size={18} />, body: <ProfileForm /> },
    domacnost: { title: 'Domácnost', icon: <House size={18} />, body: <HouseholdSettings /> },
    finance: { title: 'Kategorie a dlaždice', icon: <Wallet size={18} />, body: <FinanceSettings /> },
    guru: { title: 'Finanční guru', icon: <Sparkles size={18} />, body: <GuruSettingsForm /> },
    nakupy: { title: 'Přidávání do nákupu', icon: <ShoppingCart size={18} />, body: <ShoppingSettings /> },
    upozorneni: { title: 'Upozornění', icon: <Bell size={18} />, body: <NotificationSettings /> },
    vzhled: { title: 'Vzhled', icon: <Palette size={18} />, body: <ThemePicker /> },
    sdileni: { title: 'Viditelnost údajů', icon: <ShieldCheck size={18} />, body: <SharingForm /> },
    zabezpeceni: { title: 'Heslo a zabezpečení', icon: <KeyRound size={18} />, body: <PasswordForm /> },
    data: { title: 'Moje data', icon: <Download size={18} />, body: <MyDataForm /> },
    aplikace: { title: 'Aplikace na ploše', icon: <Smartphone size={18} />, body: <InstallGuide /> },
  }[tab];

  return (
    <div className="nd-page">
      <Segmented<Tab>
        label="Sekce nastavení"
        value={tab}
        onChange={setTab}
        options={[...TABS]}
      />
      <Card title={meta.title} icon={meta.icon}>
        {meta.body}
      </Card>
    </div>
  );
}
