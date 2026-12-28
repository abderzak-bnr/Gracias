import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Download,
  Loader2,
  Receipt,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type {
  AdminLanguage,
  AdminMenuItem,
  AdminOrder,
} from '../../types/admin';

interface AdminStatsProps {
  lang: AdminLanguage;
}

type PeriodKey = 'today' | '7d' | '30d' | 'month' | 'custom';

const STATS_COPY = {
  periods: {
    today: { fr: 'Aujourd’hui', ar: 'اليوم' },
    '7d': { fr: '7 jours', ar: '7 أيام' },
    '30d': { fr: '30 jours', ar: '30 يوماً' },
    month: { fr: 'Ce mois', ar: 'هذا الشهر' },
    custom: { fr: 'Personnalisé', ar: 'مخصص' },
  },
  exportCsv: { fr: 'Exporter CSV', ar: 'تصدير تقرير' },
  kpis: {
    revenue: { fr: 'Chiffre d’affaires', ar: 'إجمالي المبيعات' },
    validOrders: {
      fr: 'Commandes validées',
      ar: 'الطلبات المقبولة والمكتملة',
    },
    avgBasket: { fr: 'Panier moyen', ar: 'متوسط قيمة الطلب' },
    rejected: { fr: 'Commandes refusées', ar: 'الطلبات المرفوضة' },
    vsPrev: { fr: 'vs période préc.', ar: 'مقارنة بالفترة السابقة' },
  },
  trendTitle: {
    fr: 'Évolution du chiffre d’affaires',
    ar: 'تطور المبيعات',
  },
  channelTitle: { fr: 'Canal de commande', ar: 'مصدر الطلبات' },
  fulfillmentTitle: { fr: 'Mode de service', ar: 'نوع الخدمة' },
  posLabel: { fr: 'Caisse POS', ar: 'الكاشير POS' },
  webLabel: { fr: 'Site Web / QR', ar: 'الموقع / QR' },
  dineIn: { fr: 'Sur place', ar: 'في المطعم' },
  delivery: { fr: 'Livraison', ar: 'توصيل' },
  takeaway: { fr: 'Comptoir', ar: 'سفري' },
  topDishesTitle: { fr: 'Top 10 des ventes', ar: 'الأطباق الأكثر مبيعاً' },
  zeroSalesToggle: {
    fr: 'Voir 0 ventes',
    ar: 'عرض غير المباعة (0)',
  },
  top10Toggle: { fr: 'Voir Top 10', ar: 'عرض أفضل 10' },
  noData: {
    fr: 'Aucune vente sur cette période.',
    ar: 'لا توجد مبيعات في هذه الفترة.',
  },
  qtySold: { fr: 'vendus', ar: 'مبيعات' },
} as const;

const VALID_REVENUE_STATUSES = new Set([
  'accepted',
  'preparing',
  'ready',
  'completed',
]);

function getPeriodBounds(
  period: PeriodKey,
  customStart: string,
  customEnd: string
): { start: Date; end: Date; prevStart: Date; prevEnd: Date } {
  const now = new Date();
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  let start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (period === '7d') {
    start.setDate(start.getDate() - 6);
  } else if (period === '30d') {
    start.setDate(start.getDate() - 29);
  } else if (period === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  } else if (period === 'custom' && customStart && customEnd) {
    const s = new Date(`${customStart}T00:00:00`);
    const e = new Date(`${customEnd}T23:59:59.999`);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime()) && s <= e) {
      start = s;
      end.setTime(e.getTime());
    }
  }

  const durationMs = Math.max(1, end.getTime() - start.getTime());
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs);

  return { start, end, prevStart, prevEnd };
}

