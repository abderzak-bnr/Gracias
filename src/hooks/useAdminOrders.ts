import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SUPABASE_TIMEOUT_MS, withTimeout } from '../lib/localPosStorage';
import {
  LOCAL_ORDERS_EVENT,
  LOCAL_SETTINGS_EVENT,
  POS_STORAGE_HYDRATED_EVENT,
  enqueueOfflineMutation,
  isLocalOnlyMode,
  loadLocalOrders,
  loadLocalPosSettings,
  mergeCloudOrdersIntoLocal,
  updateLocalOrderPatch,
  updateOfflineStoreSettingsCache,
  upsertLocalOrder,
} from '../lib/offlinePOS';
import { syncOfflineOrdersQueue } from '../lib/offlineSync';
import { supabase } from '../lib/supabase';
import { printOrderTickets } from '../lib/thermalPrinter';
import type {
  AdminOrder,
  AdminOrderStatus,
  AdminStoreSettings,
} from '../types/admin';

const SOUND_STORAGE_KEY = 'soundEnabled';
const FALLBACK_POLL_INTERVAL_MS = 6000;

function loadInitialSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (saved === null) {
      window.localStorage.setItem(SOUND_STORAGE_KEY, 'true');
      return true;
    }
    return saved !== 'false';
  } catch {
    return true;
  }
}

async function playChimeTone(ctx: AudioContext): Promise<void> {
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') {
      return;
    }

    const now = ctx.currentTime + 0.01;

    const playNote = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.48, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    // Crisp 3-tone restaurant order chime (A5 -> D6 -> E6)
    playNote(880, now, 0.22);
    playNote(1174.66, now + 0.16, 0.24);
    playNote(1318.51, now + 0.34, 0.38);
  } catch {
    // Ignore audio errors when blocked by browser autoplay policy
  }
}

