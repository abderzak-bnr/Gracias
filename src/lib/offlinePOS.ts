import type {
  AdminCategory,
  AdminMenuItem,
  AdminOrder,
  AdminOrderItem,
  AdminOrderStatus,
  AdminStoreSettings,
} from '../types/admin';
import {
  hashPinSha256,
  isElectronPos,
  readPersistentFile,
  writePersistentFile,
} from './localPosStorage';

export const OFFLINE_MENU_CACHE_KEY = 'gracias_offline_menu_cache';
export const OFFLINE_ORDERS_QUEUE_KEY = 'gracias_offline_orders_queue';
export const OFFLINE_DAILY_COUNTER_KEY = 'gracias_offline_daily_counter';
export const OFFLINE_ADMIN_SESSION_KEY = 'gracias_offline_admin_session';
export const LOCAL_ONLY_MODE_KEY = 'gracias_local_only_mode';

export const OFFLINE_QUEUE_EVENT = 'gracias-offline-queue-changed';
export const LOCAL_ORDERS_EVENT = 'gracias-local-orders-changed';
export const LOCAL_MENU_EVENT = 'gracias-local-menu-changed';
export const LOCAL_SETTINGS_EVENT = 'gracias-local-settings-changed';
export const POS_STORAGE_HYDRATED_EVENT = 'gracias-pos-storage-hydrated';

const MAX_LOCAL_ORDERS = 5000;
const OFFLINE_ADMIN_SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days (web only)

export const DEFAULT_STORE_SETTINGS: AdminStoreSettings = {
  id: 1,
  delivery_fee: 0,
  is_accepting_orders: true,
  printer_width: '80mm',
  print_kitchen_copy: false,
  stats_reset_at: null,
};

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

export type OfflineMutation =
  | {
      id: string;
      type: 'order_status';
      orderId: string;
      status: AdminOrderStatus;
      rejection_reason?: string;
      printed_at?: string;
      createdAt: string;
      retryCount: number;
      lastError: string | null;
    }
  | {
      id: string;
      type: 'menu_item_upsert';
      itemId: string;
      isNew: boolean;
      payload: Omit<AdminMenuItem, 'id'>;
      createdAt: string;
      retryCount: number;
      lastError: string | null;
    }
  | {
      id: string;
      type: 'menu_item_delete';
      itemId: string;
      createdAt: string;
      retryCount: number;
      lastError: string | null;
    }
  | {
      id: string;
      type: 'category_upsert';
      categoryId: string;
      isNew: boolean;
      payload: Omit<AdminCategory, 'id'>;
      createdAt: string;
      retryCount: number;
      lastError: string | null;
    }
  | {
      id: string;
      type: 'category_delete';
      categoryId: string;
      createdAt: string;
      retryCount: number;
      lastError: string | null;
    }
  | {
      id: string;
      type: 'store_settings_update';
      patch: Partial<AdminStoreSettings>;
      createdAt: string;
      retryCount: number;
      lastError: string | null;
    };

export interface SyncQueueFileData {
  orders: OfflineQueuedOrder[];
  mutations: OfflineMutation[];
}

export interface OfflineAdminSession {
  email: string;
  verifiedAt: string;
}

export interface LocalPosSettings {
  localOnlyMode: boolean;
  storeSettings: AdminStoreSettings;
  offlineAdminSession: OfflineAdminSession | null;
  localPinHash: string | null;
  updatedAt: string;
}

interface DailyCounterState {
  date: string;
  seq: number;
}

// ============================================================================
// In-memory hydrated mirrors (backed by Electron userData/pos-data/*.json
// or Browser IndexedDB so synchronous UI reads stay instant & non-blocking)
// ============================================================================

let isHydrated = false;
let hydrationPromise: Promise<void> | null = null;

let memOrders: AdminOrder[] = [];
let memMenuCache: OfflineMenuCache | null = null;
let memSyncQueue: SyncQueueFileData = { orders: [], mutations: [] };
let memCounter: DailyCounterState | null = null;
let memSettings: LocalPosSettings | null = null;

