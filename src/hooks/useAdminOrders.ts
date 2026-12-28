import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  loadOfflineMenuCache,
  updateOfflineStoreSettingsCache,
} from '../lib/offlinePOS';
import { supabase } from '../lib/supabase';
import { printOrderTickets } from '../lib/thermalPrinter';
import type {
  AdminOrder,
  AdminOrderStatus,
  AdminStoreSettings,
} from '../types/admin';

function playChimeTone(ctx: AudioContext) {
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;

    const playNote = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.32, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    // Crisp 2-tone restaurant order chime (A5 -> D6)
    playNote(880, now, 0.22);
    playNote(1174.66, now + 0.16, 0.34);
  } catch {
    // Ignore audio errors when blocked
  }
}

export function useAdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [storeSettings, setStoreSettings] = useState<AdminStoreSettings>(() => {
    const cached = loadOfflineMenuCache()?.storeSettings;
    return (
      cached ?? {
        id: 1,
        delivery_fee: 0,
        is_accepting_orders: true,
        printer_width: '80mm',
        print_kitchen_copy: false,
      }
    );
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(supabase));
  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef<boolean>(false);

  useEffect(() => {
    soundEnabledRef.current = isSoundEnabled;
  }, [isSoundEnabled]);

  const triggerChime = useCallback(() => {
    if (!soundEnabledRef.current || !audioCtxRef.current) return;
    playChimeTone(audioCtxRef.current);
  }, []);

  const toggleSound = useCallback(() => {
    setIsSoundEnabled((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtx();
          }
          playChimeTone(audioCtxRef.current);
        }
      }
      return next;
    });
  }, []);

  const fetchOrdersSnapshot = useCallback(async () => {
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return;
    }
    try {
      const [ordersRes, settingsRes] = await Promise.all([
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any)
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any)
          .from('store_settings')
          .select('*')
          .eq('id', 1)
          .maybeSingle(),
      ]);

      if (!ordersRes.error && Array.isArray(ordersRes.data)) {
        setOrders(ordersRes.data as AdminOrder[]);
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
      // Offline / network error: preserve existing state and cached settings
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let isMounted = true;

    async function loadInitial() {
      try {
        await fetchOrdersSnapshot();
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadInitial();

    const channel = client
      .channel('gracias-admin-orders')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        (payload) => {
          const next = payload.new as AdminOrder;
          setOrders((prev) => [next, ...prev.filter((o) => o.id !== next.id)]);
          if (next.status === 'pending') {
            triggerChime();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          const next = payload.new as AdminOrder;
          setOrders((prev) => prev.map((o) => (o.id === next.id ? next : o)));
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'store_settings' },
        (payload) => {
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

    return () => {
      isMounted = false;
      client.removeChannel(channel);
    };
  }, [fetchOrdersSnapshot, triggerChime]);

  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  // Repeat alert every 15s while unaccepted pending orders exist
  useEffect(() => {
    if (!isSoundEnabled || pendingCount === 0) return;

    const timer = setInterval(() => {
      if (soundEnabledRef.current && audioCtxRef.current) {
        playChimeTone(audioCtxRef.current);
      }
    }, 15000);

    return () => clearInterval(timer);
  }, [isSoundEnabled, pendingCount]);

  const updateOrderStatus = useCallback(
    async (
      orderId: string,
      status: AdminOrderStatus,
      extra?: { rejection_reason?: string; printed_at?: string }
    ) => {
      if (!supabase) return;
      const patch = { status, ...extra };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from('orders')
        .update(patch)
        .eq('id', orderId);

      if (!error) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
        );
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
      await updateOrderStatus(order.id, 'accepted', { printed_at: printedAt });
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
    refreshOrders: fetchOrdersSnapshot,
  };
}
