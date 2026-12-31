import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Receipt,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { SUPABASE_TIMEOUT_MS, withTimeout } from '../../lib/localPosStorage';
import {
  LOCAL_MENU_EVENT,
  LOCAL_ORDERS_EVENT,
  LOCAL_SETTINGS_EVENT,
  POS_STORAGE_HYDRATED_EVENT,
  enqueueOfflineMutation,
  isLocalOnlyMode,
  loadLocalOrders,
  loadLocalPosSettings,
  loadOfflineMenuCache,
  mergeCloudOrdersIntoLocal,
  saveOfflineMenuCache,
  updateOfflineStoreSettingsCache,
} from '../../lib/offlinePOS';
import { syncOfflineOrdersQueue } from '../../lib/offlineSync';
import {
  buildSmoothAreaPaths,
  computeStatsAnalytics,
  formatResetBaselineParts,
  getPeriodBounds,
  type PeriodKey,
} from '../../lib/statsHelpers';
import { supabase } from '../../lib/supabase';
import type {
  AdminCategory,
  AdminLanguage,
  AdminMenuItem,
  AdminOrder,
} from '../../types/admin';

interface AdminStatsProps {
  lang: AdminLanguage;
}

type TrendMetric = 'revenue' | 'count';
type MenuPerfTab = 'top' | 'slow' | 'categories';

const STATS_COPY = {
  periods: {
    today: { fr: 'Aujourd’hui', ar: 'اليوم' },
    '7d': { fr: '7j', ar: '7 أيام' },
    '30d': { fr: '30j', ar: '30 يوماً' },
    month: { fr: 'Ce mois', ar: 'هذا الشهر' },
    custom: { fr: 'Personnalisé', ar: 'مخصّص' },
  },
  exportCsv: { fr: 'Exporter CSV', ar: 'تصدير CSV' },
  activeSincePrefix: { fr: 'Compteurs actifs depuis le', ar: 'الإحصائيات منذ' },
  activeSinceAt: { fr: 'à', ar: 'الساعة' },
  kpis: {
    revenue: { fr: 'Chiffre d’affaires', ar: 'إجمالي المبيعات' },
    validOrders: { fr: 'Commandes acceptées', ar: 'الطلبات المقبولة' },
    avgBasket: { fr: 'Panier moyen', ar: 'متوسط الطلب' },
    rejected: { fr: 'Commandes refusées', ar: 'الطلبات المرفوضة' },
    deliverySharePrefix: { fr: 'dont', ar: 'منها' },
    deliveryShareSuffix: { fr: 'DA livraison', ar: 'دج توصيل' },
    topReasonPrefix: { fr: 'Motif #1 :', ar: 'السبب الأول:' },
  },
  trendTitle: { fr: 'Évolution des ventes', ar: 'تطوّر المبيعات' },
  metricRevenue: { fr: 'Revenu (DA)', ar: 'المبيعات' },
  metricOrders: { fr: 'Commandes', ar: 'الطلبات' },
  noTrendData: {
    fr: 'Aucune vente sur cette période.',
    ar: 'لا توجد مبيعات في هذه الفترة.',
  },
  peakHoursTitle: { fr: 'Heures de pointe', ar: 'ساعات الذروة' },
  peakBadgePrefix: { fr: 'Pic :', ar: 'الذروة:' },
  ordersShort: { fr: 'cmd', ar: 'طلب' },
  channelsServiceTitle: {
    fr: 'Canaux & Modes de service',
    ar: 'القنوات ونوع الطلب',
  },
  byChannel: { fr: 'Par canal', ar: 'حسب القناة' },
  byService: { fr: 'Par service', ar: 'حسب الخدمة' },
  posLabel: { fr: 'Caisse (POS)', ar: 'الكاشير' },
  webLabel: { fr: 'Menu Web (QR)', ar: 'الموقع' },
  dineIn: { fr: 'Sur place', ar: 'في المطعم' },
  takeaway: { fr: 'Comptoir', ar: 'سفري' },
  delivery: { fr: 'Livraison', ar: 'توصيل' },
  menuPerfTitle: { fr: 'Performance du Menu', ar: 'أداء القائمة' },
  tabTop10: { fr: 'Top 10 Ventes', ar: 'الأكثر مبيعاً' },
  tabSlow: { fr: 'À surveiller (0 vente)', ar: 'الأقل مبيعاً' },
  tabCategories: { fr: 'Par catégorie', ar: 'حسب القسم' },
  qtySold: { fr: 'vendus', ar: 'مبيعات' },
  upsellTitle: { fr: 'Impact des Suppléments', ar: 'أثر الإضافات' },
  upsellRateLabel: { fr: 'Taux d’ajout', ar: 'نسبة الإضافات' },
  upsellRevLabel: { fr: 'Revenu extras', ar: 'مبيعات الإضافات' },
  topUpsellsSubtitle: {
    fr: 'Top 5 Extras & Accompagnements',
    ar: 'أكثر الإضافات طلباً',
  },
  tagInside: { fr: 'Dedans', ar: 'داخلي' },
  tagSide: { fr: 'Externe', ar: 'خارجي' },
  noUpsellData: {
    fr: 'Aucun supplément vendu sur cette période.',
    ar: 'لا توجد إضافات مباعة في هذه الفترة.',
  },
  countersFooter: { fr: 'Gestion des compteurs', ar: 'إدارة العدادات' },
  resetBtn: { fr: 'Réinitialiser les stats', ar: 'تصفير الإحصائيات' },
  resetModalTitle: {
    fr: 'Remettre les statistiques à zéro ?',
    ar: 'هل تريد تصفير الإحصائيات؟',
  },
  resetModalBody: {
    fr: "Toutes les courbes et compteurs de cette page repartiront de zéro à partir de maintenant. L'historique des commandes dans l'onglet Commandes ne sera PAS supprimé.",
    ar: 'ستعود جميع الأرقام والمنحنيات في هذه الصفحة إلى الصفر بدءاً من الآن لبدء فترة دراسة جديدة. لن يتم حذف سجل الطلبات في قسم الطلبات.',
  },
  resetConfirmCheck: {
    fr: 'Je confirme vouloir repartir de zéro pour mes statistiques',
    ar: 'أؤكد رغبتي في تصفير جميع الإحصائيات والبدء من جديد',
  },
  cancel: { fr: 'Annuler', ar: 'إلغاء' },
  confirmReset: { fr: 'Confirmer le zéro', ar: 'تأكيد التصفير' },
  resetSuccess: {
    fr: 'Compteurs statistiques réinitialisés à zéro.',
    ar: 'تم تصفير الإحصائيات بنجاح.',
  },
  resetError: {
    fr: 'Impossible de réinitialiser les statistiques.',
    ar: 'تعذر تصفير الإحصائيات.',
  },
  offlineRequired: {
    fr: 'Connexion requise pour cette action.',
    ar: 'هذه العملية تتطلب اتصالاً بالإنترنت.',
  },
} as const;