function calcGrowthPct(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

export const AdminStats: React.FC<AdminStatsProps> = ({ lang }) => {
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [customStart, setCustomStart] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [menuItems, setMenuItems] = useState<AdminMenuItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(supabase));
  const [showZeroSales, setShowZeroSales] = useState(false);

  const bounds = useMemo(
    () => getPeriodBounds(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let isMounted = true;

    async function loadStatsData() {
      setIsLoading(true);
      try {
        const [ordersRes, menuRes] = await Promise.all([
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (client as any)
            .from('orders')
            .select('*')
            .gte('created_at', bounds.prevStart.toISOString())
            .lte('created_at', bounds.end.toISOString())
            .order('created_at', { ascending: false }),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (client as any)
            .from('menu_items')
            .select('*')
            .eq('is_supplement', false),
        ]);

        if (!isMounted) return;
        if (!ordersRes.error && Array.isArray(ordersRes.data)) {
          setOrders(ordersRes.data as AdminOrder[]);
        }
        if (!menuRes.error && Array.isArray(menuRes.data)) {
          setMenuItems(menuRes.data as AdminMenuItem[]);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadStatsData();
    return () => {
      isMounted = false;
    };
  }, [bounds]);

  const analytics = useMemo(() => {
    const startMs = bounds.start.getTime();
    const endMs = bounds.end.getTime();
    const prevStartMs = bounds.prevStart.getTime();
    const prevEndMs = bounds.prevEnd.getTime();

    const currentOrders = orders.filter((o) => {
      const t = new Date(o.created_at).getTime();
      return t >= startMs && t <= endMs;
    });

    const prevOrders = orders.filter((o) => {
      const t = new Date(o.created_at).getTime();
      return t >= prevStartMs && t <= prevEndMs;
    });

    const validCurrent = currentOrders.filter((o) =>
      VALID_REVENUE_STATUSES.has(o.status)
    );
    const validPrev = prevOrders.filter((o) =>
      VALID_REVENUE_STATUSES.has(o.status)
    );
    const rejectedCurrent = currentOrders.filter(
      (o) => o.status === 'rejected'
    );

    const revenue = validCurrent.reduce((sum, o) => sum + Number(o.total), 0);
    const prevRevenue = validPrev.reduce((sum, o) => sum + Number(o.total), 0);
    const avgBasket =
      validCurrent.length > 0 ? Math.round(revenue / validCurrent.length) : 0;
    const rejectedPct =
      currentOrders.length > 0
        ? Math.round((rejectedCurrent.length / currentOrders.length) * 100)
        : 0;

    // Channel Split
    const posRevenue = validCurrent
      .filter((o) => o.source === 'pos')
      .reduce((s, o) => s + Number(o.total), 0);
    const webRevenue = revenue - posRevenue;

    // Fulfillment Split
    const dineInRev = validCurrent
      .filter((o) => o.order_type === 'dine_in')
      .reduce((s, o) => s + Number(o.total), 0);
    const deliveryRev = validCurrent
      .filter((o) => o.order_type === 'delivery')
      .reduce((s, o) => s + Number(o.total), 0);
    const takeawayRev = revenue - dineInRev - deliveryRev;

    // Time Trend Bars (hourly for today, daily otherwise)
    const buckets = new Map<string, number>();
    if (period === 'today') {
      for (let h = 10; h <= 23; h++) {
        buckets.set(`${String(h).padStart(2, '0')}h`, 0);
      }
      for (const o of validCurrent) {
        const h = new Date(o.created_at).getHours();
        const key = `${String(h).padStart(2, '0')}h`;
        buckets.set(key, (buckets.get(key) ?? 0) + Number(o.total));
      }
    } else {
      const cursor = new Date(bounds.start);
      while (cursor <= bounds.end) {
        const key = cursor.toLocaleDateString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
        });
        buckets.set(key, 0);
        cursor.setDate(cursor.getDate() + 1);
      }
      for (const o of validCurrent) {
        const key = new Date(o.created_at).toLocaleDateString('fr-FR', {
          day: '2-digit',
          month: '2-digit',
        });
        buckets.set(key, (buckets.get(key) ?? 0) + Number(o.total));
      }
    }

    const trendBars = Array.from(buckets.entries()).map(([label, value]) => ({
      label,
      value,
    }));
    const maxTrendValue = Math.max(1, ...trendBars.map((b) => b.value));

    // Top Dishes Aggregation
    const dishMap = new Map<
      string,
      { id: string; nameFr: string; nameAr: string; qty: number; rev: number }
    >();
    for (const o of validCurrent) {
      for (const item of o.items ?? []) {
        const prev = dishMap.get(item.item_id);
        if (prev) {
          prev.qty += item.qty;
          prev.rev += item.line_total;
        } else {
          dishMap.set(item.item_id, {
            id: item.item_id,
            nameFr: item.name_fr,
            nameAr: item.name_ar,
            qty: item.qty,
            rev: item.line_total,
          });
        }
      }
    }

    const topDishes = Array.from(dishMap.values())
      .sort((a, b) => b.qty - a.qty || b.rev - a.rev)
      .slice(0, 10);

    const zeroSaleDishes = menuItems
      .filter((m) => !dishMap.has(m.id))
      .map((m) => ({
        id: m.id,
        nameFr: m.name_fr,
        nameAr: m.name_ar,
        qty: 0,
        rev: 0,
      }));

    return {
      currentOrders,
      validCurrent,
      revenue,
      revenueGrowth: calcGrowthPct(revenue, prevRevenue),
      validCount: validCurrent.length,
      countGrowth: calcGrowthPct(validCurrent.length, validPrev.length),
      avgBasket,
      rejectedCount: rejectedCurrent.length,
      rejectedPct,
      posRevenue,
      webRevenue,
      dineInRev,
      deliveryRev,
      takeawayRev,
      trendBars,
      maxTrendValue,
      topDishes,
      zeroSaleDishes,
    };
  }, [orders, menuItems, bounds, period]);

  const handleExportCsv = () => {
    const header = [
      'Order Number',
      'Date',
      'Source',
      'Type',
      'Status',
      'Subtotal (DA)',
      'Delivery Fee (DA)',
      'Total (DA)',
    ];

    const rows = analytics.currentOrders.map((o) => [
      o.order_number,
      new Date(o.created_at).toLocaleString('fr-FR'),
      o.source,
      o.order_type,
      o.status,
      String(o.subtotal),
      String(o.delivery_fee),
      String(o.total),
    ]);

    const csvContent =
      '\uFEFF' +
      [header, ...rows]
        .map((r) =>
          r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
        )
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gracias-stats-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const displayedDishes = showZeroSales
    ? analytics.zeroSaleDishes
    : analytics.topDishes;
  const maxDishQty = Math.max(1, ...analytics.topDishes.map((d) => d.qty));

  return (
    <div className="space-y-5">
      {/* Period Switcher & CSV Export */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-full border border-[#EBEBE8] bg-white p-1">
          {(['today', '7d', '30d', 'month', 'custom'] as PeriodKey[]).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  period === key
                    ? 'bg-[#111111] text-white'
                    : 'text-[#666663] hover:text-[#111111]'
                }`}
              >
                {STATS_COPY.periods[key][lang]}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#111111] px-4 py-2 text-xs font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{STATS_COPY.exportCsv[lang]}</span>
        </button>
      </div>

      {/* Custom Date Range */}
      {period === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#EBEBE8] bg-white p-3.5">
          <input
            type="date"
            dir="ltr"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-1.5 text-xs font-bold text-[#111111]"
          />
          <span className="text-xs font-bold text-[#666663]">→</span>
          <input
            type="date"
            dir="ltr"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-1.5 text-xs font-bold text-[#111111]"
          />
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#EBEBE8] bg-white p-12">
          <Loader2 className="h-6 w-6 animate-spin text-[#111111]" />
        </div>
      ) : (
        <>
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Revenue */}
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-4 shadow-[0_1px_4px_rgba(17,17,17,0.03)]">
              <div className="flex items-center justify-between text-xs font-bold text-[#666663]">
                <span>{STATS_COPY.kpis.revenue[lang]}</span>
                <TrendingUp className="h-4 w-4 text-[#111111]" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#111111]">
                {analytics.revenue} DA
              </p>
              {analytics.revenueGrowth !== null && (
                <p
                  className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    analytics.revenueGrowth >= 0
                      ? 'bg-[#F7F7F5] text-[#111111]'
                      : 'bg-[#D92323]/10 text-[#D92323]'
                  }`}
                >
                  {analytics.revenueGrowth >= 0 ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  {analytics.revenueGrowth >= 0 ? '+' : ''}
                  {analytics.revenueGrowth}% {STATS_COPY.kpis.vsPrev[lang]}
                </p>
              )}
            </div>

            {/* Validated Orders */}
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-4 shadow-[0_1px_4px_rgba(17,17,17,0.03)]">
              <div className="flex items-center justify-between text-xs font-bold text-[#666663]">
                <span>{STATS_COPY.kpis.validOrders[lang]}</span>
                <ShoppingBag className="h-4 w-4 text-[#111111]" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#111111]">
                {analytics.validCount}
              </p>
              {analytics.countGrowth !== null && (
                <p
                  className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    analytics.countGrowth >= 0
                      ? 'bg-[#F7F7F5] text-[#111111]'
                      : 'bg-[#D92323]/10 text-[#D92323]'
                  }`}
                >
                  {analytics.countGrowth >= 0 ? '+' : ''}
                  {analytics.countGrowth}% {STATS_COPY.kpis.vsPrev[lang]}
                </p>
              )}
            </div>

            {/* Average Basket */}
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-4 shadow-[0_1px_4px_rgba(17,17,17,0.03)]">
              <div className="flex items-center justify-between text-xs font-bold text-[#666663]">
                <span>{STATS_COPY.kpis.avgBasket[lang]}</span>
                <Receipt className="h-4 w-4 text-[#111111]" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#111111]">
                {analytics.avgBasket} DA
              </p>
            </div>

            {/* Rejected Orders */}
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-4 shadow-[0_1px_4px_rgba(17,17,17,0.03)]">
              <div className="flex items-center justify-between text-xs font-bold text-[#666663]">
                <span>{STATS_COPY.kpis.rejected[lang]}</span>
                <Ban className="h-4 w-4 text-[#D92323]" />
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-[#111111]">
                {analytics.rejectedCount}
              </p>
              <p className="mt-1.5 inline-flex rounded-full bg-[#D92323]/10 px-2 py-0.5 text-[11px] font-bold text-[#D92323]">
                {analytics.rejectedPct}%
              </p>
            </div>
          </div>

          {/* Revenue Trend Chart + Channel/Fulfillment Splits */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Trend Bars (2 cols) */}
            <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5 lg:col-span-2">
              <h2 className="font-display text-sm font-extrabold text-[#111111]">
                {STATS_COPY.trendTitle[lang]}
              </h2>
              <div className="no-scrollbar mt-4 flex h-44 items-end gap-2 overflow-x-auto pb-1">
                {analytics.trendBars.map((bar) => {
                  const pct = Math.round(
                    (bar.value / analytics.maxTrendValue) * 100
                  );
                  return (
                    <div
                      key={bar.label}
                      className="flex min-w-[28px] flex-1 flex-col items-center justify-end gap-1.5"
                    >
                      <div className="relative flex h-32 w-full items-end justify-center rounded-lg bg-[#F7F7F5]">
                        <div
                          title={`${bar.label}: ${bar.value} DA`}
                          style={{ height: `${Math.max(bar.value > 0 ? 6 : 0, pct)}%` }}
                          className="w-full rounded-lg bg-[#111111] transition-all duration-300"
                        />
                      </div>
                      <span className="text-[10px] font-bold text-[#666663]">
                        {bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Channel & Fulfillment Splits */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
                <h2 className="font-display text-sm font-extrabold text-[#111111]">
                  {STATS_COPY.channelTitle[lang]}
                </h2>
                <div className="mt-3 space-y-2.5">
                  {[
                    {
                      label: STATS_COPY.posLabel[lang],
                      val: analytics.posRevenue,
                    },
                    {
                      label: STATS_COPY.webLabel[lang],
                      val: analytics.webRevenue,
                    },
                  ].map((row) => {
                    const pct =
                      analytics.revenue > 0
                        ? Math.round((row.val / analytics.revenue) * 100)
                        : 0;
                    return (
                      <div key={row.label}>
                        <div className="flex justify-between text-xs font-bold">
                          <span>{row.label}</span>
                          <span>
                            {row.val} DA ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#111111]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
                <h2 className="font-display text-sm font-extrabold text-[#111111]">
                  {STATS_COPY.fulfillmentTitle[lang]}
                </h2>
                <div className="mt-3 space-y-2.5">
                  {[
                    {
                      label: STATS_COPY.dineIn[lang],
                      val: analytics.dineInRev,
                    },
                    {
                      label: STATS_COPY.delivery[lang],
                      val: analytics.deliveryRev,
                    },
                    {
                      label: STATS_COPY.takeaway[lang],
                      val: analytics.takeawayRev,
                    },
                  ].map((row) => {
                    const pct =
                      analytics.revenue > 0
                        ? Math.round((row.val / analytics.revenue) * 100)
                        : 0;
                    return (
                      <div key={row.label}>
                        <div className="flex justify-between text-xs font-bold">
                          <span>{row.label}</span>
                          <span>
                            {row.val} DA ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#111111]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Top & Zero-Sale Dishes Table */}
          <div className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-extrabold text-[#111111]">
                {STATS_COPY.topDishesTitle[lang]}
              </h2>
              <button
                type="button"
                onClick={() => setShowZeroSales((prev) => !prev)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                  showZeroSales
                    ? 'border-[#D92323]/30 bg-[#D92323]/10 text-[#D92323]'
                    : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#111111]'
                }`}
              >
                {showZeroSales
                  ? STATS_COPY.top10Toggle[lang]
                  : `${STATS_COPY.zeroSalesToggle[lang]} (${analytics.zeroSaleDishes.length})`}
              </button>
            </div>

            {displayedDishes.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#666663]">
                {STATS_COPY.noData[lang]}
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {displayedDishes.map((dish, idx) => {
                  const pct = showZeroSales
                    ? 0
                    : Math.round((dish.qty / maxDishQty) * 100);
                  return (
                    <div
                      key={dish.id}
                      className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5]/60 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="text-[#111111]">
                          {!showZeroSales && (
                            <span className="me-2 text-[#D92323]">
                              #{idx + 1}
                            </span>
                          )}
                          {lang === 'ar' && dish.nameAr
                            ? dish.nameAr
                            : dish.nameFr}
                        </span>
                        <span className="shrink-0 font-mono text-[#111111]">
                          {dish.qty} {STATS_COPY.qtySold[lang]} · {dish.rev} DA
                        </span>
                      </div>
                      {!showZeroSales && (
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full rounded-full bg-[#111111]"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