export function useAdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>(() => loadLocalOrders());
  const [storeSettings, setStoreSettings] = useState<AdminStoreSettings>(
    () => loadLocalPosSettings().storeSettings
  );
  const [localOnly, setLocalOnly] = useState<boolean>(() => isLocalOnlyMode());
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!supabase || isLocalOnlyMode()) return false;
    return loadLocalOrders().length === 0;
  });
  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(
    loadInitialSoundEnabled
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef<boolean>(isSoundEnabled);
  const seenOrderIdsRef = useRef<Set<string>>(
    new Set(loadLocalOrders().map((o) => o.id))
  );
  const hasSeededOrdersRef = useRef<boolean>(false);

  useEffect(() => {
    soundEnabledRef.current = isSoundEnabled;
  }, [isSoundEnabled]);

  // Keep local state in sync with disk hydration, POS orders, and settings changes
  useEffect(() => {
    const syncLocalOrders = () => {
      setOrders(loadLocalOrders());
    };
    const syncLocalSettings = () => {
      const s = loadLocalPosSettings();
      setStoreSettings(s.storeSettings);
      setLocalOnly(s.localOnlyMode);
    };
    const handleHydrated = () => {
      const local = loadLocalOrders();
      for (const ord of local) {
        seenOrderIdsRef.current.add(ord.id);
      }
      setOrders(local);
      syncLocalSettings();
    };

    window.addEventListener(LOCAL_ORDERS_EVENT, syncLocalOrders);
    window.addEventListener(LOCAL_SETTINGS_EVENT, syncLocalSettings);
    window.addEventListener(POS_STORAGE_HYDRATED_EVENT, handleHydrated);
    return () => {
      window.removeEventListener(LOCAL_ORDERS_EVENT, syncLocalOrders);
      window.removeEventListener(LOCAL_SETTINGS_EVENT, syncLocalSettings);
      window.removeEventListener(POS_STORAGE_HYDRATED_EVENT, handleHydrated);
    };
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  // Initialize & unlock AudioContext when sound is enabled
  useEffect(() => {
    if (!isSoundEnabled || typeof window === 'undefined') return;

    ensureAudioContext();

    const unlock = () => {
      const ctx = ensureAudioContext();
      if (ctx && ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
        window.removeEventListener('click', unlock);
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('click', unlock);
    };
  }, [isSoundEnabled, ensureAudioContext]);

  const triggerChimeForNewOrders = useCallback(
    (newOrders: AdminOrder[]) => {
      if (!newOrders || newOrders.length === 0) return;
      if (!soundEnabledRef.current) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      void playChimeTone(ctx);
    },
    [ensureAudioContext]
  );

  const toggleSound = useCallback(() => {
    setIsSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SOUND_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      if (next) {
        const ctx = ensureAudioContext();
        if (ctx) {
          void playChimeTone(ctx);
        }
      }
      return next;
    });
  }, [ensureAudioContext]);

  const fetchOrdersSnapshot = useCallback(
    async (options?: { detectNewPending?: boolean }) => {
      if (
        !supabase ||
        isLocalOnlyMode() ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        return;
      }

      const detectNewPending = Boolean(options?.detectNewPending);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), SUPABASE_TIMEOUT_MS);

      try {
        const [ordersRes, settingsRes] = await withTimeout(
          Promise.all([
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (supabase as any)
              .from('orders')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(100)
              .abortSignal(controller.signal),
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (supabase as any)
              .from('store_settings')
              .select('*')
              .eq('id', 1)
              .maybeSingle()
              .abortSignal(controller.signal),
          ]),
          SUPABASE_TIMEOUT_MS
        );

        if (!ordersRes.error && Array.isArray(ordersRes.data)) {
          const fetched = ordersRes.data as AdminOrder[];
          const newlyArrivedPending: AdminOrder[] = [];

          for (const ord of fetched) {
            if (!ord || !ord.id) continue;
            const isUnseen = !seenOrderIdsRef.current.has(ord.id);
            seenOrderIdsRef.current.add(ord.id);
            if (
              isUnseen &&
              detectNewPending &&
              hasSeededOrdersRef.current &&
              ord.status === 'pending'
            ) {
              newlyArrivedPending.push(ord);
            }
          }

          hasSeededOrdersRef.current = true;
          const merged = mergeCloudOrdersIntoLocal(fetched);
          setOrders(merged);

          if (newlyArrivedPending.length > 0) {
            triggerChimeForNewOrders(newlyArrivedPending);
          }
        }
        if (!settingsRes.error && settingsRes.data) {
          const nextSettings: AdminStoreSettings = {
            id: 1,
            delivery_fee: Number(settingsRes.data.delivery_fee ?? 0),
            is_accepting_orders: Boolean(settingsRes.data.is_accepting_orders),
            printer_width:
              settingsRes.data.printer_width === '58mm' ? '58mm' : '80mm',
            print_kitchen_copy: Boolean(settingsRes.data.print_kitchen_copy),
            stats_reset_at: settingsRes.data.stats_reset_at ?? null,
          };
          setStoreSettings(nextSettings);
          updateOfflineStoreSettingsCache(nextSettings);
        }
      } catch {
        // Offline / timeout / unreachable: preserve existing local orders & settings silently
      } finally {
        clearTimeout(timer);
      }
    },
    [triggerChimeForNewOrders]
  );

  useEffect(() => {
    if (!supabase || localOnly) {
      return;
    }
    const client = supabase;
    let isMounted = true;

    async function loadInitial() {
      try {
        await fetchOrdersSnapshot({ detectNewPending: false });
      } finally {
        hasSeededOrdersRef.current = true;
        if (isMounted) setIsLoading(false);
      }
    }

    void loadInitial();

    const channel = client
      .channel('gracias-admin-orders')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        (payload) => {
          if (isLocalOnlyMode()) return;
          const next = payload.new as AdminOrder;
          if (!next || !next.id) return;

          // Check unseen BEFORE upsertLocalOrder (which dispatches LOCAL_ORDERS_EVENT synchronously)
          const isUnseen = !seenOrderIdsRef.current.has(next.id);
          seenOrderIdsRef.current.add(next.id);

          const updated = upsertLocalOrder(next);
          setOrders(updated);

          if (isUnseen && hasSeededOrdersRef.current && next.status === 'pending') {
            triggerChimeForNewOrders([next]);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          if (isLocalOnlyMode()) return;
          const next = payload.new as AdminOrder;
          if (!next || !next.id) return;
          seenOrderIdsRef.current.add(next.id);
          updateLocalOrderPatch(next.id, next);
          setOrders(loadLocalOrders());
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'store_settings' },
        (payload) => {
          if (isLocalOnlyMode()) return;
          const next = payload.new as Partial<AdminStoreSettings>;
          setStoreSettings((prev) => {
            const updated: AdminStoreSettings = {
              ...prev,
              delivery_fee:
                next.delivery_fee !== undefined
                  ? Number(next.delivery_fee)
                  : prev.delivery_fee,
              is_accepting_orders:
                next.is_accepting_orders ?? prev.is_accepting_orders,
              printer_width:
                next.printer_width === '58mm'
                  ? '58mm'
                  : next.printer_width === '80mm'
                    ? '80mm'
                    : prev.printer_width,
              print_kitchen_copy:
                next.print_kitchen_copy ?? prev.print_kitchen_copy,
              stats_reset_at:
                next.stats_reset_at !== undefined
                  ? next.stats_reset_at
                  : prev.stats_reset_at,
            };
            updateOfflineStoreSettingsCache(updated);
            return updated;
          });
        }
      )
      .subscribe();

    // Resilient 6s fallback poll in case Realtime WebSocket disconnects or drops an INSERT
    const pollInterval = setInterval(() => {
      if (!isMounted || isLocalOnlyMode()) return;
      void fetchOrdersSnapshot({ detectNewPending: true });
    }, FALLBACK_POLL_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
      client.removeChannel(channel);
    };
  }, [fetchOrdersSnapshot, triggerChimeForNewOrders, localOnly]);

  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const updateOrderStatus = useCallback(
    async (
      orderId: string,
      status: AdminOrderStatus,
      extra?: { rejection_reason?: string; printed_at?: string }
    ) => {
      const patch = { status, ...extra };

      // Local-first: update UI & orders.json immediately
      updateLocalOrderPatch(orderId, patch);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
      );

      if (
        !supabase ||
        isLocalOnlyMode() ||
        orderId.startsWith('tx-') ||
        orderId.startsWith('local-')
      ) {
        return;
      }

      // Non-blocking background cloud update with 3s timeout -> queue on failure
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        enqueueOfflineMutation({
          type: 'order_status',
          orderId,
          status,
          rejection_reason: extra?.rejection_reason,
          printed_at: extra?.printed_at,
        });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), SUPABASE_TIMEOUT_MS);
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await withTimeout<{ error: unknown }>(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (supabase as any)
            .from('orders')
            .update(patch)
            .eq('id', orderId)
            .abortSignal(controller.signal),
          SUPABASE_TIMEOUT_MS
        );
        if (error) {
          enqueueOfflineMutation({
            type: 'order_status',
            orderId,
            status,
            rejection_reason: extra?.rejection_reason,
            printed_at: extra?.printed_at,
          });
        }
      } catch {
        enqueueOfflineMutation({
          type: 'order_status',
          orderId,
          status,
          rejection_reason: extra?.rejection_reason,
          printed_at: extra?.printed_at,
        });
        void syncOfflineOrdersQueue({ force: false });
      } finally {
        clearTimeout(timer);
      }
    },
    []
  );

  const acceptAndPrintOrder = useCallback(
    async (order: AdminOrder) => {
      const printedAt = new Date().toISOString();
      // Capture full snapshot before React removes the card from 'pending'
      const orderSnapshot: AdminOrder = {
        ...order,
        status: 'accepted',
        printed_at: printedAt,
      };
      // Instant local update + non-blocking cloud sync + immediate print
      void updateOrderStatus(order.id, 'accepted', { printed_at: printedAt });
      await printOrderTickets(orderSnapshot, storeSettings);
    },
    [updateOrderStatus, storeSettings]
  );

  const rejectOrder = useCallback(
    async (orderId: string, reason: string) => {
      await updateOrderStatus(orderId, 'rejected', {
        rejection_reason: reason.trim(),
      });
    },
    [updateOrderStatus]
  );

  const reprintOrder = useCallback(
    async (order: AdminOrder) => {
      await printOrderTickets(order, storeSettings);
    },
    [storeSettings]
  );

  return {
    orders,
    pendingCount,
    storeSettings,
    isLoading,
    isSoundEnabled,
    toggleSound,
    acceptAndPrintOrder,
    rejectOrder,
    reprintOrder,
    refreshOrders: () => fetchOrdersSnapshot({ detectNewPending: false }),
  };
}
