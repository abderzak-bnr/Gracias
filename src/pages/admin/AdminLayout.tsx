import React, { useState } from 'react';
import {
  BarChart3,
  Calculator,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  UtensilsCrossed,
  WifiOff,
  X,
} from 'lucide-react';
import { isElectronPos } from '../../lib/localPosStorage';
import type { AdminLanguage, AdminTabId } from '../../types/admin';

interface AdminLayoutProps {
  lang: AdminLanguage;
  onToggleLang: (lang: AdminLanguage) => void;
  activeTab: AdminTabId;
  onSelectTab: (tab: AdminTabId) => void;
  pendingOrdersCount?: number;
  userEmail?: string;
  onLogout: () => void;
  isOnline?: boolean;
  isLocalOnly?: boolean;
  pendingSyncCount?: number;
  isSyncing?: boolean;
  syncedToastCount?: number | null;
  onDismissSyncedToast?: () => void;
  onManualSync?: () => void;
  menuHref?: string;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AdminTabId;
  label: { fr: string; ar: string };
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'orders',
    label: { fr: 'Commandes', ar: 'الطلبات' },
    icon: ClipboardList,
  },
  {
    id: 'pos',
    label: { fr: 'Caisse (POS)', ar: 'الكاشير' },
    icon: Calculator,
  },
  {
    id: 'menu',
    label: { fr: 'Menu & Stock', ar: 'القائمة والمخزون' },
    icon: UtensilsCrossed,
  },
  {
    id: 'stats',
    label: { fr: 'Statistiques', ar: 'الإحصائيات' },
    icon: BarChart3,
  },
  {
    id: 'settings',
    label: { fr: 'Paramètres', ar: 'الإعدادات' },
    icon: Settings,
  },
];

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  lang,
  onToggleLang,
  activeTab,
  onSelectTab,
  pendingOrdersCount = 0,
  userEmail,
  onLogout,
  isOnline = true,
  isLocalOnly = false,
  pendingSyncCount = 0,
  isSyncing = false,
  syncedToastCount = null,
  onDismissSyncedToast,
  onManualSync,
  menuHref = '/',
  children,
}) => {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const activeItem = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#EBEBE8] pb-4">
          <div className="flex items-center gap-3">
            <svg
              viewBox="0 0 64 64"
              className="h-9 w-9 shrink-0 rounded-full shadow-xs"
              role="img"
              aria-label="Gracias Logo"
            >
              <circle cx="32" cy="32" r="32" fill="#D92323" />
              <text
                x="32"
                y="36.5"
                textAnchor="middle"
                fill="#FFFFFF"
                fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
                fontWeight="800"
                fontSize="13.5"
                letterSpacing="-0.4"
              >
                Gracias
              </text>
            </svg>
            <div>
              <p className="font-display text-sm font-extrabold tracking-tight text-[#111111]">
                Gracias Admin
              </p>
              <p className="text-[11px] font-medium text-[#666663]">
                {lang === 'fr' ? 'Gestion & POS' : 'الإدارة والكاشير'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(false)}
            aria-label="Close navigation"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F7F5] text-[#111111] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <nav className="mt-4 space-y-1.5" aria-label="Admin Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            const showPendingBadge =
              item.id === 'orders' && pendingOrdersCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setIsMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors ${
                  isActive
                    ? 'bg-[#111111] text-white'
                    : 'text-[#111111] hover:bg-[#F7F7F5]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label[lang]}</span>
                </span>

                {showPendingBadge && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D92323] px-1.5 text-[11px] font-extrabold text-white">
                    {pendingOrdersCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls: Language + User + Logout */}
      <div className="space-y-3 border-t border-[#EBEBE8] pt-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#666663]">
            {lang === 'fr' ? 'Langue' : 'اللغة'}
          </span>
          <div className="flex items-center rounded-full border border-[#EBEBE8] bg-[#F7F7F5] p-0.5">
            <button
              type="button"
              onClick={() => onToggleLang('fr')}
              className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                lang === 'fr'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#666663] hover:text-[#111111]'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('ar')}
              className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                lang === 'ar'
                  ? 'bg-[#111111] text-white'
                  : 'text-[#666663] hover:text-[#111111]'
              }`}
            >
              AR
            </button>
          </div>
        </div>

        {userEmail && (
          <p className="truncate text-[11px] font-medium text-[#666663]">
            {userEmail}
          </p>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#EBEBE8] bg-white px-3.5 py-2 text-xs font-bold text-[#111111] transition-colors hover:border-[#D92323]/40 hover:text-[#D92323]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{lang === 'fr' ? 'Déconnexion' : 'تسجيل الخروج'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F7F5] text-[#111111]">
      {/* Desktop Persistent Sidebar (left in LTR, right in RTL) */}
      <aside className="hidden w-64 shrink-0 border-e border-[#EBEBE8] bg-white lg:block">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {/* Tablet / Mobile Collapsible Sidebar Drawer */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setIsMobileSidebarOpen(false)}
            className="fixed inset-0 bg-[#111111]/45 backdrop-blur-xs"
          />
          <aside className="relative z-10 h-full w-64 border-e border-[#EBEBE8] bg-white shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar for Tablet/Mobile + Desktop Context */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#EBEBE8] bg-white/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label="Open navigation"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="font-display text-lg font-extrabold tracking-tight text-[#111111]">
              {activeItem.label[lang]}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Connectivity & Background Sync Pill */}
            {isLocalOnly ? (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#111111]/15 bg-[#111111] px-3 py-1.5 text-[11px] font-bold text-white">
                <span className="h-2 w-2 rounded-full bg-white" />
                <span>
                  {lang === 'fr' ? 'Mode local uniquement' : 'الوضع المحلي فقط'}
                </span>
              </div>
            ) : !isOnline ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D92323]/25 bg-[#D92323]/10 px-3 py-1.5 text-[11px] font-bold text-[#D92323]">
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {lang === 'fr'
                    ? 'Hors ligne — Caisse active'
                    : 'بدون إنترنت — الكاشير يعمل'}
                </span>
                {pendingSyncCount > 0 && (
                  <span className="rounded-full bg-[#D92323] px-2 py-0.5 text-[10px] font-extrabold text-white">
                    {pendingSyncCount}{' '}
                    {lang === 'fr' ? 'en attente' : 'بالانتظار'}
                  </span>
                )}
              </div>
            ) : pendingSyncCount > 0 ? (
              <div className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-3 py-1.5 text-[11px] font-bold text-white">
                <RefreshCw
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isSyncing ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {lang === 'fr'
                    ? `Synchronisation (${pendingSyncCount})...`
                    : `جاري المزامنة (${pendingSyncCount})...`}
                </span>
                {onManualSync && (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={onManualSync}
                    aria-label="Synchroniser"
                    className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-extrabold hover:bg-white/25 disabled:opacity-50"
                  >
                    {lang === 'fr' ? 'Synchroniser' : 'مزامنة'}
                  </button>
                )}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-1.5 text-[11px] font-bold text-[#111111]">
                <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                <span>{lang === 'fr' ? 'En ligne' : 'متصل'}</span>
              </div>
            )}

            {isElectronPos() ? (
              <a
                href="https://gracias-virid.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-1.5 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111]/30"
              >
                {lang === 'fr' ? 'Menu client' : 'قائمة الزبائن'}
              </a>
            ) : (
              <a
                href={menuHref}
                className="rounded-full border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-1.5 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111]/30"
              >
                {lang === 'fr' ? 'Menu client' : 'قائمة الزبائن'}
              </a>
            )}
          </div>
        </header>

        {/* Synced Confirmation Toast */}
        {syncedToastCount !== null && syncedToastCount > 0 && (
          <div className="mx-auto mt-4 w-full max-w-6xl px-4 sm:px-6">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#16A34A]/30 bg-white px-4 py-3 text-xs font-bold text-[#111111] shadow-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                <span>
                  {lang === 'fr'
                    ? `${syncedToastCount} commande(s) hors ligne synchronisée(s) avec succès`
                    : `تمت مزامنة ${syncedToastCount} طلب(ات) مع السحابة بنجاح`}
                </span>
              </div>
              {onDismissSyncedToast && (
                <button
                  type="button"
                  onClick={onDismissSyncedToast}
                  className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
};
