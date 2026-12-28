import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { useAdminOrders } from '../../hooks/useAdminOrders';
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

export function AdminApp() {
  const [lang, setLang] = useState<AdminLanguage>(loadInitialAdminLang);
  const [activeTab, setActiveTab] = useState<AdminTabId>('orders');
  const [session, setSession] = useState<Session | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(() =>
    Boolean(supabase)
  );

  const {
    orders,
    pendingCount,
    storeSettings,
    isLoading: isOrdersLoading,
    isSoundEnabled,
    toggleSound,
    acceptAndPrintOrder,
    rejectOrder,
    completeOrder,
    reprintOrder,
  } = useAdminOrders();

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

    client.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      setSession(data.session ?? null);
      setIsCheckingAuth(false);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setIsCheckingAuth(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5]">
        <Loader2 className="h-6 w-6 animate-spin text-[#111111]" />
      </div>
    );
  }

  if (!session) {
    return <AdminLogin lang={lang} onToggleLang={setLang} />;
  }

  return (
    <AdminLayout
      lang={lang}
      onToggleLang={setLang}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pendingOrdersCount={pendingCount}
      userEmail={session.user.email}
      onLogout={handleLogout}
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
          onCompleteOrder={completeOrder}
          onReprintOrder={reprintOrder}
        />
      )}
      {activeTab === 'pos' && (
        <AdminPOS lang={lang} storeSettings={storeSettings} />
      )}
      {activeTab === 'menu' && <AdminMenu lang={lang} />}
      {activeTab === 'stats' && <AdminStats lang={lang} />}
      {activeTab === 'settings' && <AdminSettings lang={lang} />}
    </AdminLayout>
  );
}

export default AdminApp;
