/**
 * Isolated Demo / Portfolio Showcase route helpers.
 * Strictly disabled in Electron POS builds (VITE_APP_MODE === 'pos')
 * so restaurant operations are never affected.
 */

export function isDemoAdminRoute(): boolean {
  if (import.meta.env.VITE_APP_MODE === 'pos') return false;
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return (
    path === '/demo/admin' ||
    path.startsWith('/demo/admin/') ||
    hash === '#/demo/admin' ||
    hash.startsWith('#/demo/admin/')
  );
}

export function isDemoCustomerRoute(): boolean {
  if (import.meta.env.VITE_APP_MODE === 'pos') return false;
  if (typeof window === 'undefined') return false;
  if (isDemoAdminRoute()) return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const demoParam = new URLSearchParams(window.location.search)
    .get('demo')
    ?.trim()
    .toLowerCase();

  return (
    path === '/demo' ||
    path === '/demo/' ||
    hash === '#/demo' ||
    hash === '#/demo/' ||
    demoParam === 'true' ||
    demoParam === '1'
  );
}