function formatCurrency(val: number): string {
  return val.toLocaleString('fr-FR');
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) {
    return (
      <span className="inline-flex items-center rounded-full bg-[#F7F7F5] px-2 py-0.5 text-[11px] font-bold text-[#666663] tabular-nums">
        —
      </span>
    );
  }
  const positive = delta >= 0;
  return (
    <span
      dir="ltr"
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
        positive
          ? 'bg-[#16A34A]/10 text-[#16A34A]'
          : 'bg-[#D92323]/10 text-[#D92323]'
      }`}
    >
      {positive ? (
        <TrendingUp className="h-3 w-3" />
      ) : (
        <TrendingDown className="h-3 w-3" />
      )}
      {positive ? `+${delta}%` : `${delta}%`}
    </span>
  );
}

export const AdminStats: React.FC<AdminStatsProps> = ({ lang }) => {
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [customStart, setCustomStart] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const [orders, setOrders] = useState<AdminOrder[]>(() => loadLocalOrders());
  const [menuItems, setMenuItems] = useState<AdminMenuItem[]>(
    () => loadOfflineMenuCache()?.menuItems ?? []
  );
  const [categories, setCategories] = useState<AdminCategory[]>(
    () => loadOfflineMenuCache()?.categories ?? []
  );
  const [statsResetAt, setStatsResetAt] = useState<string | null>(
    () => loadLocalPosSettings().storeSettings.stats_reset_at ?? null
  );
  const [localOnly, setLocalOnly] = useState<boolean>(() => isLocalOnlyMode());
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!supabase || isLocalOnlyMode()) return false;
    return loadLocalOrders().length === 0;
  });

  const [trendMetric, setTrendMetric] = useState<TrendMetric>('revenue');
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);
  const [hoveredHourIdx, setHoveredHourIdx] = useState<number | null>(null);
  const [menuTab, setMenuTab] = useState<MenuPerfTab>('top');

  // Safe Double-Confirmation Reset Modal
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isResetChecked, setIsResetChecked] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const bounds = useMemo(
    () => getPeriodBounds(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  // Stay in sync with local disk hydration, POS orders, menu edits, and settings
  useEffect(() => {
    const syncLocal = () => {
      setOrders(loadLocalOrders());
      const cached = loadOfflineMenuCache();
      if (cached) {
        setMenuItems(cached.menuItems);
        setCategories(cached.categories);
      }
      const settings = loadLocalPosSettings();
      setStatsResetAt(settings.storeSettings.stats_reset_at ?? null);
      setLocalOnly(settings.localOnlyMode);
      setIsLoading(false);
    };
    window.addEventListener(LOCAL_ORDERS_EVENT, syncLocal);
    window.addEventListener(LOCAL_MENU_EVENT, syncLocal);
    window.addEventListener(LOCAL_SETTINGS_EVENT, syncLocal);
    window.addEventListener(POS_STORAGE_HYDRATED_EVENT, syncLocal);
    return () => {
      window.removeEventListener(LOCAL_ORDERS_EVENT, syncLocal);
      window.removeEventListener(LOCAL_MENU_EVENT, syncLocal);
      window.removeEventListener(LOCAL_SETTINGS_EVENT, syncLocal);
      window.removeEventListener(POS_STORAGE_HYDRATED_EVENT, syncLocal);
    };
  }, []);

  useEffect(() => {
    if (!supabase || localOnly) {
      return;
    }
    const client = supabase;
    let isMounted = true;

    async function loadStatsData() {
      if (
        isLocalOnlyMode() ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        if (isMounted) setIsLoading(false);
        return;
      }

      if (loadLocalOrders().length === 0) {
        setIsLoading(true);
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), SUPABASE_TIMEOUT_MS);

      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sb = client as any;
        const [ordersRes, menuRes, catRes, settingsRes] = await withTimeout(
          Promise.all([
            sb
              .from('orders')
              .select('*')
              .gte('created_at', bounds.prevStart.toISOString())
              .lte('created_at', bounds.end.toISOString())
              .order('created_at', { ascending: false })
              .abortSignal(controller.signal),
            sb
              .from('menu_items')
              .select('*')
              .order('sort_order', { ascending: true })
              .abortSignal(controller.signal),
            sb
              .from('categories')
              .select('*')
              .order('sort_order', { ascending: true })
              .abortSignal(controller.signal),
            sb
              .from('store_settings')
              .select('stats_reset_at')
              .eq('id', 1)
              .maybeSingle()
              .abortSignal(controller.signal),
          ]),
          SUPABASE_TIMEOUT_MS
        );

        if (!isMounted) return;
        if (!ordersRes.error && Array.isArray(ordersRes.data)) {
          const merged = mergeCloudOrdersIntoLocal(
            ordersRes.data as AdminOrder[]
          );
          setOrders(merged);
        }
        const nextMenu =
          !menuRes.error && Array.isArray(menuRes.data)
            ? (menuRes.data as AdminMenuItem[])
            : null;
        const nextCats =
          !catRes.error && Array.isArray(catRes.data)
            ? (catRes.data as AdminCategory[])
            : null;
        if (nextMenu) setMenuItems(nextMenu);
        if (nextCats) setCategories(nextCats);
        if (nextMenu && nextCats) {
          saveOfflineMenuCache({ categories: nextCats, menuItems: nextMenu });
        }
        if (!settingsRes.error && settingsRes.data) {
          const nextReset = settingsRes.data.stats_reset_at ?? null;
          setStatsResetAt(nextReset);
          updateOfflineStoreSettingsCache({ stats_reset_at: nextReset });
        }
      } catch {
        // Offline / unreachable: keep rendering local disk orders & menu smoothly
      } finally {
        clearTimeout(timer);
        if (isMounted) setIsLoading(false);
      }
    }

    loadStatsData();
    return () => {
      isMounted = false;
    };
  }, [bounds, localOnly]);

  const analytics = useMemo(
    () =>
      computeStatsAnalytics({
        orders,
        menuItems,
        categories,
        bounds,
        period,
        statsResetAt,
        lang,
      }),
    [orders, menuItems, categories, bounds, period, statsResetAt, lang]
  );

  const handleConfirmReset = async () => {
    if (!isResetChecked || isResetting) return;
    setIsResetting(true);
    setResetFeedback(null);
    const nowIso = new Date().toISOString();

    try {
      // Local-first: persist baseline reset immediately to settings.json
      updateOfflineStoreSettingsCache({ stats_reset_at: nowIso });
      setStatsResetAt(nowIso);
      setIsResetModalOpen(false);
      setIsResetChecked(false);
      setResetFeedback({
        type: 'success',
        message: STATS_COPY.resetSuccess[lang],
      });
      setTimeout(() => setResetFeedback(null), 4500);

      // Push to Supabase in background when cloud sync is enabled
      if (supabase && !isLocalOnlyMode()) {
        enqueueOfflineMutation({
          type: 'store_settings_update',
          patch: { stats_reset_at: nowIso },
        });
        if (typeof navigator === 'undefined' || navigator.onLine) {
          void syncOfflineOrdersQueue({ force: true });
        }
      }
    } catch {
      setResetFeedback({ type: 'error', message: STATS_COPY.resetError[lang] });
    } finally {
      setIsResetting(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Order Number',
      'Date',
      'Source',
      'Order Type',
      'Table',
      'Phone',
      'Subtotal (DA)',
      'Delivery Fee (DA)',
      'Total (DA)',
      'Items',
    ];
    const rows = analytics.currentValidOrders.map((o) => {
      const itemsText = (o.items ?? [])
        .map((it) => {
          const sups = it.supplements?.map((s) => s.name_fr).join(' + ');
          return `${it.qty}x ${it.name_fr}${it.size ? ` ${it.size}` : ''}${sups ? ` + ${sups}` : ''}`;
        })
        .join(' | ');
      return [
        o.order_number,
        new Date(o.created_at).toLocaleString('fr-FR'),
        o.source,
        o.order_type,
        o.table_number ?? '',
        o.customer_phone ?? '',
        String(o.subtotal),
        String(o.delivery_fee),
        String(o.total),
        itemsText,
      ];
    });

    const csvContent = [header, ...rows]
      .map((cols) =>
        cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([`\uFEFF${csvContent}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gracias-stats-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetParts = statsResetAt
    ? formatResetBaselineParts(statsResetAt)
    : null;

  // Trend SVG Geometry
  const trendSvg = useMemo(() => {
    const W = 760;
    const H = 220;
    const padL = 52;
    const padR = 18;
    const padT = 18;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const baselineY = padT + plotH;

    const buckets = analytics.trendBuckets;
    const values = buckets.map((b) =>
      trendMetric === 'revenue' ? b.revenue : b.count
    );
    const rawMax = Math.max(0, ...values);
    const maxVal = rawMax > 0 ? Math.ceil(rawMax * 1.15) : 1;

    const coords = buckets.map((b, i) => {
      const x =
        buckets.length <= 1
          ? padL + plotW / 2
          : padL + (i / (buckets.length - 1)) * plotW;
      const v = trendMetric === 'revenue' ? b.revenue : b.count;
      const y = baselineY - (v / maxVal) * plotH;
      return { x, y, bucket: b, value: v };
    });

    const { linePath, areaPath } = buildSmoothAreaPaths(coords, baselineY);
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      ratio,
      y: baselineY - ratio * plotH,
      value: Math.round(rawMax > 0 ? maxVal * ratio : 0),
    }));

    return {
      W,
      H,
      padL,
      padR,
      padT,
      plotW,
      plotH,
      baselineY,
      coords,
      linePath,
      areaPath,
      yTicks,
      hasData: rawMax > 0,
    };
  }, [analytics.trendBuckets, trendMetric]);

  // Peak Hours SVG Geometry
  const peakSvg = useMemo(() => {
    const W = 520;
    const H = 195;
    const padL = 12;
    const padR = 12;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const baselineY = padT + plotH;
    const hours = analytics.peakHours;
    const maxCount = Math.max(1, ...hours.map((h) => h.count));
    const slotW = plotW / Math.max(1, hours.length);
    const barW = Math.min(22, Math.max(10, slotW * 0.62));
    const peakHour = analytics.peakHourBucket?.hour ?? null;

    const bars = hours.map((h, idx) => {
      const centerX = padL + idx * slotW + slotW / 2;
      const barH = h.count > 0 ? Math.max(6, (h.count / maxCount) * plotH) : 3;
      const x = centerX - barW / 2;
      const y = baselineY - barH;
      return {
        ...h,
        x,
        y,
        centerX,
        barW,
        barH,
        slotW,
        isPeak: peakHour !== null && h.hour === peakHour && h.count > 0,
      };
    });

    return { W, H, baselineY, padT, plotH, bars, hasData: peakHour !== null };
  }, [analytics.peakHours, analytics.peakHourBucket]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#EBEBE8] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-[#111111]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Controls: Period Filter + Reset Baseline Pill + CSV */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#EBEBE8] bg-white p-1">
            {(
              ['today', '7d', '30d', 'month', 'custom'] as PeriodKey[]
            ).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  period === key
                    ? 'bg-[#111111] text-white'
                    : 'text-[#555555] hover:text-[#111111]'
                }`}
              >
                {STATS_COPY.periods[key][lang]}
              </button>
            ))}
          </div>

          {period === 'custom' && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#EBEBE8] bg-white px-3 py-1.5">
              <input
                type="date"
                dir="ltr"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="text-xs font-bold text-[#111111] focus:outline-none"
              />
              <span className="text-xs text-[#666663]">→</span>
              <input
                type="date"
                dir="ltr"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="text-xs font-bold text-[#111111] focus:outline-none"
              />
            </div>
          )}

          {resetParts && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#666663]">
              <Clock className="h-3 w-3 text-[#111111]" />
              <span>
                {STATS_COPY.activeSincePrefix[lang]}{' '}
                <span dir="ltr" className="font-bold text-[#111111] tabular-nums">
                  {resetParts.dateStr}
                </span>{' '}
                {STATS_COPY.activeSinceAt[lang]}{' '}
                <span dir="ltr" className="font-bold text-[#111111] tabular-nums">
                  {resetParts.timeStr}
                </span>
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-full border border-[#EBEBE8] bg-white px-4 py-2 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{STATS_COPY.exportCsv[lang]}</span>
        </button>
      </div>

      {/* Reset Toast Feedback */}
      {resetFeedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold ${
            resetFeedback.type === 'success'
              ? 'border-[#16A34A]/25 bg-white text-[#111111]'
              : 'border-[#D92323]/25 bg-[#D92323]/5 text-[#D92323]'
          }`}
        >
          {resetFeedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-[#D92323]" />
          )}
          <span>{resetFeedback.message}</span>
        </div>
      )}

      {/* Row 1 — 4 High-Signal KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Revenue */}
        <div className="rounded-2xl border border-[#EBEBE8] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#666663]">
              {STATS_COPY.kpis.revenue[lang]}
            </span>
            <DeltaBadge delta={analytics.revGrowth} />
          </div>
          <p
            dir="ltr"
            className="mt-2 font-display text-2xl font-extrabold text-[#111111] tabular-nums"
          >
            {formatCurrency(analytics.revenue)} DA
          </p>
          {analytics.deliveryRevenue > 0 && (
            <p className="mt-1 text-[11px] font-medium text-[#666663] tabular-nums">
              {STATS_COPY.kpis.deliverySharePrefix[lang]}{' '}
              <span dir="ltr" className="font-bold text-[#111111]">
                {formatCurrency(analytics.deliveryRevenue)}
              </span>{' '}
              {STATS_COPY.kpis.deliveryShareSuffix[lang]}
            </p>
          )}
        </div>

        {/* Card 2: Accepted Orders */}
        <div className="rounded-2xl border border-[#EBEBE8] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#666663]">
              {STATS_COPY.kpis.validOrders[lang]}
            </span>
            <DeltaBadge delta={analytics.ordersGrowth} />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#111111]" />
            <p
              dir="ltr"
              className="font-display text-2xl font-extrabold text-[#111111] tabular-nums"
            >
              {analytics.validCount}
            </p>
          </div>
        </div>

        {/* Card 3: Average Basket */}
        <div className="rounded-2xl border border-[#EBEBE8] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#666663]">
              {STATS_COPY.kpis.avgBasket[lang]}
            </span>
            <DeltaBadge delta={analytics.basketGrowth} />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#111111]" />
            <p
              dir="ltr"
              className="font-display text-2xl font-extrabold text-[#111111] tabular-nums"
            >
              {formatCurrency(analytics.avgBasket)} DA
            </p>
          </div>
        </div>

        {/* Card 4: Rejected Orders */}
        <div className="rounded-2xl border border-[#EBEBE8] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#666663]">
              {STATS_COPY.kpis.rejected[lang]}
            </span>
            <span
              dir="ltr"
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                analytics.rejectedCount > 0
                  ? 'bg-[#D92323]/10 text-[#D92323]'
                  : 'bg-[#F7F7F5] text-[#666663]'
              }`}
            >
              {analytics.rejectionRate}%
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Ban
              className={`h-4 w-4 ${
                analytics.rejectedCount > 0
                  ? 'text-[#D92323]'
                  : 'text-[#666663]'
              }`}
            />
            <p
              dir="ltr"
              className={`font-display text-2xl font-extrabold tabular-nums ${
                analytics.rejectedCount > 0
                  ? 'text-[#D92323]'
                  : 'text-[#111111]'
              }`}
            >
              {analytics.rejectedCount}
            </p>
          </div>
          {analytics.topRejectionReason && (
            <p className="mt-1 truncate text-[11px] font-medium text-[#666663]">
              {STATS_COPY.kpis.topReasonPrefix[lang]}{' '}
              <span className="font-bold text-[#111111]">
                {analytics.topRejectionReason}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Row 2 — Primary Interactive Trend Chart (Full-Width Clean SVG) */}
      <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-sm font-extrabold text-[#111111]">
            {STATS_COPY.trendTitle[lang]}
          </h3>

          <div className="flex items-center gap-1 rounded-xl bg-[#F7F7F5] p-1">
            {(
              [
                { id: 'revenue', label: STATS_COPY.metricRevenue[lang] },
                { id: 'count', label: STATS_COPY.metricOrders[lang] },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTrendMetric(opt.id)}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                  trendMetric === opt.id
                    ? 'bg-[#111111] text-white'
                    : 'text-[#666663] hover:text-[#111111]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full" dir="ltr">
          <svg
            viewBox={`0 0 ${trendSvg.W} ${trendSvg.H}`}
            className="h-56 w-full overflow-visible select-none"
            onMouseLeave={() => setHoveredTrendIdx(null)}
          >
            <defs>
              <linearGradient id="graciasAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#111111" stopOpacity="0.09" />
                <stop offset="100%" stopColor="#111111" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal dashed gridlines & Y-axis labels */}
            {trendSvg.yTicks.map((tick) => (
              <g key={tick.ratio}>
                <line
                  x1={trendSvg.padL}
                  x2={trendSvg.W - trendSvg.padR}
                  y1={tick.y}
                  y2={tick.y}
                  stroke="#EBEBE8"
                  strokeWidth="1"
                  strokeDasharray={tick.ratio === 0 ? undefined : '4 4'}
                />
                <text
                  x={trendSvg.padL - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  className="fill-[#666663] text-[10px] font-semibold tabular-nums"
                >
                  {trendMetric === 'revenue' && tick.value >= 1000
                    ? `${(tick.value / 1000).toFixed(tick.value % 1000 === 0 ? 0 : 1)}k`
                    : tick.value}
                </text>
              </g>
            ))}

            {/* Area + Smooth Curve */}
            {trendSvg.hasData ? (
              <>
                <path d={trendSvg.areaPath} fill="url(#graciasAreaGrad)" />
                <path
                  d={trendSvg.linePath}
                  fill="none"
                  stroke="#111111"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            ) : (
              <line
                x1={trendSvg.padL}
                x2={trendSvg.W - trendSvg.padR}
                y1={trendSvg.baselineY}
                y2={trendSvg.baselineY}
                stroke="#111111"
                strokeOpacity="0.25"
                strokeWidth="1.5"
              />
            )}

            {/* Active Point Guide & Dot */}
            {hoveredTrendIdx !== null && trendSvg.coords[hoveredTrendIdx] && (
              <g>
                <line
                  x1={trendSvg.coords[hoveredTrendIdx].x}
                  x2={trendSvg.coords[hoveredTrendIdx].x}
                  y1={trendSvg.padT}
                  y2={trendSvg.baselineY}
                  stroke="#111111"
                  strokeOpacity="0.2"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={trendSvg.coords[hoveredTrendIdx].x}
                  cy={trendSvg.coords[hoveredTrendIdx].y}
                  r="4.5"
                  fill="#111111"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* X-axis labels */}
            {trendSvg.coords.map((c, idx) => {
              const totalCols = trendSvg.coords.length;
              const step = totalCols > 14 ? Math.ceil(totalCols / 8) : totalCols > 9 ? 2 : 1;
              const showLabel =
                idx === 0 || idx === totalCols - 1 || idx % step === 0;
              if (!showLabel) return null;
              return (
                <text
                  key={c.bucket.key}
                  x={c.x}
                  y={trendSvg.H - 8}
                  textAnchor="middle"
                  className="fill-[#666663] text-[10px] font-semibold tabular-nums"
                >
                  {c.bucket.label}
                </text>
              );
            })}

            {/* Invisible Vertical Hit Columns */}
            {trendSvg.coords.map((c, idx) => {
              const colW =
                trendSvg.coords.length > 1
                  ? trendSvg.plotW / (trendSvg.coords.length - 1)
                  : trendSvg.plotW;
              return (
                <rect
                  key={`hit-${c.bucket.key}`}
                  x={Math.max(trendSvg.padL, c.x - colW / 2)}
                  y={trendSvg.padT}
                  width={colW}
                  height={trendSvg.plotH}
                  fill="transparent"
                  tabIndex={0}
                  onMouseEnter={() => setHoveredTrendIdx(idx)}
                  onFocus={() => setHoveredTrendIdx(idx)}
                  onBlur={() => setHoveredTrendIdx(null)}
                  className="cursor-crosshair focus:outline-none"
                />
              );
            })}
          </svg>

          {/* Calm Empty Overlay */}
          {!trendSvg.hasData && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="rounded-full border border-[#EBEBE8] bg-white/95 px-4 py-1.5 text-xs font-semibold text-[#666663]">
                {STATS_COPY.noTrendData[lang]}
              </span>
            </div>
          )}

          {/* Dark Floating Tooltip */}
          {hoveredTrendIdx !== null && trendSvg.coords[hoveredTrendIdx] && (
            <div
              className="pointer-events-none absolute top-2 z-10 -translate-x-1/2 rounded-xl bg-[#111111] px-3 py-2 text-white shadow-lg"
              style={{
                left: `${Math.min(
                  90,
                  Math.max(
                    10,
                    (trendSvg.coords[hoveredTrendIdx].x / trendSvg.W) * 100
                  )
                )}%`,
              }}
            >
              <p className="text-[10px] font-semibold text-white/70 tabular-nums">
                {trendSvg.coords[hoveredTrendIdx].bucket.fullLabel}
              </p>
              <p className="mt-0.5 text-xs font-extrabold tabular-nums">
                {formatCurrency(trendSvg.coords[hoveredTrendIdx].bucket.revenue)}{' '}
                DA
              </p>
              <p className="text-[10px] font-bold text-white/80 tabular-nums">
                {trendSvg.coords[hoveredTrendIdx].bucket.count}{' '}
                {STATS_COPY.ordersShort[lang]}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Row 3 — Actionable Operations Grid (2 Columns on Desktop) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left Card: Peak Hours SVG Bar Chart */}
        <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-extrabold text-[#111111]">
              {STATS_COPY.peakHoursTitle[lang]}
            </h3>
            {analytics.peakHourBucket ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F7F5] px-3 py-1 text-[11px] font-bold text-[#111111] tabular-nums">
                <span>{STATS_COPY.peakBadgePrefix[lang]}</span>
                <span dir="ltr">{analytics.peakHourBucket.rangeLabel}</span>
                <span>
                  ({analytics.peakHourBucket.count}{' '}
                  {STATS_COPY.ordersShort[lang]})
                </span>
              </span>
            ) : (
              <span className="rounded-full bg-[#F7F7F5] px-3 py-1 text-[11px] font-bold text-[#666663]">
                —
              </span>
            )}
          </div>

          <div className="relative w-full" dir="ltr">
            <svg
              viewBox={`0 0 ${peakSvg.W} ${peakSvg.H}`}
              className="h-48 w-full overflow-visible select-none"
              onMouseLeave={() => setHoveredHourIdx(null)}
            >
              <line
                x1={12}
                x2={peakSvg.W - 12}
                y1={peakSvg.baselineY}
                y2={peakSvg.baselineY}
                stroke="#EBEBE8"
                strokeWidth="1"
              />

              {peakSvg.bars.map((b, idx) => {
                const isHovered = hoveredHourIdx === idx;
                const fill = b.isPeak
                  ? '#111111'
                  : isHovered
                    ? '#555555'
                    : '#D6D6D2';

                return (
                  <g key={b.hour}>
                    <rect
                      x={b.x}
                      y={b.y}
                      width={b.barW}
                      height={b.barH}
                      rx="4"
                      fill={fill}
                      className="transition-colors duration-150"
                    />
                    <text
                      x={b.centerX}
                      y={peakSvg.H - 8}
                      textAnchor="middle"
                      className={`text-[9px] tabular-nums ${
                        b.isPeak
                          ? 'fill-[#111111] font-extrabold'
                          : 'fill-[#666663] font-semibold'
                      }`}
                    >
                      {idx % 2 === 0 || b.isPeak ? b.label : ''}
                    </text>
                    <rect
                      x={b.centerX - b.slotW / 2}
                      y={peakSvg.padT}
                      width={b.slotW}
                      height={peakSvg.plotH}
                      fill="transparent"
                      tabIndex={0}
                      onMouseEnter={() => setHoveredHourIdx(idx)}
                      onFocus={() => setHoveredHourIdx(idx)}
                      onBlur={() => setHoveredHourIdx(null)}
                      className="cursor-pointer focus:outline-none"
                    />
                  </g>
                );
              })}
            </svg>

            {hoveredHourIdx !== null && peakSvg.bars[hoveredHourIdx] && (
              <div
                className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl bg-[#111111] px-2.5 py-1.5 text-white shadow-lg"
                style={{
                  left: `${Math.min(
                    88,
                    Math.max(
                      12,
                      (peakSvg.bars[hoveredHourIdx].centerX / peakSvg.W) * 100
                    )
                  )}%`,
                }}
              >
                <p className="text-[10px] font-bold text-white/75 tabular-nums">
                  {peakSvg.bars[hoveredHourIdx].rangeLabel}
                </p>
                <p className="text-xs font-extrabold tabular-nums">
                  {peakSvg.bars[hoveredHourIdx].count}{' '}
                  {STATS_COPY.ordersShort[lang]} ·{' '}
                  {formatCurrency(peakSvg.bars[hoveredHourIdx].revenue)} DA
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Right Card: Channels & Fulfillment Proportions */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#EBEBE8] bg-white p-5">
          <h3 className="mb-4 font-display text-sm font-extrabold text-[#111111]">
            {STATS_COPY.channelsServiceTitle[lang]}
          </h3>

          <div className="space-y-5">
            {/* By Channel */}
            <div>
              <p className="mb-2 text-xs font-bold text-[#666663]">
                {STATS_COPY.byChannel[lang]}
              </p>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                {analytics.channels.pos.pct > 0 && (
                  <div
                    className="h-full bg-[#111111]"
                    style={{ width: `${analytics.channels.pos.pct}%` }}
                  />
                )}
                {analytics.channels.web.pct > 0 && (
                  <div
                    className="h-full bg-[#A3A3A3]"
                    style={{ width: `${analytics.channels.web.pct}%` }}
                  />
                )}
              </div>
              <div className="mt-2.5 space-y-1.5">
                {[
                  {
                    label: STATS_COPY.posLabel[lang],
                    color: 'bg-[#111111]',
                    slice: analytics.channels.pos,
                  },
                  {
                    label: STATS_COPY.webLabel[lang],
                    color: 'bg-[#A3A3A3]',
                    slice: analytics.channels.web,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${row.color}`}
                      />
                      <span className="font-bold text-[#111111]">
                        {row.label}
                      </span>
                    </div>
                    <div
                      dir="ltr"
                      className="flex items-center gap-3 font-semibold text-[#666663] tabular-nums"
                    >
                      <span>
                        {row.slice.count} {STATS_COPY.ordersShort[lang]}
                      </span>
                      <span className="font-bold text-[#111111]">
                        {formatCurrency(row.slice.revenue)} DA
                      </span>
                      <span className="w-9 text-right text-[11px]">
                        {row.slice.pct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-[#EBEBE8]" />

            {/* By Service */}
            <div>
              <p className="mb-2 text-xs font-bold text-[#666663]">
                {STATS_COPY.byService[lang]}
              </p>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                {analytics.fulfillments.dine_in.pct > 0 && (
                  <div
                    className="h-full bg-[#111111]"
                    style={{ width: `${analytics.fulfillments.dine_in.pct}%` }}
                  />
                )}
                {analytics.fulfillments.takeaway.pct > 0 && (
                  <div
                    className="h-full bg-[#737373]"
                    style={{ width: `${analytics.fulfillments.takeaway.pct}%` }}
                  />
                )}
                {analytics.fulfillments.delivery.pct > 0 && (
                  <div
                    className="h-full bg-[#D4D4D4]"
                    style={{ width: `${analytics.fulfillments.delivery.pct}%` }}
                  />
                )}
              </div>
              <div className="mt-2.5 space-y-1.5">
                {[
                  {
                    label: STATS_COPY.dineIn[lang],
                    color: 'bg-[#111111]',
                    slice: analytics.fulfillments.dine_in,
                  },
                  {
                    label: STATS_COPY.takeaway[lang],
                    color: 'bg-[#737373]',
                    slice: analytics.fulfillments.takeaway,
                  },
                  {
                    label: STATS_COPY.delivery[lang],
                    color: 'bg-[#D4D4D4]',
                    slice: analytics.fulfillments.delivery,
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${row.color}`}
                      />
                      <span className="font-bold text-[#111111]">
                        {row.label}
                      </span>
                    </div>
                    <div
                      dir="ltr"
                      className="flex items-center gap-3 font-semibold text-[#666663] tabular-nums"
                    >
                      <span>
                        {row.slice.count} {STATS_COPY.ordersShort[lang]}
                      </span>
                      <span className="font-bold text-[#111111]">
                        {formatCurrency(row.slice.revenue)} DA
                      </span>
                      <span className="w-9 text-right text-[11px]">
                        {row.slice.pct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 4 — Profitability & Menu Intelligence Grid (~60% / ~40%) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Card (60% -> 7 cols): Menu Performance */}
        <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-extrabold text-[#111111]">
              {STATS_COPY.menuPerfTitle[lang]}
            </h3>

            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F7F7F5] p-1">
              {(
                [
                  { id: 'top', label: STATS_COPY.tabTop10[lang] },
                  { id: 'slow', label: STATS_COPY.tabSlow[lang] },
                  { id: 'categories', label: STATS_COPY.tabCategories[lang] },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMenuTab(t.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    menuTab === t.id
                      ? 'bg-[#111111] text-white'
                      : 'text-[#666663] hover:text-[#111111]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {menuTab === 'top' &&
            (analytics.topDishes.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#666663]">
                {STATS_COPY.noTrendData[lang]}
              </p>
            ) : (
              <div className="space-y-3">
                {analytics.topDishes.map((dish, idx) => {
                  const maxQty = Math.max(1, analytics.topDishes[0].qty);
                  const pct = Math.round((dish.qty / maxQty) * 100);
                  return (
                    <div key={dish.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            dir="ltr"
                            className="w-5 shrink-0 font-mono text-[11px] font-extrabold text-[#666663] tabular-nums"
                          >
                            #{idx + 1}
                          </span>
                          <span className="truncate font-bold text-[#111111]">
                            {lang === 'ar' ? dish.nameAr : dish.nameFr}
                          </span>
                        </div>
                        <div
                          dir="ltr"
                          className="flex shrink-0 items-center gap-3 text-xs tabular-nums"
                        >
                          <span className="font-bold text-[#111111]">
                            {dish.qty} {STATS_COPY.qtySold[lang]}
                          </span>
                          <span className="w-20 text-right font-extrabold text-[#111111]">
                            {formatCurrency(dish.revenue)} DA
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                        <div
                          className="h-full rounded-full bg-[#111111]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}

          {menuTab === 'slow' &&
            (analytics.slowDishes.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#666663]">
                {STATS_COPY.noTrendData[lang]}
              </p>
            ) : (
              <div className="divide-y divide-[#EBEBE8]">
                {analytics.slowDishes.map((dish) => (
                  <div
                    key={dish.key}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <span className="truncate font-bold text-[#111111]">
                      {lang === 'ar' ? dish.nameAr : dish.nameFr}
                    </span>
                    <div
                      dir="ltr"
                      className="flex shrink-0 items-center gap-3 tabular-nums"
                    >
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          dish.qty === 0
                            ? 'bg-[#D92323]/10 text-[#D92323]'
                            : 'bg-[#F7F7F5] text-[#666663]'
                        }`}
                      >
                        {dish.qty} {STATS_COPY.qtySold[lang]}
                      </span>
                      <span className="w-20 text-right font-bold text-[#666663]">
                        {formatCurrency(dish.revenue)} DA
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {menuTab === 'categories' &&
            (analytics.categoryBreakdown.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#666663]">
                {STATS_COPY.noTrendData[lang]}
              </p>
            ) : (
              <div className="space-y-3">
                {analytics.categoryBreakdown.map((cat) => (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-bold text-[#111111]">
                        {lang === 'ar' ? cat.nameAr : cat.nameFr}
                      </span>
                      <div
                        dir="ltr"
                        className="flex shrink-0 items-center gap-3 tabular-nums"
                      >
                        <span className="font-semibold text-[#666663]">
                          {cat.pct}%
                        </span>
                        <span className="w-24 text-right font-extrabold text-[#111111]">
                          {formatCurrency(cat.revenue)} DA
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                      <div
                        className="h-full rounded-full bg-[#111111]"
                        style={{ width: `${cat.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ))}
        </section>

        {/* Right Card (40% -> 5 cols): Upsell Impact */}
        <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#111111]" />
            <h3 className="font-display text-sm font-extrabold text-[#111111]">
              {STATS_COPY.upsellTitle[lang]}
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] p-3">
              <p className="text-[11px] font-bold text-[#666663]">
                {STATS_COPY.upsellRateLabel[lang]}
              </p>
              <p
                dir="ltr"
                className="mt-1 font-display text-xl font-extrabold text-[#111111] tabular-nums"
              >
                {analytics.upsellOrderRate}%
              </p>
            </div>
            <div className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] p-3">
              <p className="text-[11px] font-bold text-[#666663]">
                {STATS_COPY.upsellRevLabel[lang]}
              </p>
              <p
                dir="ltr"
                className="mt-1 font-display text-xl font-extrabold text-[#111111] tabular-nums"
              >
                {formatCurrency(analytics.upsellRevenue)} DA
              </p>
            </div>
          </div>

          <p className="mt-4 mb-2.5 text-xs font-bold text-[#666663]">
            {STATS_COPY.topUpsellsSubtitle[lang]}
          </p>

          {analytics.topUpsells.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#666663]">
              {STATS_COPY.noUpsellData[lang]}
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.topUpsells.map((up) => {
                const maxQty = Math.max(1, analytics.topUpsells[0].qty);
                const pct = Math.round((up.qty / maxQty) * 100);
                return (
                  <div key={up.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-bold text-[#111111]">
                          {lang === 'ar' ? up.nameAr : up.nameFr}
                        </span>
                        <span className="shrink-0 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] px-1.5 py-0.5 text-[10px] font-bold text-[#666663]">
                          {up.role === 'inside'
                            ? STATS_COPY.tagInside[lang]
                            : STATS_COPY.tagSide[lang]}
                        </span>
                      </div>
                      <div
                        dir="ltr"
                        className="flex shrink-0 items-center gap-2.5 tabular-nums"
                      >
                        <span className="font-semibold text-[#666663]">
                          {up.qty}x
                        </span>
                        <span className="font-extrabold text-[#111111]">
                          {formatCurrency(up.revenue)} DA
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                      <div
                        className="h-full rounded-full bg-[#111111]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom-Right Counters Management Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBEBE8] bg-white px-4 py-3">
        <span className="text-xs font-bold text-[#666663]">
          {STATS_COPY.countersFooter[lang]}
        </span>
        <button
          type="button"
          onClick={() => {
            setIsResetChecked(false);
            setIsResetModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-full border border-[#EBEBE8] bg-white px-3.5 py-1.5 text-xs font-bold text-[#666666] transition-colors hover:border-[#D92323] hover:text-[#D92323]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{STATS_COPY.resetBtn[lang]}</span>
        </button>
      </div>

      {/* Safe Double-Confirmation Reset Modal */}
      {isResetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => !isResetting && setIsResetModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-[#EBEBE8] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D92323]/10 text-[#D92323]">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <h3 className="font-display text-base font-extrabold text-[#111111]">
                  {STATS_COPY.resetModalTitle[lang]}
                </h3>
              </div>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setIsResetModalOpen(false)}
                aria-label={STATS_COPY.cancel[lang]}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F7F5] text-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#555555]">
              {STATS_COPY.resetModalBody[lang]}
            </p>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#EBEBE8] bg-[#F7F7F5] p-3">
              <input
                type="checkbox"
                checked={isResetChecked}
                onChange={(e) => setIsResetChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#D92323]"
              />
              <span className="text-xs font-bold text-[#111111]">
                {STATS_COPY.resetConfirmCheck[lang]}
              </span>
            </label>

            {resetFeedback?.type === 'error' && (
              <p className="mt-3 rounded-xl bg-[#D92323]/10 px-3 py-2 text-xs font-semibold text-[#D92323]">
                {resetFeedback.message}
              </p>
            )}

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setIsResetModalOpen(false)}
                className="flex-1 rounded-full border border-[#EBEBE8] bg-white py-2.5 text-xs font-bold text-[#111111]"
              >
                {STATS_COPY.cancel[lang]}
              </button>
              <button
                type="button"
                disabled={!isResetChecked || isResetting}
                onClick={() => void handleConfirmReset()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#D92323] py-2.5 text-xs font-bold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isResetting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{STATS_COPY.confirmReset[lang]}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
