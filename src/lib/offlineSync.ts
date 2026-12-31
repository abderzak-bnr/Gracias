import type {
  AdminCategory,
  AdminMenuItem,
  AdminOrder,
} from '../types/admin';
import { SUPABASE_TIMEOUT_MS, withTimeout } from './localPosStorage';
import {
  getTotalPendingSyncCount,
  isLocalOnlyMode,
  isNetworkLikeError,
  loadOfflineMutations,
  loadOfflineOrdersQueue,
  markOfflineMutationRetry,
  markOfflineOrderRetry,
  removeOfflineMutation,
  removeOfflineOrderByTxId,
  replaceLocalCategoryId,
  replaceLocalMenuItemId,
  replaceLocalOrderByTxId,
} from './offlinePOS';
import { supabase } from './supabase';

export const OFFLINE_SYNC_STATE_EVENT = 'gracias-offline-sync-state';

const BACKOFF_BASE_MS = 5_000;
const BACKOFF_MAX_MS = 300_000; // 5 minutes max backoff

let isSyncing = false;
let consecutiveFailures = 0;
let nextAllowedAttemptAt = 0;

export function getIsSyncingOfflineOrders(): boolean {
  return isSyncing;
}

export function resetSyncBackoff(): void {
  consecutiveFailures = 0;
  nextAllowedAttemptAt = 0;
}

export function getNextSyncDelayMs(): number {
  if (consecutiveFailures === 0) return BACKOFF_BASE_MS;
  return Math.min(
    BACKOFF_MAX_MS,
    BACKOFF_BASE_MS * Math.pow(2, Math.min(consecutiveFailures - 1, 6))
  );
}