function dispatchEventSafe(name: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(name));
}

function getLocalDateKey(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function normalizeStoreSettings(
  raw?: Partial<AdminStoreSettings> | null
): AdminStoreSettings {
  return {
    id: 1,
    delivery_fee: Math.max(0, Math.round(Number(raw?.delivery_fee ?? 0) || 0)),
    is_accepting_orders:
      raw?.is_accepting_orders === undefined
        ? true
        : Boolean(raw.is_accepting_orders),
    printer_width: raw?.printer_width === '58mm' ? '58mm' : '80mm',
    print_kitchen_copy: Boolean(raw?.print_kitchen_copy),
    stats_reset_at: raw?.stats_reset_at ?? null,
    updated_at: raw?.updated_at,
  };
}

function readLegacyLocalStorageJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function readInitialLocalOnlyFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(LOCAL_ONLY_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

function ensureSettingsInMemory(): LocalPosSettings {
  if (memSettings) return memSettings;
  const legacyMenu = readLegacyLocalStorageJson<Partial<OfflineMenuCache>>(
    OFFLINE_MENU_CACHE_KEY
  );
  const legacySession = readLegacyLocalStorageJson<OfflineAdminSession>(
    OFFLINE_ADMIN_SESSION_KEY
  );
  memSettings = {
    localOnlyMode: readInitialLocalOnlyFlag(),
    storeSettings: normalizeStoreSettings(legacyMenu?.storeSettings),
    offlineAdminSession:
      legacySession &&
      typeof legacySession.email === 'string' &&
      legacySession.email.includes('@')
        ? legacySession
        : null,
    localPinHash: null,
    updatedAt: new Date().toISOString(),
  };
  return memSettings;
}

function persistSettingsToDisk(next: LocalPosSettings): void {
  memSettings = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        LOCAL_ONLY_MODE_KEY,
        String(next.localOnlyMode)
      );
      if (next.offlineAdminSession) {
        window.localStorage.setItem(
          OFFLINE_ADMIN_SESSION_KEY,
          JSON.stringify(next.offlineAdminSession)
        );
      } else {
        window.localStorage.removeItem(OFFLINE_ADMIN_SESSION_KEY);
      }
    } catch {
      // Ignore small mirror errors
    }
  }
  void writePersistentFile('settings.json', next);
  dispatchEventSafe(LOCAL_SETTINGS_EVENT);
}

function persistSyncQueueToDisk(next: SyncQueueFileData): void {
  memSyncQueue = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        OFFLINE_ORDERS_QUEUE_KEY,
        JSON.stringify(next.orders)
      );
    } catch {
      // Ignore localStorage quota limits; disk/IDB is primary
    }
  }
  void writePersistentFile('sync-queue.json', next);
  dispatchEventSafe(OFFLINE_QUEUE_EVENT);
}

function persistOrdersToDisk(next: AdminOrder[]): void {
  const sorted = [...next]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, MAX_LOCAL_ORDERS);
  memOrders = sorted;
  void writePersistentFile('orders.json', sorted);
  dispatchEventSafe(LOCAL_ORDERS_EVENT);
}

function persistMenuToDisk(next: OfflineMenuCache): void {
  memMenuCache = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OFFLINE_MENU_CACHE_KEY, JSON.stringify(next));
    } catch {
      // Ignore localStorage quota limits; disk/IDB is primary
    }
  }
  void writePersistentFile('menu.json', next);
  dispatchEventSafe(LOCAL_MENU_EVENT);
}

function persistCounterToDisk(next: DailyCounterState): void {
  memCounter = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        OFFLINE_DAILY_COUNTER_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore
    }
  }
  void writePersistentFile('counters.json', next);
}

// ============================================================================
// Hydration (loads all 5 JSON files from Electron disk or IndexedDB once)
// ============================================================================

