import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { useAdminOrders } from '../../hooks/useAdminOrders';
import { useOfflineSync } from '../../hooks/useOfflineSync';
import {
  clearOfflineAdminSession,
  hasLocalSupabaseAuthToken,
  isNetworkLikeError,
  loadOfflineAdminSession,
  saveOfflineAdminSession,
} from '../../lib/offlinePOS';
import { supabase } from '../../lib/supabase';
import type { AdminLanguage, AdminTabId } from '../../types/admin';
import { AdminLayout } from './AdminLayout';
import { AdminLogin } from './AdminLogin';
import { AdminMenu } from './AdminMenu';
import { AdminOrders } from './AdminOrders';
import { AdminPOS } from './AdminPOS';
import { AdminSettings } from './AdminSettings';
import { AdminStats } from './AdminStats';

const ADMIN_LANG_STORAGE_KEY = 'gracias_admin_lang';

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
      pendingSyncCount={pendingSyncCount}
      isSyncing={isSyncing}
      syncedToastCount={syncedToastCount}
      onDismissSyncedToast={dismissSyncedToast}
      onManualSync={() => void triggerSync()}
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
          offlineQueue={queue}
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
    </AdminLayout>
  );
}

export function AdminApp() {
  const [lang, setLang] = useState<AdminLanguage>(loadInitialAdminLang);
  const [session, setSession] = useState<Session | null>(null);
  const [offlineEmail, setOfflineEmail] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(() =>
    Boolean(supabase)
  );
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
    if (!supabase) return;
    const client = supabase;
    let isMounted = true;

    const tryOfflineFallback = (networkFailure: boolean): boolean => {
      const savedAdmin = loadOfflineAdminSession();
      const isCurrentlyOffline =
        typeof navigator !== 'undefined' && !navigator.onLine;

      if (
        savedAdmin &&
        (isCurrentlyOffline || networkFailure) &&
        hasLocalSupabaseAuthToken()
      ) {
        setOfflineEmail(savedAdmin.email);
        return true;
      }
      return false;
    };

    client.auth
      .getSession()
      .then(({ data, error }) => {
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
        setIsCheckingAuth(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        if (!tryOfflineFallback(isNetworkLikeError(err))) {
          setSession(null);
        }
        setIsCheckingAuth(false);
      });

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

      // Only clear offline dashboard access on explicit sign-out while online
      if (event === 'SIGNED_OUT') {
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

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // When online returns while in offline-session fallback, silently re-verify auth
  useEffect(() => {
    if (!supabase || !isOnlineState || session || !offlineEmail) return;
    const client = supabase;
    let isMounted = true;

    async function verifyOnReconnect() {
      try {
        const { data, error } = await client.auth.getSession();
        if (!isMounted) return;

        if (error) {
          if (!isNetworkLikeError(error)) {
            clearOfflineAdminSession();
            setOfflineEmail(null);
            setSession(null);
          }
          return;
        }

        if (data.session) {
          const userRes = await client.auth.getUser();
          if (!isMounted) return;
          if (userRes.error && !isNetworkLikeError(userRes.error)) {
            clearOfflineAdminSession();
            setOfflineEmail(null);
            setSession(null);
            return;
          }
          if (userRes.data.user) {
            setSession(data.session);
            setOfflineEmail(null);
            if (userRes.data.user.email) {
              saveOfflineAdminSession(userRes.data.user.email);
            }
          }
        } else {
          clearOfflineAdminSession();
          setOfflineEmail(null);
        }
      } catch (err) {
        if (!isMounted) return;
        if (!isNetworkLikeError(err)) {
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
    if (!supabase) return;
    try {
      await supabase.auth.signOut();
    } catch {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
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
    return <AdminLogin lang={lang} onToggleLang={setLang} />;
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