function recordSyncFailure(): void {
  consecutiveFailures += 1;
  nextAllowedAttemptAt = Date.now() + getNextSyncDelayMs();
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

export async function syncOfflineOrdersQueue(options?: {
  force?: boolean;
}): Promise<SyncQueueResult> {
  const force = Boolean(options?.force);

  if (
    isSyncing ||
    isLocalOnlyMode() ||
    !supabase ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return {
      syncedCount: 0,
      remainingCount: getTotalPendingSyncCount(),
      lastError: null,
    };
  }

  if (!force && nextAllowedAttemptAt > Date.now()) {
    return {
      syncedCount: 0,
      remainingCount: getTotalPendingSyncCount(),
      lastError: null,
    };
  }

  const orderSnapshot = loadOfflineOrdersQueue();
  const mutationSnapshot = loadOfflineMutations();
  if (orderSnapshot.length === 0 && mutationSnapshot.length === 0) {
    resetSyncBackoff();
    return { syncedCount: 0, remainingCount: 0, lastError: null };
  }

  isSyncing = true;
  emitSyncState(true);

  let syncedCount = 0;
  let lastError: string | null = null;
  let hitNetworkFailure = false;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sb = supabase as any;

  try {
    // 1. Sync queued POS orders (idempotent via client_tx_id)
    for (const queued of orderSnapshot) {
      if (
        isLocalOnlyMode() ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        hitNetworkFailure = true;
        break;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), SUPABASE_TIMEOUT_MS);

      try {
        const query = sb
          .from('orders')
          .insert({
            source: 'pos',
            order_type: queued.order_type,
            table_number: queued.table_number,
            customer_phone: queued.customer_phone,
            delivery_address: queued.delivery_address,
            status: 'accepted',
            created_at: queued.created_at,
            printed_at: queued.created_at,
            client_tx_id: queued.client_tx_id,
            items: queued.items,
            subtotal: queued.subtotal,
            delivery_fee: queued.delivery_fee,
            total: queued.total,
          })
          .select('*')
          .maybeSingle()
          .abortSignal(controller.signal);

        const { data, error } = await withTimeout<{
          data: AdminOrder | null;
          error: { code?: string; message?: string } | null;
        }>(query, SUPABASE_TIMEOUT_MS);

        if (!error || error.code === '23505') {
          if (data) {
            replaceLocalOrderByTxId(queued.client_tx_id, data);
          }
          removeOfflineOrderByTxId(queued.client_tx_id);
          syncedCount += 1;
          continue;
        }

        const errMsg = error.message || 'Sync failed';
        markOfflineOrderRetry(queued.client_tx_id, errMsg);
        lastError = errMsg;
        if (isNetworkLikeError(error)) {
          hitNetworkFailure = true;
        }
        break;
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Network error during sync';
        markOfflineOrderRetry(queued.client_tx_id, errMsg);
        lastError = errMsg;
        hitNetworkFailure = true;
        break;
      } finally {
        clearTimeout(timer);
      }
    }

    // 2. Sync queued mutations (order status, menu edits, category edits, settings/stats reset)
    if (!hitNetworkFailure && !isLocalOnlyMode()) {
      for (const mut of mutationSnapshot) {
        if (
          isLocalOnlyMode() ||
          (typeof navigator !== 'undefined' && !navigator.onLine)
        ) {
          hitNetworkFailure = true;
          break;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), SUPABASE_TIMEOUT_MS);

        try {
          if (mut.type === 'order_status') {
            if (mut.orderId.startsWith('tx-') || mut.orderId.startsWith('local-')) {
              removeOfflineMutation(mut.id);
              continue;
            }
            const patch: Record<string, unknown> = { status: mut.status };
            if (mut.rejection_reason !== undefined) {
              patch.rejection_reason = mut.rejection_reason;
            }
            if (mut.printed_at !== undefined) {
              patch.printed_at = mut.printed_at;
            }
            const { error } = await withTimeout<{
              error: { message?: string } | null;
            }>(
              sb
                .from('orders')
                .update(patch)
                .eq('id', mut.orderId)
                .abortSignal(controller.signal),
              SUPABASE_TIMEOUT_MS
            );
            if (error) {
              markOfflineMutationRetry(mut.id, error.message || 'Sync error');
              lastError = error.message || 'Sync error';
              hitNetworkFailure = isNetworkLikeError(error);
              break;
            }
            removeOfflineMutation(mut.id);
            syncedCount += 1;
          } else if (mut.type === 'menu_item_upsert') {
            if (mut.isNew || mut.itemId.startsWith('local-')) {
              const { data, error } = await withTimeout<{
                data: AdminMenuItem | null;
                error: { message?: string } | null;
              }>(
                sb
                  .from('menu_items')
                  .insert(mut.payload)
                  .select('*')
                  .maybeSingle()
                  .abortSignal(controller.signal),
                SUPABASE_TIMEOUT_MS
              );
              if (error) {
                markOfflineMutationRetry(mut.id, error.message || 'Sync error');
                lastError = error.message || 'Sync error';
                hitNetworkFailure = isNetworkLikeError(error);
                break;
              }
              if (data) {
                replaceLocalMenuItemId(mut.itemId, data);
              }
              removeOfflineMutation(mut.id);
              syncedCount += 1;
            } else {
              const { error } = await withTimeout<{
                error: { message?: string } | null;
              }>(
                sb
                  .from('menu_items')
                  .update(mut.payload)
                  .eq('id', mut.itemId)
                  .abortSignal(controller.signal),
                SUPABASE_TIMEOUT_MS
              );
              if (error) {
                markOfflineMutationRetry(mut.id, error.message || 'Sync error');
                lastError = error.message || 'Sync error';
                hitNetworkFailure = isNetworkLikeError(error);
                break;
              }
              removeOfflineMutation(mut.id);
              syncedCount += 1;
            }
          } else if (mut.type === 'menu_item_delete') {
            if (mut.itemId.startsWith('local-')) {
              removeOfflineMutation(mut.id);
              continue;
            }
            const { error } = await withTimeout<{
              error: { message?: string } | null;
            }>(
              sb
                .from('menu_items')
                .delete()
                .eq('id', mut.itemId)
                .abortSignal(controller.signal),
              SUPABASE_TIMEOUT_MS
            );
            if (error) {
              markOfflineMutationRetry(mut.id, error.message || 'Sync error');
              lastError = error.message || 'Sync error';
              hitNetworkFailure = isNetworkLikeError(error);
              break;
            }
            removeOfflineMutation(mut.id);
            syncedCount += 1;
          } else if (mut.type === 'category_upsert') {
            if (mut.isNew || mut.categoryId.startsWith('local-')) {
              const { data, error } = await withTimeout<{
                data: AdminCategory | null;
                error: { message?: string } | null;
              }>(
                sb
                  .from('categories')
                  .insert(mut.payload)
                  .select('*')
                  .maybeSingle()
                  .abortSignal(controller.signal),
                SUPABASE_TIMEOUT_MS
              );
              if (error) {
                markOfflineMutationRetry(mut.id, error.message || 'Sync error');
                lastError = error.message || 'Sync error';
                hitNetworkFailure = isNetworkLikeError(error);
                break;
              }
              if (data) {
                replaceLocalCategoryId(mut.categoryId, data);
              }
              removeOfflineMutation(mut.id);
              syncedCount += 1;
            } else {
              const { error } = await withTimeout<{
                error: { message?: string } | null;
              }>(
                sb
                  .from('categories')
                  .update(mut.payload)
                  .eq('id', mut.categoryId)
                  .abortSignal(controller.signal),
                SUPABASE_TIMEOUT_MS
              );
              if (error) {
                markOfflineMutationRetry(mut.id, error.message || 'Sync error');
                lastError = error.message || 'Sync error';
                hitNetworkFailure = isNetworkLikeError(error);
                break;
              }
              removeOfflineMutation(mut.id);
              syncedCount += 1;
            }
          } else if (mut.type === 'category_delete') {
            if (mut.categoryId.startsWith('local-')) {
              removeOfflineMutation(mut.id);
              continue;
            }
            const { error } = await withTimeout<{
              error: { message?: string } | null;
            }>(
              sb
                .from('categories')
                .delete()
                .eq('id', mut.categoryId)
                .abortSignal(controller.signal),
              SUPABASE_TIMEOUT_MS
            );
            if (error) {
              markOfflineMutationRetry(mut.id, error.message || 'Sync error');
              lastError = error.message || 'Sync error';
              hitNetworkFailure = isNetworkLikeError(error);
              break;
            }
            removeOfflineMutation(mut.id);
            syncedCount += 1;
          } else if (mut.type === 'store_settings_update') {
            const { error } = await withTimeout<{
              error: { message?: string } | null;
            }>(
              sb
                .from('store_settings')
                .upsert({ id: 1, ...mut.patch }, { onConflict: 'id' })
                .abortSignal(controller.signal),
              SUPABASE_TIMEOUT_MS
            );
            if (error) {
              markOfflineMutationRetry(mut.id, error.message || 'Sync error');
              lastError = error.message || 'Sync error';
              hitNetworkFailure = isNetworkLikeError(error);
              break;
            }
            removeOfflineMutation(mut.id);
            syncedCount += 1;
          }
        } catch (err) {
          const errMsg =
            err instanceof Error ? err.message : 'Network error during sync';
          markOfflineMutationRetry(mut.id, errMsg);
          lastError = errMsg;
          hitNetworkFailure = true;
          break;
        } finally {
          clearTimeout(timer);
        }
      }
    }

    if (hitNetworkFailure || lastError) {
      recordSyncFailure();
    } else {
      resetSyncBackoff();
    }
  } finally {
    isSyncing = false;
    emitSyncState(false);
  }

  return {
    syncedCount,
    remainingCount: getTotalPendingSyncCount(),
    lastError,
  };
}