export function isPosStorageHydrated(): boolean {
  return isHydrated;
}

export function hydratePosStorage(): Promise<void> {
  if (hydrationPromise) return hydrationPromise;

  hydrationPromise = (async () => {
    try {
      const [diskOrders, diskMenu, diskQueue, diskCounter, diskSettings] =
        await Promise.all([
          readPersistentFile<AdminOrder[]>('orders.json'),
          readPersistentFile<Partial<OfflineMenuCache>>('menu.json'),
          readPersistentFile<SyncQueueFileData | OfflineQueuedOrder[]>(
            'sync-queue.json'
          ),
          readPersistentFile<Partial<DailyCounterState>>('counters.json'),
          readPersistentFile<Partial<LocalPosSettings>>('settings.json'),
        ]);

      // 1. Hydrate settings.json
      const baseSettings = ensureSettingsInMemory();
      if (diskSettings && typeof diskSettings === 'object') {
        const mergedSettings: LocalPosSettings = {
          localOnlyMode:
            typeof diskSettings.localOnlyMode === 'boolean'
              ? diskSettings.localOnlyMode
              : baseSettings.localOnlyMode,
          storeSettings: normalizeStoreSettings(
            diskSettings.storeSettings ?? baseSettings.storeSettings
          ),
          offlineAdminSession:
            diskSettings.offlineAdminSession ?? baseSettings.offlineAdminSession,
          localPinHash:
            typeof diskSettings.localPinHash === 'string'
              ? diskSettings.localPinHash
              : baseSettings.localPinHash,
          updatedAt: diskSettings.updatedAt ?? new Date().toISOString(),
        };
        memSettings = mergedSettings;
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              LOCAL_ONLY_MODE_KEY,
              String(mergedSettings.localOnlyMode)
            );
            if (mergedSettings.offlineAdminSession) {
              window.localStorage.setItem(
                OFFLINE_ADMIN_SESSION_KEY,
                JSON.stringify(mergedSettings.offlineAdminSession)
              );
            }
          } catch {
            // Ignore
          }
        }
      } else {
        void writePersistentFile('settings.json', baseSettings);
      }

      // 2. Hydrate menu.json
      if (
        diskMenu &&
        Array.isArray(diskMenu.categories) &&
        Array.isArray(diskMenu.menuItems)
      ) {
        memMenuCache = {
          categories: diskMenu.categories,
          menuItems: diskMenu.menuItems,
          storeSettings: normalizeStoreSettings(
            memSettings?.storeSettings ?? diskMenu.storeSettings
          ),
          cachedAt: diskMenu.cachedAt ?? new Date().toISOString(),
        };
      } else {
        const legacyMenu = readLegacyLocalStorageJson<
          Partial<OfflineMenuCache>
        >(OFFLINE_MENU_CACHE_KEY);
        if (
          legacyMenu &&
          Array.isArray(legacyMenu.categories) &&
          Array.isArray(legacyMenu.menuItems)
        ) {
          memMenuCache = {
            categories: legacyMenu.categories,
            menuItems: legacyMenu.menuItems,
            storeSettings: normalizeStoreSettings(
              memSettings?.storeSettings ?? legacyMenu.storeSettings
            ),
            cachedAt: legacyMenu.cachedAt ?? new Date().toISOString(),
          };
          void writePersistentFile('menu.json', memMenuCache);
        }
      }

      // 3. Hydrate sync-queue.json
      if (diskQueue) {
        if (Array.isArray(diskQueue)) {
          memSyncQueue = { orders: diskQueue, mutations: [] };
        } else {
          memSyncQueue = {
            orders: Array.isArray(diskQueue.orders) ? diskQueue.orders : [],
            mutations: Array.isArray(diskQueue.mutations)
              ? diskQueue.mutations
              : [],
          };
        }
      } else {
        const legacyOrders = readLegacyLocalStorageJson<OfflineQueuedOrder[]>(
          OFFLINE_ORDERS_QUEUE_KEY
        );
        if (Array.isArray(legacyOrders) && legacyOrders.length > 0) {
          memSyncQueue = { orders: legacyOrders, mutations: [] };
          void writePersistentFile('sync-queue.json', memSyncQueue);
        }
      }

      // 4. Hydrate counters.json
      const legacyCounter = readLegacyLocalStorageJson<
        Partial<DailyCounterState>
      >(OFFLINE_DAILY_COUNTER_KEY);
      if (
        diskCounter &&
        typeof diskCounter.date === 'string' &&
        typeof diskCounter.seq === 'number'
      ) {
        const today = getLocalDateKey();
        const legacySeq =
          legacyCounter?.date === today && typeof legacyCounter.seq === 'number'
            ? legacyCounter.seq
            : 0;
        const diskSeq = diskCounter.date === today ? diskCounter.seq : 0;
        memCounter = {
          date: diskCounter.date === today ? today : diskCounter.date,
          seq:
            diskCounter.date === today
              ? Math.max(diskSeq, legacySeq)
              : diskCounter.seq,
        };
      } else if (
        legacyCounter &&
        typeof legacyCounter.date === 'string' &&
        typeof legacyCounter.seq === 'number'
      ) {
        memCounter = { date: legacyCounter.date, seq: legacyCounter.seq };
        void writePersistentFile('counters.json', memCounter);
      }

      // 5. Hydrate orders.json (and ensure any queued orders are visible locally)
      const baseOrders = Array.isArray(diskOrders) ? diskOrders : [];
      const byId = new Map<string, AdminOrder>();
      for (const ord of baseOrders) {
        if (ord && ord.id) byId.set(ord.id, ord);
      }
      for (const q of memSyncQueue.orders) {
        if (!byId.has(q.client_tx_id)) {
          byId.set(q.client_tx_id, toAdminOrderPreview(q));
        }
      }
      memOrders = Array.from(byId.values())
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .slice(0, MAX_LOCAL_ORDERS);
    } finally {
      isHydrated = true;
      dispatchEventSafe(POS_STORAGE_HYDRATED_EVENT);
      dispatchEventSafe(LOCAL_SETTINGS_EVENT);
      dispatchEventSafe(LOCAL_MENU_EVENT);
      dispatchEventSafe(LOCAL_ORDERS_EVENT);
      dispatchEventSafe(OFFLINE_QUEUE_EVENT);
    }
  })();

  return hydrationPromise;
}

