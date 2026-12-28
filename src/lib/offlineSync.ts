import {
  isNetworkLikeError,
  loadOfflineOrdersQueue,
  markOfflineOrderRetry,
  removeOfflineOrderByTxId,
} from './offlinePOS';
import { supabase } from './supabase';

export const OFFLINE_SYNC_STATE_EVENT = 'gracias-offline-sync-state';

let isSyncing = false;

export function getIsSyncingOfflineOrders(): boolean {
  return isSyncing;
}

function emitSyncState(syncing: boolean): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(OFFLINE_SYNC_STATE_EVENT, { detail: { isSyncing: syncing } })
  );
}

export interface SyncQueueResult {
  syncedCount: number;
  remainingCount: number;
  lastError: string | null;
}

export async function syncOfflineOrdersQueue(): Promise<SyncQueueResult> {
  if (
    isSyncing ||
    !supabase ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return {
      syncedCount: 0,
      remainingCount: loadOfflineOrdersQueue().length,
      lastError: null,
    };
  }

  const snapshot = loadOfflineOrdersQueue();
  if (snapshot.length === 0) {
    return { syncedCount: 0, remainingCount: 0, lastError: null };
  }

  isSyncing = true;
  emitSyncState(true);

  let syncedCount = 0;
  let lastError: string | null = null;

  try {
    for (const queued of snapshot) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        break;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const query = (supabase as any)
          .from('orders')
          .insert({
            source: 'pos',
            order_type: queued.order_type,
            table_number: queued.table_number,
            customer_phone: queued.customer_phone,
            delivery_address: queued.delivery_address,
            status: 'accepted',
            created_at: queued.created_at,
            client_tx_id: queued.client_tx_id,
            items: queued.items,
            subtotal: queued.subtotal,
            delivery_fee: queued.delivery_fee,
            total: queued.total,
          })
          .abortSignal(controller.signal);

        const { error } = await query;

        if (!error || error.code === '23505') {
          // Success or duplicate client_tx_id already synced earlier -> remove safely
          removeOfflineOrderByTxId(queued.client_tx_id);
          syncedCount += 1;
          continue;
        }

        const errMsg = error.message || 'Sync failed';
        markOfflineOrderRetry(queued.client_tx_id, errMsg);
        lastError = errMsg;
        if (isNetworkLikeError(error)) {
          break;
        }
        // Non-network data error: stop pass so cashier can inspect or retry later
        break;
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Network error during sync';
        markOfflineOrderRetry(queued.client_tx_id, errMsg);
        lastError = errMsg;
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  } finally {
    isSyncing = false;
    emitSyncState(false);
  }

  return {
    syncedCount,
    remainingCount: loadOfflineOrdersQueue().length,
    lastError,
  };
}
