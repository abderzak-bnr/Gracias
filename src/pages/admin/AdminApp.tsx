import { lazy, Suspense, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { useAdminOrders } from '../../hooks/useAdminOrders';
import { useOfflineSync } from '../../hooks/useOfflineSync';
import {
  SUPABASE_TIMEOUT_MS,
  isElectronPos,
  withTimeout,
} from '../../lib/localPosStorage';
import {
  clearOfflineAdminSession,
  hasLocalCashierPin,
  hasLocalSupabaseAuthToken,
  hydratePosStorage,
  isLocalOnlyMode,
  isNetworkLikeError,
  loadOfflineAdminSession,
  saveOfflineAdminSession,
} from '../../lib/offlinePOS';
import { supabase } from '../../lib/supabase';
import type { AdminLanguage, AdminTabId } from '../../types/admin';
import { AdminLayout } from './AdminLayout';

const AdminLogin = lazy(() =>
  import('./AdminLogin').then((m) => ({ default: m.AdminLogin }))
);
const AdminMenu = lazy(() =>
  import('./AdminMenu').then((m) => ({ default: m.AdminMenu }))
);
const AdminOrders = lazy(() =>
  import('./AdminOrders').then((m) => ({ default: m.AdminOrders }))
);
const AdminPOS = lazy(() =>
  import('./AdminPOS').then((m) => ({ default: m.AdminPOS }))
);
const AdminSettings = lazy(() =>
  import('./AdminSettings').then((m) => ({ default: m.AdminSettings }))
);
const AdminStats = lazy(() =>
  import('./AdminStats').then((m) => ({ default: m.AdminStats }))
);

const ADMIN_LANG_STORAGE_KEY = 'gracias_admin_lang';
const DEFAULT_LOCAL_EMAIL = 'caisse@local.gracias';

function loadInitialAdminLang(): AdminLanguage {
  if (typeof window === 'undefined') return 'fr';
  const saved = window.localStorage.getItem(ADMIN_LANG_STORAGE_KEY);
  return saved === 'ar' ? 'ar' : 'fr';
}

interface AuthenticatedAdminShellProps {
  lang: AdminLanguage;
  onToggleLang: (lang: AdminLanguage) => void;
  userEmail?: string;
  onLogout: () => Promise<void>;
}

function AuthenticatedAdminShell({
  lang,
  onToggleLang,
  userEmail,
  onLogout,
}: AuthenticatedAdminShellProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>('orders');

  const {
    orders,
    pendingCount,
    storeSettings,
    isLoading: isOrdersLoading,
    isSoundEnabled,
    toggleSound,
    acceptAndPrintOrder,
    rejectOrder,
    reprintOrder,
    refreshOrders,
  } = useAdminOrders();

  const {
    isOnline,
    isLocalOnly,
    queue,
    pendingSyncCount,
    isSyncing,
    syncedToastCount,
    dismissSyncedToast,
    refreshQueue,
    triggerSync,
  } = useOfflineSync({
    onSynced: () => {
      void refreshOrders();
    },
  });

  return (
    <AdminLayout
      lang={lang}
      onToggleLang={onToggleLang}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pendingOrdersCount={pendingCount}
      userEmail={userEmail}
      onLogout={onLogout}
      isOnline={isOnline}
      isLocalOnly={isLocalOnly}
      pendingSyncCount={pendingSyncCount}
      isSyncing={isSyncing}
      syncedToastCount={syncedToastCount}
      onDismissSyncedToast={dismissSyncedToast}
      onManualSync={() => void triggerSync()}
    >
      <Suspense
        fallback={
          <div className="flex items-center justify-center rounded-2xl border border-[#EBEBE8] bg-white p-12">
            <Loader2 className="h-6 w-6 animate-spin text-[#111111]" />
          </div>
        }
      >
        {activeTab === 'orders' && (
          <AdminOrders
            lang={lang}
            orders={orders}
            storeSettings={storeSettings}
            isLoading={isOrdersLoading}
            isSoundEnabled={isSoundEnabled}
            onToggleSound={toggleSound}
            onAcceptAndPrint={acceptAndPrintOrder}
            onRejectOrder={rejectOrder}
            onReprintOrder={reprintOrder}
            offlineQueue={isLocalOnly ? [] : queue}
            isOnline={isOnline}
            isSyncing={isSyncing}
            onManualSync={() => void triggerSync()}
          />
        )}
        {activeTab === 'pos' && (
          <AdminPOS
            lang={lang}
            storeSettings={storeSettings}
            onOfflineOrderQueued={refreshQueue}
          />
        )}
        {activeTab === 'menu' && <AdminMenu lang={lang} />}
        {activeTab === 'stats' && <AdminStats lang={lang} />}
        {activeTab === 'settings' && <AdminSettings lang={lang} />}
      </Suspense>
    </AdminLayout>
  );
}

export function AdminApp() {
  const [lang, setLang] = useState<AdminLanguage>(loadInitialAdminLang);
  const [session, setSession] = useState<Session | null>(null);
  const [offlineEmail, setOfflineEmail] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [isOnlineState, setIsOnlineState] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnlineState(true);
    const handleOffline = () => setIsOnlineState(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(ADMIN_LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    let isMounted = true;
    let authUnsubscribe: (() => void) | null = null;

    async function bootstrapAuth() {
      // 1. Hydrate Electron disk (userData/pos-data/*.json) or browser IndexedDB first
      await hydratePosStorage();
      if (!isMounted) return;

      const inElectron = isElectronPos();
      const localOnlyNow = isLocalOnlyMode();
      const savedAdmin = loadOfflineAdminSession();

      // 2. Local-Only Mode or missing Supabase config: never touch the network
      if (localOnlyNow || !supabase) {
        if (savedAdmin) {
          setOfflineEmail(savedAdmin.email);
        } else if (inElectron && !hasLocalCashierPin()) {
          saveOfflineAdminSession(DEFAULT_LOCAL_EMAIL);
          setOfflineEmail(DEFAULT_LOCAL_EMAIL);
        }
        setIsCheckingAuth(false);
        return;
      }

      const client = supabase;

      const tryOfflineFallback = (networkFailure: boolean): boolean => {
        const currentSaved = loadOfflineAdminSession();
        // In Electron POS: NEVER lock out a previously signed-in cashier when cloud fails or token expires
        if (inElectron && currentSaved) {
          setOfflineEmail(currentSaved.email);
          return true;
        }
        const isCurrentlyOffline =
          typeof navigator !== 'undefined' && !navigator.onLine;
        if (
          currentSaved &&
          (isCurrentlyOffline || networkFailure) &&
          hasLocalSupabaseAuthToken()
        ) {
          setOfflineEmail(currentSaved.email);
          return true;
        }
        return false;
      };

      // Subscribe to cloud auth events
      const {
        data: { subscription },
      } = client.auth.onAuthStateChange((event, nextSession) => {
        if (!isMounted) return;
        if (nextSession) {
          setSession(nextSession);
          setOfflineEmail(null);
          if (nextSession.user.email) {
            saveOfflineAdminSession(nextSession.user.email);
          }
          setIsCheckingAuth(false);
          return;
        }

        if (event === 'SIGNED_OUT') {
          // In Electron, only explicit handleLogout() clears the local session;
          // expired/revoked cloud tokens while offline must NOT trap the cashier.
          if (inElectron && loadOfflineAdminSession()) {
            setSession(null);
            setOfflineEmail(loadOfflineAdminSession()!.email);
            setIsCheckingAuth(false);
            return;
          }
          const currentlyOffline =
            typeof navigator !== 'undefined' && !navigator.onLine;
          if (!currentlyOffline || !tryOfflineFallback(false)) {
            setSession(null);
            setOfflineEmail(null);
            clearOfflineAdminSession();
          }
        }
        setIsCheckingAuth(false);
      });
      authUnsubscribe = () => subscription.unsubscribe();

      // 3. Check Supabase session with strict 3s timeout so dead servers never hang boot
      try {
        const { data, error } = await withTimeout(
          client.auth.getSession(),
          SUPABASE_TIMEOUT_MS,
          'Auth session check timed out'
        );
        if (!isMounted) return;

        if (data.session) {
          setSession(data.session);
          setOfflineEmail(null);
          if (data.session.user.email) {
            saveOfflineAdminSession(data.session.user.email);
          }
        } else if (error && isNetworkLikeError(error)) {
          tryOfflineFallback(true);
        } else if (!tryOfflineFallback(false)) {
          setSession(null);
        }
      } catch (err) {
        if (!isMounted) return;
        if (!tryOfflineFallback(isNetworkLikeError(err))) {
          setSession(null);
        }
      } finally {
        if (isMounted) setIsCheckingAuth(false);
      }
    }

    void bootstrapAuth();

    return () => {
      isMounted = false;
      authUnsubscribe?.();
    };
  }, []);

  // When online returns while in offline-session fallback, silently re-verify auth
  useEffect(() => {
    if (
      !supabase ||
      isLocalOnlyMode() ||
      !isOnlineState ||
      session ||
      !offlineEmail
    ) {
      return;
    }
    const client = supabase;
    const inElectron = isElectronPos();
    let isMounted = true;

    async function verifyOnReconnect() {
      try {
        const { data, error } = await withTimeout(
          client.auth.getSession(),
          SUPABASE_TIMEOUT_MS
        );
        if (!isMounted) return;

        if (error) {
          if (!inElectron && !isNetworkLikeError(error)) {
            clearOfflineAdminSession();
            setOfflineEmail(null);
            setSession(null);
          }
          return;
        }

        if (data.session) {
          const userRes = await withTimeout(
            client.auth.getUser(),
            SUPABASE_TIMEOUT_MS
          );
          if (!isMounted) return;
          if (userRes.error && !isNetworkLikeError(userRes.error)) {
            if (!inElectron) {
              clearOfflineAdminSession();
              setOfflineEmail(null);
              setSession(null);
            }
            return;
          }
          if (userRes.data.user) {
            setSession(data.session);
            setOfflineEmail(null);
            if (userRes.data.user.email) {
              saveOfflineAdminSession(userRes.data.user.email);
            }
          }
        } else if (!inElectron) {
          clearOfflineAdminSession();
          setOfflineEmail(null);
        }
      } catch (err) {
        if (!isMounted) return;
        if (!inElectron && !isNetworkLikeError(err)) {
          clearOfflineAdminSession();
          setOfflineEmail(null);
          setSession(null);
        }
      }
    }

    void verifyOnReconnect();
    return () => {
      isMounted = false;
    };
  }, [isOnlineState, session, offlineEmail]);

  const handleLogout = async () => {
    clearOfflineAdminSession();
    setOfflineEmail(null);
    setSession(null);
    if (!supabase || isLocalOnlyMode()) return;
    try {
      await withTimeout(supabase.auth.signOut(), SUPABASE_TIMEOUT_MS);
    } catch {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
  };

  const handleLocalUnlock = (email: string) => {
    const resolved = email || DEFAULT_LOCAL_EMAIL;
    saveOfflineAdminSession(resolved);
    setOfflineEmail(resolved);
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5]">
        <Loader2 className="h-6 w-6 animate-spin text-[#111111]" />
      </div>
    );
  }

  const isAuthenticated = Boolean(session || offlineEmail);

  if (!isAuthenticated) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5]">
            <Loader2 className="h-6 w-6 animate-spin text-[#111111]" />
          </div>
        }
      >
        <AdminLogin
          lang={lang}
          onToggleLang={setLang}
          onLocalUnlock={isElectronPos() ? handleLocalUnlock : undefined}
        />
      </Suspense>
    );
  }

  return (
    <AuthenticatedAdminShell
      lang={lang}
      onToggleLang={setLang}
      userEmail={session?.user.email ?? offlineEmail ?? undefined}
      onLogout={handleLogout}
    />
  );
}

export default AdminApp;