// ============================================================================
// Local Settings, Local-Only Mode & Local Cashier PIN (settings.json)
// ============================================================================

export function loadLocalPosSettings(): LocalPosSettings {
  return ensureSettingsInMemory();
}

export function updateLocalPosSettings(
  partial: Partial<Omit<LocalPosSettings, 'updatedAt'>>
): LocalPosSettings {
  const current = ensureSettingsInMemory();
  const next: LocalPosSettings = {
    localOnlyMode:
      partial.localOnlyMode !== undefined
        ? Boolean(partial.localOnlyMode)
        : current.localOnlyMode,
    storeSettings:
      partial.storeSettings !== undefined
        ? normalizeStoreSettings({
            ...current.storeSettings,
            ...partial.storeSettings,
          })
        : current.storeSettings,
    offlineAdminSession:
      partial.offlineAdminSession !== undefined
        ? partial.offlineAdminSession
        : current.offlineAdminSession,
    localPinHash:
      partial.localPinHash !== undefined
        ? partial.localPinHash
        : current.localPinHash,
    updatedAt: new Date().toISOString(),
  };
  persistSettingsToDisk(next);
  return next;
}

export function isLocalOnlyMode(): boolean {
  return ensureSettingsInMemory().localOnlyMode;
}

export function setLocalOnlyMode(enabled: boolean): void {
  updateLocalPosSettings({ localOnlyMode: enabled });
}

