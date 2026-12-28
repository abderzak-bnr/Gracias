import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const CustomerApp = lazy(() => import('./App.tsx'));
const AdminApp = lazy(() => import('./pages/admin/AdminApp.tsx'));

function isAdminRoute(): boolean {
  if (import.meta.env.VITE_APP_MODE === 'pos') return true;
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return (
    path === '/admin' ||
    path.startsWith('/admin/') ||
    hash === '#/admin' ||
    hash.startsWith('#/admin/')
  );
}

const isAdmin = isAdminRoute();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5]">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#111111] border-t-transparent" />
        </div>
      }
    >
      {isAdmin ? <AdminApp /> : <CustomerApp />}
    </Suspense>
  </StrictMode>
);
