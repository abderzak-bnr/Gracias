import type {
  AdminCategory,
  AdminLanguage,
  AdminMenuItem,
  AdminOrder,
} from '../types/admin';

export type PeriodKey = 'today' | '7d' | '30d' | 'month' | 'custom';

export const VALID_REVENUE_STATUSES = new Set([
  'accepted',
  'preparing',
  'ready',
  'completed',
]);

export interface PeriodBounds {
  start: Date;
  end: Date;
  prevStart: Date;
  prevEnd: Date;
}

export interface TrendBucket {
  key: string;
  label: string;
  fullLabel: string;
  revenue: number;
  count: number;
}

export interface PeakHourBucket {
  hour: number;
  label: string;
  rangeLabel: string;
  count: number;
  revenue: number;
}

export interface BreakdownSlice {
  key: string;
  count: number;
  revenue: number;
  pct: number;
}

export interface DishPerformanceRow {
  key: string;
  nameFr: string;
  nameAr: string;
  qty: number;
  revenue: number;
}

export interface CategoryPerformanceRow {
  id: string;
  nameFr: string;
  nameAr: string;
  qty: number;
  revenue: number;
  pct: number;
}

export interface UpsellPerformanceRow {
  key: string;
  nameFr: string;
  nameAr: string;
  role: 'inside' | 'side';
  qty: number;
  revenue: number;
}

export interface StatsAnalyticsResult {
  currentValidOrders: AdminOrder[];
  currentRejectedOrders: AdminOrder[];
  revenue: number;
  foodRevenue: number;
  deliveryRevenue: number;
  validCount: number;
  avgBasket: number;
  rejectedCount: number;
  rejectionRate: number;
  topRejectionReason: string | null;
  revGrowth: number | null;
  ordersGrowth: number | null;
  basketGrowth: number | null;
  trendBuckets: TrendBucket[];
  peakHours: PeakHourBucket[];
  peakHourBucket: PeakHourBucket | null;
  channels: {
    pos: BreakdownSlice;
    web: BreakdownSlice;
  };
  fulfillments: {
    dine_in: BreakdownSlice;
    takeaway: BreakdownSlice;
    delivery: BreakdownSlice;
  };
  topDishes: DishPerformanceRow[];
  slowDishes: DishPerformanceRow[];
  categoryBreakdown: CategoryPerformanceRow[];
  upsellOrderRate: number;
  upsellRevenue: number;
  topUpsells: UpsellPerformanceRow[];
}

export function getPeriodBounds(
  period: PeriodKey,
  customStart: string,
  customEnd: string
): PeriodBounds {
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

export function calcDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function formatResetBaselineParts(iso: string): {
  dateStr: string;
  timeStr: string;
} {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { dateStr: iso, timeStr: '' };
  }
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return {
    dateStr: `${dd}/${mm}/${yyyy}`,
    timeStr: `${hh}:${min}`,
  };
}