export function hasLocalCashierPin(): boolean {
  return Boolean(ensureSettingsInMemory().localPinHash);
}

export async function setLocalCashierPin(pin: string | null): Promise<void> {
  if (!pin || !pin.trim()) {
    updateLocalPosSettings({ localPinHash: null });
    return;
  }
  const hash = await hashPinSha256(pin);
  updateLocalPosSettings({ localPinHash: hash });
}

export async function verifyLocalCashierPin(pin: string): Promise<boolean> {
  const storedHash = ensureSettingsInMemory().localPinHash;
  if (!storedHash || !pin.trim()) return false;
  const candidate = await hashPinSha256(pin);
  return candidate === storedHash;
}

// ============================================================================
// Menu & Store Settings Local Cache (menu.json + settings.json)
// ============================================================================

export function loadOfflineMenuCache(): OfflineMenuCache | null {
  if (memMenuCache) {
    return {
      ...memMenuCache,
      storeSettings: ensureSettingsInMemory().storeSettings,
    };
  }
  const legacy = readLegacyLocalStorageJson<Partial<OfflineMenuCache>>(
    OFFLINE_MENU_CACHE_KEY
  );
  if (
    !legacy ||
    !Array.isArray(legacy.categories) ||
    !Array.isArray(legacy.menuItems)
  ) {
    return null;
  }
  memMenuCache = {
    categories: legacy.categories,
    menuItems: legacy.menuItems,
    storeSettings: normalizeStoreSettings(
      legacy.storeSettings ?? ensureSettingsInMemory().storeSettings
    ),
    cachedAt: legacy.cachedAt ?? new Date().toISOString(),
  };
  return memMenuCache;
}

export function saveOfflineMenuCache(
  partial: Partial<Omit<OfflineMenuCache, 'cachedAt'>>
): void {
  const existing = loadOfflineMenuCache();
  const nextStoreSettings =
    partial.storeSettings !== undefined
      ? normalizeStoreSettings({
          ...(existing?.storeSettings ?? ensureSettingsInMemory().storeSettings),
          ...partial.storeSettings,
        })
      : (existing?.storeSettings ?? ensureSettingsInMemory().storeSettings);

  const next: OfflineMenuCache = {
    categories: partial.categories ?? existing?.categories ?? [],
    menuItems: partial.menuItems ?? existing?.menuItems ?? [],
    storeSettings: nextStoreSettings,
    cachedAt: new Date().toISOString(),
  };

  persistMenuToDisk(next);

  if (partial.storeSettings !== undefined) {
    updateLocalPosSettings({ storeSettings: nextStoreSettings });
  }
}

export function updateOfflineStoreSettingsCache(
  storeSettings: Partial<AdminStoreSettings>
): AdminStoreSettings {
  const current = ensureSettingsInMemory().storeSettings;
  const merged = normalizeStoreSettings({ ...current, ...storeSettings });
  saveOfflineMenuCache({ storeSettings: merged });
  return merged;
}

export function upsertLocalMenuItem(item: AdminMenuItem): AdminMenuItem[] {
  const cache = loadOfflineMenuCache();
  const prev = cache?.menuItems ?? [];
  const next = [...prev.filter((i) => i.id !== item.id), item].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
  saveOfflineMenuCache({ menuItems: next });
  return next;
}

export function removeLocalMenuItem(itemId: string): AdminMenuItem[] {
  const cache = loadOfflineMenuCache();
  const next = (cache?.menuItems ?? []).filter((i) => i.id !== itemId);
  saveOfflineMenuCache({ menuItems: next });
  return next;
}

export function replaceLocalMenuItemId(
  tempId: string,
  cloudItem: AdminMenuItem
): void {
  const cache = loadOfflineMenuCache();
  if (!cache) return;
  const next = cache.menuItems
    .map((i) => (i.id === tempId ? cloudItem : i))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  saveOfflineMenuCache({ menuItems: next });
}

