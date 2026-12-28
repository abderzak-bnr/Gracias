import { useCallback, useEffect, useRef, useState } from 'react';
import {
  OFFLINE_ORDERS_QUEUE_KEY,
  OFFLINE_QUEUE_EVENT,
  loadOfflineOrdersQueue,
  type OfflineQueuedOrder,
} from '../lib/offlinePOS';
import {
  OFFLINE_SYNC_STATE_EVENT,
  getIsSyncingOfflineOrders,
  syncOfflineOrdersQueue,
} from '../lib/offlineSync';

interface UseOfflineSyncOptions {
  onSynced?: (syncedCount: number) => void;
}

export function useOfflineSync(options?: UseOfflineSyncOptions) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [queue, setQueue] = useState<OfflineQueuedOrder[]>(() =>
    loadOfflineOrdersQueue()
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
  }, []);

  const triggerSync = useCallback(async () => {
    const res = await syncOfflineOrdersQueue();
    setQueue(loadOfflineOrdersQueue());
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
      void triggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleQueueChange = () => {
      setQueue(loadOfflineOrdersQueue());
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === OFFLINE_ORDERS_QUEUE_KEY) {
        setQueue(loadOfflineOrdersQueue());
      }
    };
    const handleSyncState = (e: Event) => {
      const custom = e as CustomEvent<{ isSyncing: boolean }>;
      setIsSyncing(Boolean(custom.detail?.isSyncing));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
    window.addEventListener('storage', handleStorage);
    window.addEventListener(OFFLINE_SYNC_STATE_EVENT, handleSyncState);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueChange);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(OFFLINE_SYNC_STATE_EVENT, handleSyncState);
    };
  }, [triggerSync]);

  // Trigger sync on mount if online and queue has items
  useEffect(() => {
    if (!isOnline || queue.length === 0) return;
    const timer = setTimeout(() => {
      void triggerSync();
    }, 0);
    return () => clearTimeout(timer);
    // Run once on mount when initial queue/online state warrants it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic sync every 25s ONLY when queue has unsynced items and online
  useEffect(() => {
    if (!isOnline || queue.length === 0) return;

    const interval = setInterval(() => {
      void triggerSync();
    }, 25000);

    return () => clearInterval(interval);
  }, [isOnline, queue.length, triggerSync]);

  return {
    isOnline,
    queue,
    pendingSyncCount: queue.length,
    isSyncing,
    syncedToastCount,
    dismissSyncedToast: () => setSyncedToastCount(null),
    refreshQueue,
    triggerSync,
  };
}
