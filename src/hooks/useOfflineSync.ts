import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LOCAL_SETTINGS_EVENT,
  OFFLINE_ORDERS_QUEUE_KEY,
  OFFLINE_QUEUE_EVENT,
  POS_STORAGE_HYDRATED_EVENT,
  getTotalPendingSyncCount,
  isLocalOnlyMode,
  loadOfflineOrdersQueue,
  type OfflineQueuedOrder,
} from '../lib/offlinePOS';
import {
  OFFLINE_SYNC_STATE_EVENT,
  getIsSyncingOfflineOrders,
  getNextSyncDelayMs,
  resetSyncBackoff,
  syncOfflineOrdersQueue,
} from '../lib/offlineSync';

interface UseOfflineSyncOptions {
  onSynced?: (syncedCount: number) => void;
}

export function useOfflineSync(options?: UseOfflineSyncOptions) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [localOnly, setLocalOnly] = useState<boolean>(() => isLocalOnlyMode());
  const [queue, setQueue] = useState<OfflineQueuedOrder[]>(() =>
    loadOfflineOrdersQueue()
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() =>
    getTotalPendingSyncCount()
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(() =>
    getIsSyncingOfflineOrders()
  );
  const [syncedToastCount, setSyncedToastCount] = useState<number | null>(null);

  const onSyncedRef = useRef(options?.onSynced);
  useEffect(() => {
    onSyncedRef.current = options?.onSynced;
  }, [options?.onSynced]);

  const refreshQueue = useCallback(() => {
    setQueue(loadOfflineOrdersQueue());
    setPendingSyncCount(getTotalPendingSyncCount());
  }, []);

  const triggerSync = useCallback(async (force = false) => {
    if (isLocalOnlyMode()) {
      setQueue(loadOfflineOrdersQueue());
      setPendingSyncCount(getTotalPendingSyncCount());
      return {
        syncedCount: 0,
        remainingCount: getTotalPendingSyncCount(),
        lastError: null,
      };
    }
    if (force) {
      resetSyncBackoff();
    }
    const res = await syncOfflineOrdersQueue({ force });
    setQueue(loadOfflineOrdersQueue());
    setPendingSyncCount(getTotalPendingSyncCount());
    if (res.syncedCount > 0) {
      onSyncedRef.current?.(res.syncedCount);
      if (res.remainingCount === 0) {
        setSyncedToastCount(res.syncedCount);
        setTimeout(() => setSyncedToastCount(null), 5000);
      }
    }
    return res;
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (!isLocalOnlyMode()) {
        resetSyncBackoff();
        void triggerSync(true);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleQueueChange = () => {
      setQueue(loadOfflineOrdersQueue());
      setPendingSyncCount(getTotalPendingSyncCount());
    };
    const handleSettingsChange = () => {
      const nextLocalOnly = isLocalOnlyMode();
      setLocalOnly(nextLocalOnly);
      if (!nextLocalOnly && navigator.onLine) {
        resetSyncBackoff();
        void triggerSync(true);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === OFFLINE_ORDERS_QUEUE_KEY) {
        handleQueueChange();
      }
    };
    const handleSyncState = (e: Event) => {
      const custom = e as CustomEvent<{ isSyncing: boolean }>;
      setIsSyncing(Boolean(custom.detail?.isSyncing));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
    window.addEventListener(POS_STORAGE_HYDRATED_EVENT, handleQueueChange);
    window.addEventListener(LOCAL_SETTINGS_EVENT, handleSettingsChange);
    window.addEventListener('storage', handleStorage);
    window.addEventListener(OFFLINE_SYNC_STATE_EVENT, handleSyncState);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
      window.removeEventListener(POS_STORAGE_HYDRATED_EVENT, handleQueueChange);
      window.removeEventListener(LOCAL_SETTINGS_EVENT, handleSettingsChange);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(OFFLINE_SYNC_STATE_EVENT, handleSyncState);
    };
  }, [triggerSync]);

  // Bounded backoff retry scheduler when online, not local-only, and pending items exist
  useEffect(() => {
    if (localOnly || !isOnline || pendingSyncCount === 0) return;

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      const delay = getNextSyncDelayMs();
      timerId = setTimeout(async () => {
        if (cancelled || isLocalOnlyMode()) return;
        await triggerSync(false);
        if (!cancelled && getTotalPendingSyncCount() > 0 && !isLocalOnlyMode()) {
          scheduleNext();
        }
      }, delay);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [localOnly, isOnline, pendingSyncCount, triggerSync]);

  return {
    isOnline,
    isLocalOnly: localOnly,
    queue,
    pendingSyncCount,
    isSyncing,
    syncedToastCount,
    dismissSyncedToast: () => setSyncedToastCount(null),
    refreshQueue,
    triggerSync: () => triggerSync(true),
  };
}