export function upsertLocalCategory(cat: AdminCategory): AdminCategory[] {
  const cache = loadOfflineMenuCache();
  const prev = cache?.categories ?? [];
  const next = [...prev.filter((c) => c.id !== cat.id), cat].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
  saveOfflineMenuCache({ categories: next });
  return next;
}

export function removeLocalCategory(categoryId: string): AdminCategory[] {
  const cache = loadOfflineMenuCache();
  const next = (cache?.categories ?? []).filter((c) => c.id !== categoryId);
  saveOfflineMenuCache({ categories: next });
  return next;
}

export function replaceLocalCategoryId(
  tempId: string,
  cloudCategory: AdminCategory
): void {
  const cache = loadOfflineMenuCache();
  if (!cache) return;
  const nextCats = cache.categories
    .map((c) => (c.id === tempId ? cloudCategory : c))
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const nextItems = cache.menuItems.map((i) =>
    i.category_id === tempId ? { ...i, category_id: cloudCategory.id } : i
  );
  saveOfflineMenuCache({ categories: nextCats, menuItems: nextItems });
}

// ============================================================================
// Local Orders Archive (orders.json)
// ============================================================================

export function loadLocalOrders(): AdminOrder[] {
  return memOrders;
}

export function saveLocalOrders(orders: AdminOrder[]): void {
  persistOrdersToDisk(orders);
}

export function upsertLocalOrder(order: AdminOrder): AdminOrder[] {
  const next = [order, ...memOrders.filter((o) => o.id !== order.id)];
  persistOrdersToDisk(next);
  return memOrders;
}

export function replaceLocalOrderByTxId(
  clientTxId: string,
  syncedOrder: AdminOrder
): void {
  const filtered = memOrders.filter(
    (o) => o.id !== clientTxId && o.id !== syncedOrder.id
  );
  persistOrdersToDisk([syncedOrder, ...filtered]);
}

export function updateLocalOrderPatch(
  orderId: string,
  patch: Partial<AdminOrder>
): void {
  const exists = memOrders.some((o) => o.id === orderId);
  if (!exists) return;
  const next = memOrders.map((o) =>
    o.id === orderId ? { ...o, ...patch } : o
  );
  persistOrdersToDisk(next);
}

export function mergeCloudOrdersIntoLocal(
  cloudOrders: AdminOrder[]
): AdminOrder[] {
  const queuedTxIds = new Set(memSyncQueue.orders.map((q) => q.client_tx_id));
  const byId = new Map<string, AdminOrder>();

  // Start with existing local orders (so historical/offline orders are never lost)
  for (const existing of memOrders) {
    if (existing && existing.id) {
      byId.set(existing.id, existing);
    }
  }

  // Apply fresh cloud orders (and remove stale temporary local copy if matched)
  for (const cloud of cloudOrders) {
    if (!cloud || !cloud.id) continue;
    const cloudTxId = (cloud as AdminOrder & { client_tx_id?: string | null })
      .client_tx_id;
    if (cloudTxId && byId.has(cloudTxId) && cloudTxId !== cloud.id) {
      byId.delete(cloudTxId);
    }
    byId.set(cloud.id, cloud);
  }

  // Ensure every still-unsynced queued order is present
  for (const q of memSyncQueue.orders) {
    if (queuedTxIds.has(q.client_tx_id) && !byId.has(q.client_tx_id)) {
      byId.set(q.client_tx_id, toAdminOrderPreview(q));
    }
  }

  persistOrdersToDisk(Array.from(byId.values()));
  return memOrders;
}

// ============================================================================
// Daily Sequential Counter (counters.json)
// ============================================================================

