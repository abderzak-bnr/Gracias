import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Bike,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Trash2,
  Utensils,
} from 'lucide-react';
import { AdminQrGenerator } from '../../components/admin/AdminQrGenerator';
import {
  DEMO_CATEGORIES,
  DEMO_MENU_ITEMS,
  DEMO_STORE_SETTINGS,
  createInitialDemoOrders,
} from '../../data/demoAdminData';
import { computeStatsAnalytics, getPeriodBounds } from '../../lib/statsHelpers';
import { printOrderTickets } from '../../lib/thermalPrinter';
import type {
  AdminLanguage,
  AdminMenuItem,
  AdminOrder,
  AdminOrderItem,
  AdminStoreSettings,
  AdminTabId,
  PrinterWidth,
} from '../../types/admin';
import { AdminLayout } from './AdminLayout';
import { AdminOrders } from './AdminOrders';

function playDemoChime(ctxRef: React.MutableRefObject<AudioContext | null>) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    void Promise.resolve(
      ctx.state === 'suspended' ? ctx.resume() : undefined
    ).then(() => {
      if (ctx.state !== 'running') return;
      const now = ctx.currentTime + 0.01;
      const note = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.42, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      note(880, now, 0.2);
      note(1174.66, now + 0.16, 0.22);
      note(1318.51, now + 0.34, 0.34);
    });
  } catch {
    // Ignore audio errors
  }
}

interface DemoPosLine {
  key: string;
  item: AdminMenuItem;
  size: 'M' | 'L' | 'XL' | null;
  unitPrice: number;
  qty: number;
}

