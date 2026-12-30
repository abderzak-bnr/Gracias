import type {
  AdminCategory,
  AdminMenuItem,
  AdminOrder,
  AdminOrderItem,
  AdminStoreSettings,
} from '../types/admin';

export const OFFLINE_MENU_CACHE_KEY = 'gracias_offline_menu_cache';
export const OFFLINE_ORDERS_QUEUE_KEY = 'gracias_offline_orders_queue';
export const OFFLINE_DAILY_COUNTER_KEY = 'gracias_offline_daily_counter';
export const OFFLINE_ADMIN_SESSION_KEY = 'gracias_offline_admin_session';

export const OFFLINE_QUEUE_EVENT = 'gracias-offline-queue-changed';

export interface OfflineMenuCache {
  categories: AdminCategory[];
  menuItems: AdminMenuItem[];
  storeSettings: AdminStoreSettings;
  cachedAt: string;
}

export interface OfflineQueuedOrder {
  client_tx_id: string;
  offline_order_number: string;
  created_at: string;
  status: 'accepted';
  source: 'pos';
  order_type: 'takeaway' | 'dine_in' | 'delivery';
  table_number: string | null;
  customer_phone: string | null;
  delivery_address: string | null;
  items: AdminOrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  sync_status: 'pending' | 'failed';
  retry_count: number;
  last_error: string | null;
}

export interface OfflineAdminSession {
  email: string;
  verifiedAt: string;
}

interface DailyCounterState {
  date: string;
  seq: number;
}

function dispatchQueueChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT));
}

function getLocalDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function loadOfflineMenuCache(): OfflineMenuCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_MENU_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineMenuCache>;
    if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.menuItems)) {
      return null;
    }
    return {
      categories: parsed.categories,
      menuItems: parsed.menuItems,
      storeSettings: parsed.storeSettings ?? {
        id: 1,
        delivery_fee: 0,
        is_accepting_orders: true,
        printer_width: '80mm',
        print_kitchen_copy: false,
      },
      cachedAt: parsed.cachedAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveOfflineMenuCache(
  partial: Partial<Omit<OfflineMenuCache, 'cachedAt'>>
): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadOfflineMenuCache();
    const next: OfflineMenuCache = {
      categories: partial.categories ?? existing?.categories ?? [],
      menuItems: partial.menuItems ?? existing?.menuItems ?? [],
      storeSettings: partial.storeSettings ??
        existing?.storeSettings ?? {
          id: 1,
          delivery_fee: 0,
          is_accepting_orders: true,
          printer_width: '80mm',
          print_kitchen_copy: false,
        },
      cachedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(OFFLINE_MENU_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function updateOfflineStoreSettingsCache(
  storeSettings: AdminStoreSettings
): void {
  saveOfflineMenuCache({ storeSettings });
}

export function loadOfflineOrdersQueue(): OfflineQueuedOrder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_ORDERS_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedOrder[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineOrdersQueue(queue: OfflineQueuedOrder[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      OFFLINE_ORDERS_QUEUE_KEY,
      JSON.stringify(queue)
    );
    dispatchQueueChanged();
  } catch {
    // Ignore storage errors
  }
}

export function nextOfflineOrderNumber(): string {
  const today = getLocalDateKey();
  let nextSeq = 1;

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(OFFLINE_DAILY_COUNTER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DailyCounterState>;
        if (parsed.date === today && typeof parsed.seq === 'number') {
          nextSeq = parsed.seq + 1;
        }
      }
      window.localStorage.setItem(
        OFFLINE_DAILY_COUNTER_KEY,
        JSON.stringify({ date: today, seq: nextSeq })
      );
    } catch {
      // Fallback to timestamp seq if storage fails
      nextSeq = Math.max(1, Math.floor((Date.now() / 1000) % 99) + 1);
    }
  }

  return `#OFF-${String(nextSeq).padStart(2, '0')}`;
}

export function enqueueOfflineOrder(input: {
  client_tx_id: string;
  order_type: 'takeaway' | 'dine_in' | 'delivery';
  table_number: string | null;
  customer_phone: string | null;
  delivery_address: string | null;
  items: AdminOrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
}): OfflineQueuedOrder {
  const queue = loadOfflineOrdersQueue();
  const existing = queue.find((o) => o.client_tx_id === input.client_tx_id);
  if (existing) return existing;

  const entry: OfflineQueuedOrder = {
    client_tx_id: input.client_tx_id,
    offline_order_number: nextOfflineOrderNumber(),
    created_at: new Date().toISOString(),
    status: 'accepted',
    source: 'pos',
    order_type: input.order_type,
    table_number: input.table_number,
    customer_phone: input.customer_phone,
    delivery_address: input.delivery_address,
    items: input.items,
    subtotal: input.subtotal,
    delivery_fee: input.delivery_fee,
    total: input.total,
    sync_status: 'pending',
    retry_count: 0,
    last_error: null,
  };

  saveOfflineOrdersQueue([...queue, entry]);
  return entry;
}

export function removeOfflineOrderByTxId(clientTxId: string): void {
  const queue = loadOfflineOrdersQueue();
  const next = queue.filter((o) => o.client_tx_id !== clientTxId);
  if (next.length !== queue.length) {
    saveOfflineOrdersQueue(next);
  }
}

export function markOfflineOrderRetry(
  clientTxId: string,
  errorMessage: string
): void {
  const queue = loadOfflineOrdersQueue();
  const next = queue.map((o) =>
    o.client_tx_id === clientTxId
      ? {
          ...o,
          sync_status: 'failed' as const,
          retry_count: (o.retry_count ?? 0) + 1,
          last_error: errorMessage,
        }
      : o
  );
  saveOfflineOrdersQueue(next);
}

export function toAdminOrderPreview(q: OfflineQueuedOrder): AdminOrder {
  return {
    id: q.client_tx_id,
    order_number: q.offline_order_number,
    source: q.source,
    order_type: q.order_type as AdminOrder['order_type'],
    status: q.status,
    table_number: q.table_number,
    customer_phone: q.customer_phone,
    delivery_address: q.delivery_address,
    items: q.items,
    subtotal: q.subtotal,
    delivery_fee: q.delivery_fee,
    total: q.total,
    rejection_reason: null,
    printed_at: q.created_at,
    created_at: q.created_at,
  };
}

const OFFLINE_ADMIN_SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function loadOfflineAdminSession(): OfflineAdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineAdminSession>;
    if (typeof parsed.email !== 'string' || !parsed.email.includes('@')) {
      return null;
    }
    const verifiedTs = parsed.verifiedAt ? Date.parse(parsed.verifiedAt) : NaN;
    if (
      !Number.isFinite(verifiedTs) ||
      Date.now() - verifiedTs > OFFLINE_ADMIN_SESSION_MAX_AGE_MS
    ) {
      window.localStorage.removeItem(OFFLINE_ADMIN_SESSION_KEY);
      return null;
    }
    return {
      email: parsed.email,
      verifiedAt: parsed.verifiedAt!,
    };
  } catch {
    return null;
  }
}