export function nextOfflineOrderNumber(): string {
  const today = getLocalDateKey();
  let nextSeq = 1;

  if (memCounter && memCounter.date === today) {
    nextSeq = memCounter.seq + 1;
  } else {
    const legacy = readLegacyLocalStorageJson<Partial<DailyCounterState>>(
      OFFLINE_DAILY_COUNTER_KEY
    );
    if (legacy && legacy.date === today && typeof legacy.seq === 'number') {
      nextSeq = legacy.seq + 1;
    }
  }

  persistCounterToDisk({ date: today, seq: nextSeq });
  return `#POS-${String(nextSeq).padStart(3, '0')}`;
}

// ============================================================================
// Sync Queue (sync-queue.json: orders + general mutations)
// ============================================================================

export function loadOfflineOrdersQueue(): OfflineQueuedOrder[] {
  if (isHydrated || memSyncQueue.orders.length > 0) {
    return memSyncQueue.orders;
  }
  const legacy = readLegacyLocalStorageJson<OfflineQueuedOrder[]>(
    OFFLINE_ORDERS_QUEUE_KEY
  );
  if (Array.isArray(legacy) && legacy.length > 0) {
    memSyncQueue = { ...memSyncQueue, orders: legacy };
  }
  return memSyncQueue.orders;
}

export function saveOfflineOrdersQueue(queue: OfflineQueuedOrder[]): void {
  persistSyncQueueToDisk({
    ...memSyncQueue,
    orders: queue,
  });
}

export function loadOfflineMutations(): OfflineMutation[] {
  return memSyncQueue.mutations;
}

export function getTotalPendingSyncCount(): number {
  return memSyncQueue.orders.length + memSyncQueue.mutations.length;
}

