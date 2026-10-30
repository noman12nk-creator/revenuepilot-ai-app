import React, { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Compass,
  CreditCard,
  LogOut,
  MessageSquareText,
  Plus,
  Settings,
  TrendingUp,
  Users,
} from 'lucide-react';
import { DEFAULT_PLACEHOLDER_BUSINESS_NAME } from '../data/samplePresets';
import { BusinessSettings, NavTab } from '../types';
import ownerAvatar from '../assets/images/owner_profile_avatar_1793243651819.jpg';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onNavigatePublic: (path: string) => void;
  onAddLead: () => void;
  opportunitiesCount: number;
  leadsCount: number;
  settings: BusinessSettings;
  userEmail?: string | null;
  onSignOut?: () => void;
  isDemoMode?: boolean;
  onExitDemoMode?: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  tab: NavTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { tab: NavTab.Dashboard, label: 'Dashboard', mobileLabel: 'Dashboard', icon: BarChart3 },
  { tab: NavTab.Opportunities, label: 'Revenue Opportunities', mobileLabel: 'Recovery', icon: TrendingUp },
  { tab: NavTab.Leads, label: 'Lead Management', mobileLabel: 'Leads', icon: Users },
  { tab: NavTab.FollowUp, label: 'AI Follow-Up', mobileLabel: 'Follow-Up', icon: MessageSquareText },
  { tab: NavTab.Advisor, label: 'AI Business Advisor', mobileLabel: 'Advisor', icon: Compass },
  { tab: NavTab.Pricing, label: 'Pricing & Plans', mobileLabel: 'Pricing', icon: CreditCard },
  { tab: NavTab.Settings, label: 'Settings', mobileLabel: 'Settings', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  onNavigatePublic,
  onAddLead,
  opportunitiesCount,
  leadsCount,
  settings,
  userEmail,
  onSignOut,
  isDemoMode = false,
  onExitDemoMode,
  children,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const currentNav =
    NAV_ITEMS.find((item) => item.tab === activeTab) || NAV_ITEMS[0];

  const displayBusinessName =
    !isDemoMode && settings.businessName === DEFAULT_PLACEHOLDER_BUSINESS_NAME
      ? 'Your Workspace'
      : settings.businessName;

  const ownerInitials = (settings.ownerName || 'RP')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 xl:w-68 shrink-0 flex-col bg-[#0B192C] text-slate-200 border-r border-slate-900/80 select-none">
        <div className="h-16 px-6 flex items-center border-b border-white/10">
          <button
            type="button"
            onClick={() => onSelectTab(NavTab.Dashboard)}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-md"
          >
            <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              RevenuePilot AI
            </span>
          </button>
        </div>

        <nav
          className="flex-1 px-3 py-5 space-y-1"
          aria-label="Primary Workspace Navigation"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.tab;

            const countValue =
              item.tab === NavTab.Opportunities
                ? opportunitiesCount
                : item.tab === NavTab.Leads
                  ? leadsCount
                  : null;

            return (
              <button
                key={item.tab}
                type="button"
              onClick={() =>
  item.tab === NavTab.Pricing
    ? onNavigatePublic('/pricing')
    : onSelectTab(item.tab)
}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  isActive
                    ? 'bg-white/12 text-white'
                    : 'text-slate-300 hover:bg-white/6 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  />
                  <span className="whitespace-nowrap truncate">
                    {item.label}
                  </span>
                </span>

                {countValue !== null && countValue > 0 && (
                  <span
                    className={`font-mono tabular-nums text-xs shrink-0 ${
                      isActive
                        ? 'text-emerald-300 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    {countValue}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Workspace Account Footer */}
        <div className="p-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => onSelectTab(NavTab.Settings)}
            className="w-full p-2.5 rounded-lg hover:bg-white/8 transition-colors flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {isDemoMode && !avatarFailed ? (
              <img
                src={ownerAvatar}
                alt={`${settings.ownerName} demo profile`}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-9 h-9 rounded-full object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-emerald-700 text-white font-display text-xs font-semibold flex items-center justify-center shrink-0">
                {ownerInitials}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate tracking-wide">
                {displayBusinessName}
              </p>
              <p className="text-xs text-slate-400 truncate">
                {isDemoMode
                  ? 'Demo Mode Preview'
                  : userEmail || `${settings.industry} · ${settings.currencyCode}`}
              </p>
            </div>
          </button>

          {isDemoMode && onExitDemoMode && (
            <button
              type="button"
              onClick={onExitDemoMode}
              className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 hover:text-white transition-colors flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <span>Exit Demo Mode</span>
              <LogOut className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/8 transition-colors flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <span>Sign Out</span>
              <LogOut className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>

        {/* Legal Links, About Us and Contact Support */}
        <div className="px-6 py-3 border-t border-white/10 text-xs space-y-2">
          <button
            type="button"
            onClick={() => onNavigatePublic('/terms')}
            className="block text-slate-400 hover:text-white transition-colors"
          >
            Terms of Service
          </button>

          <button
            type="button"
            onClick={() => onNavigatePublic('/privacy')}
            className="block text-slate-400 hover:text-white transition-colors"
          >
            Privacy Policy
          </button>

          <button
            type="button"
            onClick={() => onNavigatePublic('/refund')}
            className="block text-slate-400 hover:text-white transition-colors"
          >
            Refund Policy
          </button>

          <button
            type="button"
            onClick={() => onNavigatePublic('/about-us')}
            className="block text-slate-400 hover:text-white transition-colors"
          >
            About Us
          </button>

          <button
            type="button"
            onClick={() => onNavigatePublic('/contact-support')}
            className="block text-slate-400 hover:text-white transition-colors"
          >
            Contact Support
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {isDemoMode && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950"
          >
            <p className="font-medium">
              Demo Mode Active — Viewing temporary sample data in memory.
              Nothing here is saved to Cloud Firestore.
            </p>

            {onExitDemoMode && (
              <button
                type="button"
                onClick={onExitDemoMode}
                className="min-h-[30px] px-3 py-1 rounded-md bg-amber-900 hover:bg-amber-950 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Exit Demo Mode
              </button>
            )}
          </div>
        )}

        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onSelectTab(NavTab.Dashboard)}
              className="lg:hidden font-display text-base font-bold tracking-tight text-[#0B192C] whitespace-nowrap shrink-0"
            >
              RevenuePilot AI
            </button>

            <span className="lg:hidden text-slate-300" aria-hidden="true">
              /
            </span>

            <div className="hidden lg:flex items-center gap-2 text-sm text-slate-500 min-w-0">
              <span className="truncate max-w-[220px] font-medium text-slate-700">
                {displayBusinessName}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
            </div>

            <span className="text-sm font-semibold text-slate-900 whitespace-nowrap truncate">
              {currentNav.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onAddLead}
              className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-medium rounded-lg transition-all duration-150 flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Add Lead</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>

        {/* Footer */}
        <footer className="hidden lg:flex max-w-7xl w-full mx-auto px-8 py-5 border-t border-slate-200/80 items-center justify-between text-xs text-slate-500">
          <span>
            {isDemoMode
              ? 'RevenuePilot AI · Interactive Demo Mode (temporary in-memory preview)'
              : 'RevenuePilot AI · Workspace synced securely to Cloud Firestore'}
          </span>

          <button
            type="button"
            onClick={() => onSelectTab(NavTab.Settings)}
            className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
          >
            Business &amp; Demo Settings
          </button>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-7 items-stretch"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.tab;

          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => onSelectTab(item.tab)}
              aria-label={item.label}
              className={`min-h-[44px] flex flex-col items-center justify-center px-0.5 border-t-2 transition-colors focus-visible:outline-none ${
                isActive
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[9px] font-medium tracking-tight mt-1 whitespace-nowrap truncate max-w-full">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