export function saveOfflineAdminSession(email: string): void {
  if (typeof window === 'undefined' || !email) return;
  try {
    const payload: OfflineAdminSession = {
      email,
      verifiedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      OFFLINE_ADMIN_SESSION_KEY,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage errors
  }
}

export function clearOfflineAdminSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OFFLINE_ADMIN_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasLocalSupabaseAuthToken(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const val = window.localStorage.getItem(key);
        if (!val) continue;
        try {
          const parsed = JSON.parse(val) as {
            access_token?: unknown;
            refresh_token?: unknown;
            currentSession?: { access_token?: unknown; refresh_token?: unknown };
          };
          const hasToken =
            (typeof parsed?.access_token === 'string' &&
              parsed.access_token.length > 20) ||
            (typeof parsed?.refresh_token === 'string' &&
              parsed.refresh_token.length > 10) ||
            (typeof parsed?.currentSession?.access_token === 'string' &&
              parsed.currentSession.access_token.length > 20);
          if (hasToken) return true;
        } catch {
          // Ignore malformed token entries
        }
      }
    }
  } catch {
    return false;
  }
  return false;
}

export function isNetworkLikeError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (!err) return false;

  const obj = err as {
    name?: string;
    message?: string;
    code?: string;
    status?: number;
  };

  // Explicit Postgres/Supabase data or auth errors are NOT network errors
  if (obj.code && /^[0-9A-Z]{5}$/.test(obj.code)) {
    return false;
  }
  if (obj.status === 400 || obj.status === 401 || obj.status === 403 || obj.status === 422) {
    return false;
  }

  if (obj.name === 'AbortError' || obj.name === 'TimeoutError') {
    return true;
  }

  const msg = (obj.message ?? String(err)).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('aborted') ||
    msg.includes('fetch') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('err_name_not_resolved') ||
    msg.includes('econnrefused')
  );
}