export function DemoAdminApp() {
  const [lang, setLang] = useState<AdminLanguage>('fr');
  const [activeTab, setActiveTab] = useState<AdminTabId>('orders');
  const [orders, setOrders] = useState<AdminOrder[]>(createInitialDemoOrders);
  const [menuItems, setMenuItems] = useState<AdminMenuItem[]>(DEMO_MENU_ITEMS);
  const [settings, setSettings] = useState<AdminStoreSettings>(DEMO_STORE_SETTINGS);
  const [isSoundEnabled, setIsSoundEnabled] = useState(true);
  const [orderSeq, setOrderSeq] = useState(5);

  // Demo POS state
  const [posCategoryId, setPosCategoryId] = useState<string>('all');
  const [posSizeMap, setPosSizeMap] = useState<Record<string, 'M' | 'L' | 'XL'>>({});
  const [posTicket, setPosTicket] = useState<DemoPosLine[]>([]);
  const [posOrderType, setPosOrderType] = useState<'takeaway' | 'dine_in' | 'delivery'>('takeaway');
  const [posTable, setPosTable] = useState('');
  const [posSuccessNum, setPosSuccessNum] = useState<string | null>(null);
  const [todayDateStr] = useState(() => new Date().toISOString().slice(0, 10));

  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === 'pending').length,
    [orders]
  );

  const handleSimulateIncomingOrder = useCallback(() => {
    const seq = orderSeq;
    setOrderSeq((s) => s + 1);
    const isDelivery = seq % 2 === 0;
    const deliveryFee = isDelivery ? settings.delivery_fee : 0;

    const sampleItems: AdminOrderItem[] = isDelivery
      ? [
          {
            item_id: 'demo-item-tacos-mixte',
            name_fr: 'Tacos Mixte',
            name_ar: 'تاكوس ميكس',
            size: 'L',
            qty: 1,
            unit_price: 750,
            supplements: [
              { id: 'demo-sup-cheddar', name_fr: 'Cheddar', name_ar: 'شيدر', price: 100 },
            ],
            line_total: 850,
          },
          {
            item_id: 'demo-item-mojito',
            name_fr: 'Mojito Fraise',
            name_ar: 'موهيتو فراولة',
            size: null,
            qty: 1,
            unit_price: 250,
            supplements: [],
            line_total: 250,
          },
        ]
      : [
          {
            item_id: 'demo-item-burger-dz',
            name_fr: 'Le DZ Burger',
            name_ar: 'برجر دي زاد',
            size: null,
            qty: 2,
            unit_price: 550,
            supplements: [],
            line_total: 1100,
          },
        ];

    const subtotal = sampleItems.reduce((s, it) => s + it.line_total, 0);
    const nextOrder: AdminOrder = {
      id: `demo-ord-${Date.now()}`,
      order_number: `#DEMO-${String(seq).padStart(3, '0')}`,
      source: 'qr',
      order_type: isDelivery ? 'delivery' : 'dine_in',
      status: 'pending',
      table_number: isDelivery ? null : String((seq % 6) + 1),
      customer_phone: isDelivery ? '0560 00 00 00' : null,
      delivery_address: isDelivery ? 'Takbou, Médéa (Commande Démo)' : null,
      items: sampleItems,
      subtotal,
      delivery_fee: deliveryFee,
      total: subtotal + deliveryFee,
      rejection_reason: null,
      printed_at: null,
      created_at: new Date().toISOString(),
    };

    setOrders((prev) => [nextOrder, ...prev]);
    setActiveTab('orders');
    if (isSoundEnabled) {
      playDemoChime(audioCtxRef);
    }
  }, [orderSeq, settings.delivery_fee, isSoundEnabled]);

  const handleAcceptAndPrint = useCallback(
    async (order: AdminOrder) => {
      const printedAt = new Date().toISOString();
      const updated: AdminOrder = {
        ...order,
        status: 'accepted',
        printed_at: printedAt,
      };
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      await printOrderTickets(updated, settings);
    },
    [settings]
  );

  const handleRejectOrder = useCallback(async (orderId: string, reason: string) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, status: 'rejected', rejection_reason: reason }
          : o
      )
    );
  }, []);

  const handleReprintOrder = useCallback(
    async (order: AdminOrder) => {
      await printOrderTickets(order, settings);
    },
    [settings]
  );

  const handleToggleSound = useCallback(() => {
    setIsSoundEnabled((prev) => {
      const next = !prev;
      if (next) playDemoChime(audioCtxRef);
      return next;
    });
  }, []);

  // Demo POS helpers
  const posFoodItems = useMemo(
    () =>
      menuItems.filter(
        (i) =>
          !i.is_supplement &&
          (posCategoryId === 'all' || i.category_id === posCategoryId)
      ),
    [menuItems, posCategoryId]
  );

  const getPosSize = (item: AdminMenuItem): 'M' | 'L' | 'XL' | null => {
    if (!item.sizes || item.sizes.length === 0) return null;
    return posSizeMap[item.id] ?? item.sizes[0].label;
  };

  const addPosItem = (item: AdminMenuItem) => {
    if (!item.is_available) return;
    const size = getPosSize(item);
    const unitPrice =
      item.sizes?.find((s) => s.label === size)?.price ?? item.price;
    const key = `${item.id}::${size ?? ''}`;
    setPosTicket((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) =>
          l.key === key ? { ...l, qty: l.qty + 1 } : l
        );
      }
      return [...prev, { key, item, size, unitPrice, qty: 1 }];
    });
  };

  const posSubtotal = posTicket.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const posDeliveryFee = posOrderType === 'delivery' ? settings.delivery_fee : 0;
  const posTotal = posSubtotal + posDeliveryFee;

  const handleSubmitDemoPos = () => {
    if (posTicket.length === 0) return;
    const seq = orderSeq;
    setOrderSeq((s) => s + 1);
    const orderNum = `#DEMO-${String(seq).padStart(3, '0')}`;
    const nowIso = new Date().toISOString();

    const newOrder: AdminOrder = {
      id: `demo-pos-${Date.now()}`,
      order_number: orderNum,
      source: 'pos',
      order_type: (posOrderType === 'takeaway' ? 'dine_in' : posOrderType) as AdminOrder['order_type'],
      status: 'accepted',
      table_number: posOrderType === 'dine_in' ? posTable.trim() || null : null,
      customer_phone: null,
      delivery_address: null,
      items: posTicket.map((l) => ({
        item_id: l.item.id,
        name_fr: l.item.name_fr,
        name_ar: l.item.name_ar,
        size: l.size,
        qty: l.qty,
        unit_price: l.unitPrice,
        supplements: [],
        line_total: l.unitPrice * l.qty,
      })),
      subtotal: posSubtotal,
      delivery_fee: posDeliveryFee,
      total: posTotal,
      rejection_reason: null,
      printed_at: nowIso,
      created_at: nowIso,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setPosTicket([]);
    setPosTable('');
    setPosSuccessNum(orderNum);
    setTimeout(() => setPosSuccessNum(null), 3500);
  };

  // Demo Stats computed with real analytics helper
  const demoStats = useMemo(() => {
    const bounds = getPeriodBounds('today', todayDateStr, todayDateStr);
    return computeStatsAnalytics({
      orders,
      menuItems,
      categories: DEMO_CATEGORIES,
      bounds,
      period: 'today',
      statsResetAt: null,
      lang,
    });
  }, [orders, menuItems, lang, todayDateStr]);

  return (
    <AdminLayout
      lang={lang}
      onToggleLang={setLang}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      pendingOrdersCount={pendingCount}
      userEmail="demo@gracias.dz"
      onLogout={() => {
        window.location.href = '/demo';
      }}
      isOnline
      isLocalOnly
      menuHref="/demo"
    >
      {/* Top Demo Banner with One-Click Live Order Simulator */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#111111]/15 bg-[#111111] px-4 py-3 text-white shadow-xs">
        <div className="flex items-center gap-2.5 text-xs font-semibold">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#D92323]" />
          <span>
            {lang === 'ar'
              ? 'وضع تجريبي (Demo) — بيانات وهمية للعرض فقط، لا تؤثر على المطعم الحقيقي'
              : 'Mode Démo — Données simulées · Aucune donnée réelle du restaurant n’est modifiée'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSimulateIncomingOrder}
          className="inline-flex items-center gap-2 rounded-full bg-[#D92323] px-4 py-1.5 text-xs font-bold text-white transition-transform hover:bg-[#B91C1C] active:scale-[0.98]"
        >
          <BellRing className="h-3.5 w-3.5" />
          <span>
            {lang === 'ar' ? '+ محاكاة طلب زبون جديد' : '+ Simuler commande client'}
          </span>
        </button>
      </div>

      {/* Tab 1: Orders */}
      {activeTab === 'orders' && (
        <AdminOrders
          lang={lang}
          orders={orders}
          storeSettings={settings}
          isLoading={false}
          isSoundEnabled={isSoundEnabled}
          onToggleSound={handleToggleSound}
          onAcceptAndPrint={handleAcceptAndPrint}
          onRejectOrder={handleRejectOrder}
          onReprintOrder={handleReprintOrder}
          offlineQueue={[]}
          isOnline
        />
      )}

      {/* Tab 2: Interactive Demo POS */}
      {activeTab === 'pos' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setPosCategoryId('all')}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${
                  posCategoryId === 'all'
                    ? 'bg-[#111111] text-white'
                    : 'border border-[#EBEBE8] bg-white text-[#111111]'
                }`}
              >
                {lang === 'ar' ? 'الكل' : 'Tous'}
              </button>
              {DEMO_CATEGORIES.filter((c) => c.slug !== 'supplements').map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setPosCategoryId(cat.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${
                    posCategoryId === cat.id
                      ? 'bg-[#111111] text-white'
                      : 'border border-[#EBEBE8] bg-white text-[#111111]'
                  }`}
                >
                  {lang === 'ar' ? cat.name_ar : cat.name_fr}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {posFoodItems.map((item) => {
                const activeSize = getPosSize(item);
                const price =
                  item.sizes?.find((s) => s.label === activeSize)?.price ?? item.price;

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between rounded-2xl border border-[#EBEBE8] bg-white p-3.5 shadow-xs ${
                      !item.is_available ? 'opacity-50' : ''
                    }`}
                  >
                    <div>
                      <p className="font-display text-sm font-extrabold text-[#111111]">
                        {lang === 'ar' ? item.name_ar : item.name_fr}
                      </p>
                      {item.sizes && item.sizes.length > 0 && (
                        <div className="mt-2 flex gap-1">
                          {item.sizes.map((s) => (
                            <button
                              key={s.label}
                              type="button"
                              onClick={() =>
                                setPosSizeMap((m) => ({ ...m, [item.id]: s.label }))
                              }
                              className={`flex-1 rounded-lg py-1 text-[11px] font-bold ${
                                activeSize === s.label
                                  ? 'bg-[#111111] text-white'
                                  : 'bg-[#F7F7F5] text-[#111111]'
                              }`}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#111111] px-2.5 py-1 text-xs font-bold text-white tabular-nums">
                        {price} DA
                      </span>
                      <button
                        type="button"
                        disabled={!item.is_available}
                        onClick={() => addPosItem(item)}
                        aria-label="Add"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D92323] text-white transition-transform active:scale-95 disabled:bg-[#EBEBE8] disabled:text-[#666663]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Ticket Panel */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#EBEBE8] bg-white p-4 shadow-xs lg:col-span-4">
            <div>
              <div className="flex items-center justify-between border-b border-[#EBEBE8] pb-3">
                <h2 className="font-display text-sm font-extrabold text-[#111111]">
                  {lang === 'ar' ? 'الطلب الحالي (تجريبي)' : 'Ticket Démo'}
                </h2>
                {posTicket.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPosTicket([])}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#666663] hover:text-[#D92323]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {lang === 'ar' ? 'مسح' : 'Vider'}
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-[#F7F7F5] p-1">
                {(
                  [
                    { id: 'takeaway', fr: 'Comptoir', ar: 'سفري', icon: ShoppingBag },
                    { id: 'dine_in', fr: 'Sur place', ar: 'طاولة', icon: Utensils },
                    { id: 'delivery', fr: 'Livraison', ar: 'توصيل', icon: Bike },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = posOrderType === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setPosOrderType(mode.id)}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold ${
                        active ? 'bg-[#111111] text-white' : 'text-[#666663]'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{lang === 'ar' ? mode.ar : mode.fr}</span>
                    </button>
                  );
                })}
              </div>

              {posOrderType === 'dine_in' && (
                <input
                  type="text"
                  inputMode="numeric"
                  value={posTable}
                  onChange={(e) => setPosTable(e.target.value)}
                  placeholder={lang === 'ar' ? 'رقم الطاولة' : 'N° de table'}
                  className="mt-2.5 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs font-bold text-[#111111]"
                />
              )}

              <div className="mt-4 space-y-2">
                {posTicket.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#666663]">
                    {lang === 'ar'
                      ? 'اضغط + على أي طبق لإضافته للطلب التجريبي.'
                      : 'Cliquez sur + pour ajouter des plats au ticket.'}
                  </p>
                ) : (
                  posTicket.map((line) => (
                    <div
                      key={line.key}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#EBEBE8] bg-[#F7F7F5]/60 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#111111]">
                          {lang === 'ar' ? line.item.name_ar : line.item.name_fr}
                          {line.size ? ` (${line.size})` : ''}
                        </p>
                        <p className="text-[11px] font-semibold text-[#666663] tabular-nums">
                          {line.unitPrice * line.qty} DA
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setPosTicket((prev) =>
                              prev
                                .map((l) =>
                                  l.key === line.key ? { ...l, qty: l.qty - 1 } : l
                                )
                                .filter((l) => l.qty > 0)
                            )
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#111111]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center text-xs font-extrabold tabular-nums">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPosTicket((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, qty: l.qty + 1 } : l
                              )
                            )
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#111111]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-4 border-t border-[#EBEBE8] pt-3">
              {posSuccessNum && (
                <div className="mb-2.5 flex items-center gap-1.5 rounded-xl border border-[#16A34A]/30 bg-[#F7F7F5] px-3 py-2 text-xs font-bold text-[#111111]">
                  <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                  <span>
                    {lang === 'ar'
                      ? `تم حفظ الطلب التجريبي ${posSuccessNum}`
                      : `Commande démo validée : ${posSuccessNum}`}
                  </span>
                </div>
              )}

              <div className="mb-3 flex items-center justify-between text-sm font-extrabold text-[#111111]">
                <span>{lang === 'ar' ? 'المجموع' : 'Total'}</span>
                <span className="tabular-nums">{posTotal} DA</span>
              </div>

              <button
                type="button"
                disabled={posTicket.length === 0}
                onClick={handleSubmitDemoPos}
                className="w-full rounded-full bg-[#111111] py-3 text-xs font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
              >
                {lang === 'ar'
                  ? 'تأكيد الطلب التجريبي'
                  : 'Valider la commande démo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Interactive Demo Menu & Stock */}
      {activeTab === 'menu' && (
        <div className="space-y-3">
          {menuItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBEBE8] bg-white px-4 py-3 shadow-xs"
            >
              <div>
                <p className="font-display text-sm font-extrabold text-[#111111]">
                  {lang === 'ar' ? item.name_ar : item.name_fr}
                </p>
                <p className="text-xs font-semibold text-[#666663] tabular-nums">
                  {item.price} DA
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMenuItems((prev) =>
                      prev.map((m) =>
                        m.id === item.id
                          ? { ...m, is_best_seller: !m.is_best_seller }
                          : m
                      )
                    )
                  }
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${
                    item.is_best_seller
                      ? 'bg-[#111111] text-white'
                      : 'border border-[#EBEBE8] bg-[#F7F7F5] text-[#666663]'
                  }`}
                >
                  <Star className="h-3.5 w-3.5" />
                  <span>{lang === 'ar' ? 'الأكثر طلباً' : 'Best Seller'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setMenuItems((prev) =>
                      prev.map((m) =>
                        m.id === item.id
                          ? { ...m, is_available: !m.is_available }
                          : m
                      )
                    )
                  }
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                    item.is_available
                      ? 'bg-[#16A34A]/15 text-[#16A34A]'
                      : 'bg-[#D92323]/10 text-[#D92323]'
                  }`}
                >
                  {item.is_available
                    ? lang === 'ar'
                      ? 'متوفر'
                      : 'Disponible'
                    : lang === 'ar'
                      ? 'نفد اليوم'
                      : 'Épuisé'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 4: Live In-Memory Demo Stats */}
      {activeTab === 'stats' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
              <p className="text-xs font-bold text-[#666663]">
                {lang === 'ar' ? 'إجمالي المبيعات (اليوم)' : 'Chiffre d’affaires (Aujourd’hui)'}
              </p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#111111] tabular-nums">
                {demoStats.revenue.toLocaleString('fr-FR')} DA
              </p>
            </div>
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
              <p className="text-xs font-bold text-[#666663]">
                {lang === 'ar' ? 'الطلبات المقبولة' : 'Commandes acceptées'}
              </p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#111111] tabular-nums">
                {demoStats.validCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
              <p className="text-xs font-bold text-[#666663]">
                {lang === 'ar' ? 'متوسط الطلب' : 'Panier moyen'}
              </p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#111111] tabular-nums">
                {demoStats.avgBasket.toLocaleString('fr-FR')} DA
              </p>
            </div>
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
              <p className="text-xs font-bold text-[#666663]">
                {lang === 'ar' ? 'الطلبات المرفوضة' : 'Commandes refusées'}
              </p>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#D92323] tabular-nums">
                {demoStats.rejectedCount}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
            <h3 className="font-display text-sm font-extrabold text-[#111111]">
              {lang === 'ar' ? 'الأكثر مبيعاً (تجريبي)' : 'Top Ventes (Démo)'}
            </h3>
            <div className="mt-3 space-y-2.5">
              {demoStats.topDishes.length === 0 ? (
                <p className="text-xs text-[#666663]">
                  {lang === 'ar'
                    ? 'اقبل طلباً في قسم الطلبات أو أنشئ طلباً في الكاشير لرؤية الإحصائيات تتحدث لحظياً.'
                    : 'Acceptez une commande ou créez un ticket POS pour voir les statistiques évoluer en direct.'}
                </p>
              ) : (
                demoStats.topDishes.slice(0, 6).map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between border-b border-[#EBEBE8] pb-2 text-xs last:border-b-0 last:pb-0"
                  >
                    <span className="font-bold text-[#111111]">
                      {lang === 'ar' ? item.nameAr : item.nameFr}
                    </span>
                    <span className="font-extrabold text-[#111111] tabular-nums">
                      {item.qty}× · {item.revenue.toLocaleString('fr-FR')} DA
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Demo Settings & QR Generator */}
      {activeTab === 'settings' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
            <h2 className="font-display text-base font-extrabold text-[#111111]">
              {lang === 'ar' ? 'إعدادات الطابعة (تجريبي)' : 'Impression thermique (Démo)'}
            </h2>
            <div className="mt-3 inline-grid grid-cols-2 gap-1 rounded-xl bg-[#F7F7F5] p-1">
              {(['80mm', '58mm'] as PrinterWidth[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() =>
                    setSettings((s) => ({ ...s, printer_width: w }))
                  }
                  className={`rounded-lg px-5 py-2 text-xs font-bold ${
                    settings.printer_width === w
                      ? 'bg-[#111111] text-white'
                      : 'text-[#666663]'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </section>

          <AdminQrGenerator lang={lang} />
        </div>
      )}
    </AdminLayout>
  );
}

export default DemoAdminApp;