export function enqueueOfflineOrder(
  input: {
    client_tx_id: string;
    order_type: 'takeaway' | 'dine_in' | 'delivery';
    table_number: string | null;
    customer_phone: string | null;
    delivery_address: string | null;
    items: AdminOrderItem[];
    subtotal: number;
    delivery_fee: number;
    total: number;
  },
  options?: { queueForCloudSync?: boolean }
): OfflineQueuedOrder {
  const queueForCloudSync = options?.queueForCloudSync ?? !isLocalOnlyMode();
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

  // Always record immediately in local orders.json so History & Daily Stats reflect it instantly
  upsertLocalOrder(toAdminOrderPreview(entry));

  if (queueForCloudSync) {
    saveOfflineOrdersQueue([...queue, entry]);
  }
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

export function enqueueOfflineMutation(
  mutation:
    | Omit<Extract<OfflineMutation, { type: 'order_status' }>, 'id' | 'createdAt' | 'retryCount' | 'lastError'>
    | Omit<Extract<OfflineMutation, { type: 'menu_item_upsert' }>, 'id' | 'createdAt' | 'retryCount' | 'lastError'>
    | Omit<Extract<OfflineMutation, { type: 'menu_item_delete' }>, 'id' | 'createdAt' | 'retryCount' | 'lastError'>
    | Omit<Extract<OfflineMutation, { type: 'category_upsert' }>, 'id' | 'createdAt' | 'retryCount' | 'lastError'>
    | Omit<Extract<OfflineMutation, { type: 'category_delete' }>, 'id' | 'createdAt' | 'retryCount' | 'lastError'>
    | Omit<Extract<OfflineMutation, { type: 'store_settings_update' }>, 'id' | 'createdAt' | 'retryCount' | 'lastError'>
): OfflineMutation | null {
  if (isLocalOnlyMode()) return null;

  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `mut-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const full = {
    ...mutation,
    id,
    createdAt: new Date().toISOString(),
    retryCount: 0,
    lastError: null,
  } as OfflineMutation;

  // Coalesce repeated settings updates or same-item upserts to keep queue compact
  let nextMutations = [...memSyncQueue.mutations];
  if (full.type === 'store_settings_update') {
    const existingIdx = nextMutations.findIndex(
      (m) => m.type === 'store_settings_update'
    );
    if (existingIdx !== -1) {
      const prev = nextMutations[existingIdx] as Extract<
        OfflineMutation,
        { type: 'store_settings_update' }
      >;
      nextMutations[existingIdx] = {
        ...prev,
        patch: { ...prev.patch, ...full.patch },
        createdAt: full.createdAt,
      };
      persistSyncQueueToDisk({ ...memSyncQueue, mutations: nextMutations });
      return nextMutations[existingIdx];
    }
  } else if (full.type === 'menu_item_upsert') {
    const existingIdx = nextMutations.findIndex(
      (m) => m.type === 'menu_item_upsert' && m.itemId === full.itemId
    );
    if (existingIdx !== -1) {
      const prev = nextMutations[existingIdx] as Extract<
        OfflineMutation,
        { type: 'menu_item_upsert' }
      >;
      nextMutations[existingIdx] = {
        ...full,
        isNew: prev.isNew,
      };
      persistSyncQueueToDisk({ ...memSyncQueue, mutations: nextMutations });
      return nextMutations[existingIdx];
    }
  } else if (full.type === 'menu_item_delete') {
    const wasUnsyncedNew = nextMutations.some(
      (m) =>
        m.type === 'menu_item_upsert' && m.itemId === full.itemId && m.isNew
    );
    nextMutations = nextMutations.filter(
      (m) => !(m.type === 'menu_item_upsert' && m.itemId === full.itemId)
    );
    if (wasUnsyncedNew) {
      persistSyncQueueToDisk({ ...memSyncQueue, mutations: nextMutations });
      return null;
    }
  }

  nextMutations.push(full);
  persistSyncQueueToDisk({ ...memSyncQueue, mutations: nextMutations });
  return full;
}

export function removeOfflineMutation(mutationId: string): void {
  const next = memSyncQueue.mutations.filter((m) => m.id !== mutationId);
  if (next.length !== memSyncQueue.mutations.length) {
    persistSyncQueueToDisk({ ...memSyncQueue, mutations: next });
  }
}

export function markOfflineMutationRetry(
  mutationId: string,
  errorMessage: string
): void {
  const next = memSyncQueue.mutations.map((m) =>
    m.id === mutationId
      ? {
          ...m,
          retryCount: (m.retryCount ?? 0) + 1,
          lastError: errorMessage,
        }
      : m
  );
  persistSyncQueueToDisk({ ...memSyncQueue, mutations: next });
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

// ============================================================================
// Offline Admin Session (settings.json — permanent in Electron, 7d on Web)
// ============================================================================

export function loadOfflineAdminSession(): OfflineAdminSession | null {
  const saved = ensureSettingsInMemory().offlineAdminSession;
  if (!saved || typeof saved.email !== 'string' || !saved.email.includes('@')) {
    return null;
  }

  // In Electron POS, NEVER expire a cached local cashier session (works for years offline)
  if (isElectronPos()) {
    return saved;
  }

  const verifiedTs = saved.verifiedAt ? Date.parse(saved.verifiedAt) : NaN;
  if (
    !Number.isFinite(verifiedTs) ||
    Date.now() - verifiedTs > OFFLINE_ADMIN_SESSION_MAX_AGE_MS
  ) {
    clearOfflineAdminSession();
    return null;
  }
  return saved;
}

export function saveOfflineAdminSession(email: string): void {
  if (!email) return;
  updateLocalPosSettings({
    offlineAdminSession: {
      email,
      verifiedAt: new Date().toISOString(),
    },
  });
}

export function clearOfflineAdminSession(): void {
  updateLocalPosSettings({ offlineAdminSession: null });
}

export function hasLocalSupabaseAuthToken(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const val = window.localStorage.getItem(key);
        if (!val) continue;
        try {
          const parsed = JSON.parse(val) as {
            access_token?: unknown;
            refresh_token?: unknown;
            currentSession?: {
              access_token?: unknown;
              refresh_token?: unknown;
            };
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
  if (
    obj.status === 400 ||
    obj.status === 401 ||
    obj.status === 403 ||
    obj.status === 422
  ) {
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
    msg.includes('econnrefused') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504')
  );
}