function toLocalDateKey(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatHourShort(hour: number, lang: AdminLanguage): string {
  const hh = String(hour).padStart(2, '0');
  return lang === 'ar' ? `${hh}:00` : `${hh}h`;
}

function formatHourRange(hour: number, lang: AdminLanguage): string {
  const next = (hour + 1) % 24;
  if (lang === 'ar') {
    return `${String(hour).padStart(2, '0')}:00–${String(next).padStart(2, '0')}:00`;
  }
  return `${String(hour).padStart(2, '0')}h–${String(next).padStart(2, '0')}h`;
}

export function buildSmoothAreaPaths(
  coords: Array<{ x: number; y: number }>,
  baselineY: number
): { linePath: string; areaPath: string } {
  if (coords.length === 0) {
    return { linePath: '', areaPath: '' };
  }
  if (coords.length === 1) {
    const p = coords[0];
    return {
      linePath: `M ${p.x.toFixed(2)} ${p.y.toFixed(2)}`,
      areaPath: `M ${p.x.toFixed(2)} ${baselineY.toFixed(2)} L ${p.x.toFixed(2)} ${p.y.toFixed(2)} L ${p.x.toFixed(2)} ${baselineY.toFixed(2)} Z`,
    };
  }

  let line = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const midX = (p0.x + p1.x) / 2;
    line += ` C ${midX.toFixed(2)} ${p0.y.toFixed(2)}, ${midX.toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }

  const first = coords[0];
  const last = coords[coords.length - 1];
  const area = `${line} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
  return { linePath: line, areaPath: area };
}

export function computeStatsAnalytics(params: {
  orders: AdminOrder[];
  menuItems: AdminMenuItem[];
  categories: AdminCategory[];
  bounds: PeriodBounds;
  period: PeriodKey;
  statsResetAt: string | null;
  lang: AdminLanguage;
}): StatsAnalyticsResult {
  const { orders, menuItems, categories, bounds, period, statsResetAt, lang } =
    params;

  const resetMs = statsResetAt ? new Date(statsResetAt).getTime() : null;
  const hasValidReset = resetMs !== null && !Number.isNaN(resetMs);

  const eligibleOrders = hasValidReset
    ? orders.filter((o) => new Date(o.created_at).getTime() >= resetMs!)
    : orders;

  const startMs = bounds.start.getTime();
  const endMs = bounds.end.getTime();
  const prevStartMs = bounds.prevStart.getTime();
  const prevEndMs = bounds.prevEnd.getTime();

  const currentOrders = eligibleOrders.filter((o) => {
    const t = new Date(o.created_at).getTime();
    return t >= startMs && t <= endMs;
  });

  const prevOrders = eligibleOrders.filter((o) => {
    const t = new Date(o.created_at).getTime();
    return t >= prevStartMs && t <= prevEndMs;
  });

  const currentValidOrders = currentOrders.filter((o) =>
    VALID_REVENUE_STATUSES.has(o.status)
  );
  const prevValidOrders = prevOrders.filter((o) =>
    VALID_REVENUE_STATUSES.has(o.status)
  );
  const currentRejectedOrders = currentOrders.filter(
    (o) => o.status === 'rejected'
  );

  const revenue = currentValidOrders.reduce((sum, o) => sum + Number(o.total), 0);
  const deliveryRevenue = currentValidOrders.reduce(
    (sum, o) => sum + Number(o.delivery_fee || 0),
    0
  );
  const foodRevenue = Math.max(0, revenue - deliveryRevenue);
  const validCount = currentValidOrders.length;
  const avgBasket = validCount > 0 ? Math.round(revenue / validCount) : 0;

  const prevRevenue = prevValidOrders.reduce(
    (sum, o) => sum + Number(o.total),
    0
  );
  const prevValidCount = prevValidOrders.length;
  const prevAvgBasket =
    prevValidCount > 0 ? Math.round(prevRevenue / prevValidCount) : 0;

  const rejectedCount = currentRejectedOrders.length;
  const totalDecisions = validCount + rejectedCount;
  const rejectionRate =
    totalDecisions > 0 ? Math.round((rejectedCount / totalDecisions) * 100) : 0;

  const reasonCounts = new Map<string, number>();
  for (const ord of currentRejectedOrders) {
    const reason = ord.rejection_reason?.trim();
    if (reason) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
    }
  }
  let topRejectionReason: string | null = null;
  let topReasonCount = 0;
  for (const [reason, count] of reasonCounts.entries()) {
    if (count > topReasonCount) {
      topReasonCount = count;
      topRejectionReason = reason;
    }
  }

  // Trend Buckets
  const trendBuckets: TrendBucket[] = [];
  if (period === 'today') {
    let minHour = 11;
    for (const ord of currentValidOrders) {
      const h = new Date(ord.created_at).getHours();
      if (h < minHour) minHour = h;
    }
    const hourMap = new Map<number, { revenue: number; count: number }>();
    for (let h = minHour; h <= 23; h++) {
      hourMap.set(h, { revenue: 0, count: 0 });
    }
    for (const ord of currentValidOrders) {
      const h = new Date(ord.created_at).getHours();
      const entry = hourMap.get(h);
      if (entry) {
        entry.revenue += Number(ord.total);
        entry.count += 1;
      }
    }
    for (const [h, data] of hourMap.entries()) {
      trendBuckets.push({
        key: String(h),
        label: formatHourShort(h, lang),
        fullLabel: formatHourRange(h, lang),
        revenue: data.revenue,
        count: data.count,
      });
    }
  } else {
    const dayMap = new Map<
      string,
      { label: string; fullLabel: string; revenue: number; count: number }
    >();
    const cursor = new Date(bounds.start);
    cursor.setHours(0, 0, 0, 0);
    const endDay = new Date(bounds.end);
    endDay.setHours(0, 0, 0, 0);

    let guard = 0;
    while (cursor <= endDay && guard < 366) {
      guard += 1;
      const key = toLocalDateKey(cursor);
      const dd = String(cursor.getDate()).padStart(2, '0');
      const mm = String(cursor.getMonth() + 1).padStart(2, '0');
      dayMap.set(key, {
        label: `${dd}/${mm}`,
        fullLabel: `${dd}/${mm}/${cursor.getFullYear()}`,
        revenue: 0,
        count: 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const ord of currentValidOrders) {
      const key = toLocalDateKey(new Date(ord.created_at));
      const entry = dayMap.get(key);
      if (entry) {
        entry.revenue += Number(ord.total);
        entry.count += 1;
      }
    }

    for (const [key, data] of dayMap.entries()) {
      trendBuckets.push({
        key,
        label: data.label,
        fullLabel: data.fullLabel,
        revenue: data.revenue,
        count: data.count,
      });
    }
  }

  // Peak Hours (operating window 11..23, 0, 1 + dynamic inclusion if orders exist in 2..10)
  const hourAgg = new Map<number, { count: number; revenue: number }>();
  for (let h = 0; h < 24; h++) {
    hourAgg.set(h, { count: 0, revenue: 0 });
  }
  for (const ord of currentValidOrders) {
    const h = new Date(ord.created_at).getHours();
    const cur = hourAgg.get(h)!;
    cur.count += 1;
    cur.revenue += Number(ord.total);
  }

  const baseWindow = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1];
  const offWindowHours: number[] = [];
  for (let h = 2; h <= 10; h++) {
    if ((hourAgg.get(h)?.count ?? 0) > 0) {
      offWindowHours.push(h);
    }
  }
  const orderedHours = [...offWindowHours, ...baseWindow];
  const peakHours: PeakHourBucket[] = orderedHours.map((h) => {
    const data = hourAgg.get(h)!;
    return {
      hour: h,
      label: formatHourShort(h, lang),
      rangeLabel: formatHourRange(h, lang),
      count: data.count,
      revenue: data.revenue,
    };
  });

  let peakHourBucket: PeakHourBucket | null = null;
  for (const b of peakHours) {
    if (b.count === 0) continue;
    if (
      !peakHourBucket ||
      b.count > peakHourBucket.count ||
      (b.count === peakHourBucket.count && b.revenue > peakHourBucket.revenue)
    ) {
      peakHourBucket = b;
    }
  }

  // Channels & Fulfillment Breakdown
  let posCount = 0;
  let posRev = 0;
  let webCount = 0;
  let webRev = 0;
  let dineCount = 0;
  let dineRev = 0;
  let takeawayCount = 0;
  let takeawayRev = 0;
  let deliveryCount = 0;
  let deliveryRev = 0;

  for (const ord of currentValidOrders) {
    const ordTotal = Number(ord.total);
    if (ord.source === 'pos') {
      posCount += 1;
      posRev += ordTotal;
    } else {
      webCount += 1;
      webRev += ordTotal;
    }

    if (ord.order_type === 'dine_in') {
      dineCount += 1;
      dineRev += ordTotal;
    } else if (ord.order_type === 'delivery') {
      deliveryCount += 1;
      deliveryRev += ordTotal;
    } else {
      takeawayCount += 1;
      takeawayRev += ordTotal;
    }
  }

  const pctOf = (part: number) =>
    validCount > 0 ? Math.round((part / validCount) * 100) : 0;

  // Menu Item & Category Lookup
  const menuById = new Map<string, AdminMenuItem>();
  const menuByName = new Map<string, AdminMenuItem>();
  for (const m of menuItems) {
    menuById.set(m.id, m);
    menuByName.set(m.name_fr.trim().toLowerCase(), m);
    if (m.name_ar) menuByName.set(m.name_ar.trim().toLowerCase(), m);
  }
  const categoryById = new Map<string, AdminCategory>();
  for (const c of categories) {
    categoryById.set(c.id, c);
  }

  // Dish, Category, and Upsell Aggregation
  const dishStatsMap = new Map<string, DishPerformanceRow>();
  const categoryStatsMap = new Map<
    string,
    { id: string; nameFr: string; nameAr: string; qty: number; revenue: number }
  >();
  const upsellMap = new Map<string, UpsellPerformanceRow>();

  let upsellOrderCount = 0;
  let upsellRevenue = 0;

  for (const ord of currentValidOrders) {
    let orderHasUpsell = false;

    for (const line of ord.items ?? []) {
      const matchedMenu =
        menuById.get(line.item_id) ??
        menuByName.get(line.name_fr.trim().toLowerCase());
      const qty = Math.max(1, Number(line.qty) || 1);
      const lineTotal = Number(line.line_total) || 0;

      const isInsideOnly = Boolean(
        matchedMenu?.is_supplement && !matchedMenu?.is_side
      );
      const isSide = Boolean(matchedMenu?.is_side);

      // Track main dishes & outside sides in dish rankings
      if (!isInsideOnly) {
        const dishKey = matchedMenu?.id ?? line.name_fr.trim().toLowerCase();
        const existingDish = dishStatsMap.get(dishKey);
        if (existingDish) {
          existingDish.qty += qty;
          existingDish.revenue += lineTotal;
        } else {
          dishStatsMap.set(dishKey, {
            key: dishKey,
            nameFr: matchedMenu?.name_fr ?? line.name_fr,
            nameAr: matchedMenu?.name_ar ?? (line.name_ar || line.name_fr),
            qty,
            revenue: lineTotal,
          });
        }
      }

      // Track category revenue
      const cat = matchedMenu?.category_id
        ? categoryById.get(matchedMenu.category_id)
        : undefined;
      const catKey = cat?.id ?? '__other__';
      const existingCat = categoryStatsMap.get(catKey);
      if (existingCat) {
        existingCat.qty += qty;
        existingCat.revenue += lineTotal;
      } else {
        categoryStatsMap.set(catKey, {
          id: catKey,
          nameFr: cat?.name_fr ?? 'Autres',
          nameAr: cat?.name_ar ?? 'أخرى',
          qty,
          revenue: lineTotal,
        });
      }

      // Track outside sides as upsells if purchased
      if (isSide) {
        orderHasUpsell = true;
        upsellRevenue += lineTotal;
        const sideKey = `side:${matchedMenu?.id ?? line.name_fr.trim().toLowerCase()}`;
        const existingUpsell = upsellMap.get(sideKey);
        if (existingUpsell) {
          existingUpsell.qty += qty;
          existingUpsell.revenue += lineTotal;
        } else {
          upsellMap.set(sideKey, {
            key: sideKey,
            nameFr: matchedMenu?.name_fr ?? line.name_fr,
            nameAr: matchedMenu?.name_ar ?? (line.name_ar || line.name_fr),
            role: 'side',
            qty,
            revenue: lineTotal,
          });
        }
      }

      // Track inside extras attached to this line
      if (Array.isArray(line.supplements) && line.supplements.length > 0) {
        orderHasUpsell = true;
        for (const sup of line.supplements) {
          const supPrice = Number(sup.price) || 0;
          const supLineRev = supPrice * qty;
          upsellRevenue += supLineRev;
          const supKey = `inside:${sup.id || sup.name_fr.trim().toLowerCase()}`;
          const existingSup = upsellMap.get(supKey);
          if (existingSup) {
            existingSup.qty += qty;
            existingSup.revenue += supLineRev;
          } else {
            upsellMap.set(supKey, {
              key: supKey,
              nameFr: sup.name_fr,
              nameAr: sup.name_ar || sup.name_fr,
              role: 'inside',
              qty,
              revenue: supLineRev,
            });
          }
        }
      }
    }

    if (orderHasUpsell) {
      upsellOrderCount += 1;
    }
  }

  const topDishes = Array.from(dishStatsMap.values())
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 10);

  // Active non-inside-supplement items with 0 or lowest sales
  const slowDishes: DishPerformanceRow[] = menuItems
    .filter((m) => m.is_available && !(m.is_supplement && !m.is_side))
    .map((m) => {
      const hit = dishStatsMap.get(m.id);
      return {
        key: m.id,
        nameFr: m.name_fr,
        nameAr: m.name_ar,
        qty: hit?.qty ?? 0,
        revenue: hit?.revenue ?? 0,
      };
    })
    .sort((a, b) => a.qty - b.qty || a.revenue - b.revenue)
    .slice(0, 12);

  const totalCatRev = Array.from(categoryStatsMap.values()).reduce(
    (s, c) => s + c.revenue,
    0
  );
  const categoryBreakdown: CategoryPerformanceRow[] = Array.from(
    categoryStatsMap.values()
  )
    .sort((a, b) => b.revenue - a.revenue)
    .map((c) => ({
      ...c,
      pct: totalCatRev > 0 ? Math.round((c.revenue / totalCatRev) * 100) : 0,
    }));

  const upsellOrderRate =
    validCount > 0 ? Math.round((upsellOrderCount / validCount) * 100) : 0;

  const topUpsells = Array.from(upsellMap.values())
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 5);

  return {
    currentValidOrders,
    currentRejectedOrders,
    revenue,
    foodRevenue,
    deliveryRevenue,
    validCount,
    avgBasket,
    rejectedCount,
    rejectionRate,
    topRejectionReason,
    revGrowth: calcDeltaPct(revenue, prevRevenue),
    ordersGrowth: calcDeltaPct(validCount, prevValidCount),
    basketGrowth: calcDeltaPct(avgBasket, prevAvgBasket),
    trendBuckets,
    peakHours,
    peakHourBucket,
    channels: {
      pos: { key: 'pos', count: posCount, revenue: posRev, pct: pctOf(posCount) },
      web: { key: 'web', count: webCount, revenue: webRev, pct: pctOf(webCount) },
    },
    fulfillments: {
      dine_in: {
        key: 'dine_in',
        count: dineCount,
        revenue: dineRev,
        pct: pctOf(dineCount),
      },
      takeaway: {
        key: 'takeaway',
        count: takeawayCount,
        revenue: takeawayRev,
        pct: pctOf(takeawayCount),
      },
      delivery: {
        key: 'delivery',
        count: deliveryCount,
        revenue: deliveryRev,
        pct: pctOf(deliveryCount),
      },
    },
    topDishes,
    slowDishes,
    categoryBreakdown,
    upsellOrderRate,
    upsellRevenue,
    topUpsells,
  };
}
