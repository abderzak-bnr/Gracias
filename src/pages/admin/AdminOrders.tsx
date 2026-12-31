import React, { lazy, Suspense, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  ChevronDown,
  ChevronUp,
  Eye,
  Loader2,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  ShoppingBag,
  Utensils,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { formatOrderItemLine } from '../../lib/orderFormat';

const ThermalReceiptTemplate = lazy(() =>
  import('../../components/admin/ThermalReceiptTemplate').then((m) => ({
    default: m.ThermalReceiptTemplate,
  }))
);
import {
  toAdminOrderPreview,
  type OfflineQueuedOrder,
} from '../../lib/offlinePOS';
import { printOrderTickets } from '../../lib/thermalPrinter';
import type {
  AdminLanguage,
  AdminOrder,
  AdminStoreSettings,
} from '../../types/admin';

interface AdminOrdersProps {
  lang: AdminLanguage;
  orders: AdminOrder[];
  storeSettings: AdminStoreSettings;
  isLoading: boolean;
  isSoundEnabled: boolean;
  onToggleSound: () => void;
  onAcceptAndPrint: (order: AdminOrder) => Promise<void>;
  onRejectOrder: (orderId: string, reason: string) => Promise<void>;
  onReprintOrder: (order: AdminOrder) => Promise<void>;
  offlineQueue?: OfflineQueuedOrder[];
  isOnline?: boolean;
  isSyncing?: boolean;
  onManualSync?: () => void;
}

type FilterStatus = 'pending' | 'accepted' | 'rejected';

const ORDERS_COPY = {
  soundOn: { fr: 'Son actif', ar: 'الصوت مفعّل' },
  soundOff: { fr: 'Activer le son', ar: 'تفعيل الصوت' },
  tabs: {
    pending: { fr: 'En attente', ar: 'في الانتظار' },
    accepted: { fr: 'Acceptées', ar: 'المقبولة' },
    rejected: { fr: 'Refusées', ar: 'المرفوضة' },
  },
  acceptedBadge: { fr: 'Acceptée', ar: 'مقبول' },
  empty: {
    fr: 'Aucune commande dans cette catégorie.',
    ar: 'لا توجد طلبات في هذه القائمة.',
  },
  acceptPrint: { fr: 'Accepter & Imprimer', ar: 'قبول وطباعة' },
  reject: { fr: 'Refuser', ar: 'رفض' },
  reprint: { fr: 'Réimprimer', ar: 'إعادة الطباعة' },
  preview: { fr: 'Aperçu du reçu', ar: 'معاينة الوصل' },
  dineIn: { fr: 'Sur place', ar: 'في المطعم' },
  delivery: { fr: 'Livraison', ar: 'توصيل' },
  takeaway: { fr: 'À emporter', ar: 'سفري' },
  table: { fr: 'Table', ar: 'طاولة' },
  deliveryFee: { fr: 'Livraison', ar: 'التوصيل' },
  total: { fr: 'Total', ar: 'المجموع' },
  rejectModalTitle: {
    fr: 'Motif du refus',
    ar: 'سبب رفض الطلب',
  },
  rejectCustomPlaceholder: {
    fr: 'Autre raison...',
    ar: 'سبب آخر...',
  },
  rejectConfirm: { fr: 'Confirmer le refus', ar: 'تأكيد الرفض' },
  cancel: { fr: 'Annuler', ar: 'إلغاء' },
  printErrorPrefix: {
    fr: 'Commande enregistrée, mais erreur d’impression :',
    ar: 'تم حفظ الطلب، لكن تعذرت الطباعة:',
  },
  reasonPresets: [
    { fr: 'Rupture de stock', ar: 'نفاد الكمية' },
    { fr: 'Fermé', ar: 'المطعم مغلق' },
    { fr: 'Client injoignable', ar: 'تعذر الاتصال بالزبون' },
  ],
} as const;

function formatOrderTime(iso: string, lang: AdminLanguage): string {
  try {
    const d = new Date(iso);
    const hhmm = d.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const diffMin = Math.max(
      0,
      Math.floor((Date.now() - d.getTime()) / 60000)
    );
    const rel =
      diffMin < 1
        ? lang === 'fr'
          ? 'à l’instant'
          : 'الآن'
        : diffMin < 60
          ? lang === 'fr'
            ? `il y a ${diffMin} min`
            : `منذ ${diffMin} د`
          : lang === 'fr'
            ? `il y a ${Math.floor(diffMin / 60)}h`
            : `منذ ${Math.floor(diffMin / 60)} س`;
    return `${hhmm} · ${rel}`;
  } catch {
    return iso;
  }
}

export const AdminOrders: React.FC<AdminOrdersProps> = ({
  lang,
  orders,
  storeSettings,
  isLoading,
  isSoundEnabled,
  onToggleSound,
  onAcceptAndPrint,
  onRejectOrder,
  onReprintOrder,
  offlineQueue = [],
  isOnline = true,
  isSyncing = false,
  onManualSync,
}) => {
  const [activeStatus, setActiveStatus] = useState<FilterStatus>('pending');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminOrder | null>(null);
  const [rejectReason, setRejectReason] = useState<string>(
    ORDERS_COPY.reasonPresets[0].fr
  );
  const [previewOrder, setPreviewOrder] = useState<AdminOrder | null>(null);
  const [printErrorMsg, setPrintErrorMsg] = useState<string | null>(null);
  const [isOfflineBannerExpanded, setIsOfflineBannerExpanded] = useState(true);

  const counts = useMemo(() => {
    const map: Record<FilterStatus, number> = {
      pending: 0,
      accepted: 0,
      rejected: 0,
    };
    for (const o of orders) {
      if (o.status === 'pending') {
        map.pending += 1;
      } else if (o.status === 'rejected') {
        map.rejected += 1;
      } else {
        // 'accepted', 'preparing', 'ready', and legacy 'completed'
        map.accepted += 1;
      }
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (activeStatus === 'pending') return o.status === 'pending';
      if (activeStatus === 'rejected') return o.status === 'rejected';
      return o.status !== 'pending' && o.status !== 'rejected';
    });
  }, [orders, activeStatus]);

  const handleAction = async (orderId: string, fn: () => Promise<void>) => {
    setBusyOrderId(orderId);
    setPrintErrorMsg(null);
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur d’impression';
      setPrintErrorMsg(`${ORDERS_COPY.printErrorPrefix[lang]} ${msg}`);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    const target = rejectTarget;
    const reason = rejectReason.trim() || ORDERS_COPY.reasonPresets[0][lang];
    setRejectTarget(null);
    await handleAction(target.id, () => onRejectOrder(target.id, reason));
  };

  return (
    <div className="space-y-5">
      {/* Top Controls: Status Filter Pills + Sound Toggle */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {(['pending', 'accepted', 'rejected'] as FilterStatus[]).map(
            (status) => {
            const isActive = activeStatus === status;
            const count = counts[status];
            return (
              <button
                key={status}
                type="button"
                onClick={() => setActiveStatus(status)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  isActive
                    ? 'bg-[#111111] text-white'
                    : 'border border-[#EBEBE8] bg-white text-[#111111] hover:border-[#111111]/30'
                }`}
              >
                <span>{ORDERS_COPY.tabs[status][lang]}</span>
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold ${
                    status === 'pending' && count > 0
                      ? 'bg-[#D92323] text-white'
                      : isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-[#F7F7F5] text-[#111111]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Web Audio Chime Unlock / Mute Toggle */}
        <button
          type="button"
          onClick={onToggleSound}
          className={`inline-flex shrink-0 items-center gap-2 self-start rounded-full border px-4 py-2 text-xs font-bold transition-colors sm:self-auto ${
            isSoundEnabled
              ? 'border-[#111111] bg-[#111111] text-white'
              : 'border-[#D92323]/30 bg-white text-[#D92323] hover:bg-[#D92323]/5'
          }`}
        >
          {isSoundEnabled ? (
            <Volume2 className="h-4 w-4" />
          ) : (
            <VolumeX className="h-4 w-4" />
          )}
          <span>
            {isSoundEnabled
              ? ORDERS_COPY.soundOn[lang]
              : ORDERS_COPY.soundOff[lang]}
          </span>
        </button>
      </div>

      {/* Safe Printer Error Toast (order remains saved as accepted) */}
      {printErrorMsg && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D92323]/30 bg-[#D92323]/5 px-4 py-3 text-xs font-bold text-[#D92323]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{printErrorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setPrintErrorMsg(null)}
            aria-label={ORDERS_COPY.cancel[lang]}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-[#D92323]/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible Offline Orders Queue Banner */}
      {offlineQueue.length > 0 && (
        <section className="rounded-2xl border border-[#D92323]/30 bg-white p-4 shadow-[0_1px_4px_rgba(17,17,17,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setIsOfflineBannerExpanded((prev) => !prev)}
              className="flex items-center gap-2.5 text-start"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D92323]/10 text-[#D92323]">
                <WifiOff className="h-4 w-4" />
              </span>
              <div>
                <p className="font-display text-xs font-extrabold text-[#111111] sm:text-sm">
                  {lang === 'fr'
                    ? `${offlineQueue.length} commande(s) hors ligne en attente de synchronisation`
                    : `${offlineQueue.length} طلب(ات) بدون إنترنت بانتظار المزامنة`}
                </p>
                <p className="text-[11px] font-medium text-[#666663]">
                  {isOnline
                    ? lang === 'fr'
                      ? 'Connexion rétablie — prêt à synchroniser.'
                      : 'تم استرجاع الاتصال — جاهز للمزامنة.'
                    : lang === 'fr'
                      ? 'Synchronisation automatique dès retour d’internet.'
                      : 'ستتم المزامنة تلقائياً فور عودة الإنترنت.'}
                </p>
              </div>
              {isOfflineBannerExpanded ? (
                <ChevronUp className="h-4 w-4 text-[#666663]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#666663]" />
              )}
            </button>

            {onManualSync && (
              <button
                type="button"
                disabled={!isOnline || isSyncing}
                onClick={onManualSync}
                className="inline-flex items-center gap-2 rounded-full bg-[#111111] px-4 py-2 text-xs font-bold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span>
                  {lang === 'fr' ? 'Synchroniser maintenant' : 'مزامنة الآن'}
                </span>
              </button>
            )}
          </div>

          {isOfflineBannerExpanded && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-[#EBEBE8] pt-3 md:grid-cols-2">
              {offlineQueue.map((q) => {
                const timeStr = new Date(q.created_at).toLocaleTimeString(
                  'fr-FR',
                  { hour: '2-digit', minute: '2-digit', hour12: false }
                );
                return (
                  <div
                    key={q.client_tx_id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-extrabold text-[#111111]">
                            {q.offline_order_number}
                          </span>
                          <span
                            dir="ltr"
                            className="text-[11px] font-semibold text-[#666663] tabular-nums"
                          >
                            {timeStr}
                          </span>
                        </div>
                        <span
                          dir="ltr"
                          className="rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums"
                        >
                          {q.total} DA
                        </span>
                      </div>

                      <div className="mt-2 space-y-1">
                        {q.items.map((it, idx) => (
                          <p
                            key={`${q.client_tx_id}-${idx}`}
                            dir={lang === 'ar' ? 'rtl' : 'ltr'}
                            className="text-xs font-semibold text-[#111111]"
                          >
                            {formatOrderItemLine({
                              nameFr: it.name_fr,
                              nameAr: it.name_ar,
                              size: it.size,
                              supplements: it.supplements,
                              lang,
                              qty: it.qty,
                            })}
                          </p>
                        ))}
                      </div>

                      {q.last_error && (
                        <p className="mt-1.5 text-[10px] font-semibold text-[#D92323]">
                          {q.last_error}
                        </p>
                      )}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          void handleAction(q.client_tx_id, () =>
                            printOrderTickets(
                              toAdminOrderPreview(q),
                              storeSettings
                            )
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white px-3 py-1.5 text-[11px] font-bold text-[#111111] hover:border-[#111111]"
                      >
                        <Printer className="h-3 w-3" />
                        <span>{ORDERS_COPY.reprint[lang]}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Orders List */}
      {isLoading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#EBEBE8] bg-white p-12">
          <Loader2 className="h-6 w-6 animate-spin text-[#111111]" />
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#EBEBE8] bg-white p-12 text-center text-sm font-medium text-[#666663]">
          {ORDERS_COPY.empty[lang]}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredOrders.map((order) => {
            const isBusy = busyOrderId === order.id;
            const isPos = order.source?.toLowerCase() === 'pos';

            return (
              <article
                key={order.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-[0_1px_4px_rgba(17,17,17,0.03)] sm:p-5 ${
                  order.status === 'pending'
                    ? 'border-[#D92323]/35'
                    : 'border-[#EBEBE8]'
                }`}
              >
                <div>
                  {/* Header Row: Order Number + Source + Time */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xl font-extrabold tracking-tight text-[#111111]">
                          {order.order_number}
                        </span>
                        <span className="rounded-full bg-[#F7F7F5] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#111111]">
                          {isPos ? 'POS' : 'Web'}
                        </span>
                        {order.status !== 'pending' &&
                          order.status !== 'rejected' && (
                            <span className="rounded-full bg-[#111111] px-2.5 py-0.5 text-[10px] font-bold text-white">
                              {ORDERS_COPY.acceptedBadge[lang]}
                            </span>
                          )}
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-[#666663]">
                        {formatOrderTime(order.created_at, lang)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPreviewOrder(order)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-1.5 text-[11px] font-bold text-[#111111] transition-colors hover:border-[#111111]/30"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{ORDERS_COPY.preview[lang]}</span>
                    </button>
                  </div>

                  {/* Fulfillment Badge */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#F7F7F5] px-3 py-2 text-xs font-bold text-[#111111]">
                    {order.order_type === 'dine_in' ? (
                      <>
                        <Utensils className="h-3.5 w-3.5 text-[#D92323]" />
                        <span>
                          {ORDERS_COPY.dineIn[lang]}
                          {order.table_number
                            ? ` · ${ORDERS_COPY.table[lang]} ${order.table_number}`
                            : ''}
                        </span>
                      </>
                    ) : order.order_type === 'delivery' ? (
                      <div className="flex flex-col gap-1">
                        <span className="inline-flex items-center gap-1.5">
                          <Bike className="h-3.5 w-3.5 text-[#D92323]" />
                          {ORDERS_COPY.delivery[lang]}
                        </span>
                        {order.customer_phone && (
                          <span
                            dir="ltr"
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#555555]"
                          >
                            <Phone className="h-3 w-3" />
                            {order.customer_phone}
                          </span>
                        )}
                        {order.delivery_address && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#555555]">
                            <MapPin className="h-3 w-3 shrink-0" />
                            {order.delivery_address}
                          </span>
                        )}
                      </div>
                    ) : (
                      <>
                        <ShoppingBag className="h-3.5 w-3.5 text-[#D92323]" />
                        <span>{ORDERS_COPY.takeaway[lang]}</span>
                      </>
                    )}
                  </div>

                  {/* Itemized Breakdown */}
                  <div className="mt-3.5 divide-y divide-[#EBEBE8] border-t border-b border-[#EBEBE8] py-2">
                    {order.items.map((item, idx) => {
                      const primaryLine = formatOrderItemLine({
                        nameFr: item.name_fr,
                        nameAr: item.name_ar,
                        size: item.size,
                        supplements: item.supplements,
                        lang,
                        qty: item.qty,
                      });
                      const secondaryArLine =
                        lang === 'fr' && item.name_ar
                          ? formatOrderItemLine({
                              nameFr: item.name_fr,
                              nameAr: item.name_ar,
                              size: item.size,
                              supplements: item.supplements,
                              lang: 'ar',
                              qty: item.qty,
                            })
                          : '';

                      return (
                        <div key={`${item.item_id}-${idx}`} className="py-2">
                          <div className="flex items-start justify-between gap-2 text-sm">
                            <div className="min-w-0 flex-1">
                              <p
                                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                                className="font-bold text-[#111111]"
                              >
                                {primaryLine}
                              </p>
                              {secondaryArLine && (
                                <p
                                  dir="rtl"
                                  className="mt-0.5 text-xs font-semibold text-[#222222]"
                                >
                                  {secondaryArLine}
                                </p>
                              )}
                            </div>
                            <span className="shrink-0 font-mono text-xs font-extrabold text-[#111111]">
                              {item.line_total} DA
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Totals */}
                  <div className="mt-3 space-y-1">
                    {order.delivery_fee > 0 && (
                      <div className="flex items-center justify-between text-xs text-[#666663]">
                        <span>{ORDERS_COPY.deliveryFee[lang]}</span>
                        <span className="font-bold text-[#111111]">
                          {order.delivery_fee} DA
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#666663]">
                        {ORDERS_COPY.total[lang]}
                      </span>
                      <span className="rounded-full bg-[#111111] px-3 py-1 text-sm font-extrabold text-white">
                        {order.total} DA
                      </span>
                    </div>
                  </div>

                  {order.status === 'rejected' && order.rejection_reason && (
                    <p className="mt-2.5 rounded-xl bg-[#D92323]/5 px-3 py-2 text-xs font-semibold text-[#D92323]">
                      {order.rejection_reason}
                    </p>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="mt-4 flex flex-wrap items-center gap-2 pt-2">
                  {order.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleAction(order.id, () =>
                            onAcceptAndPrint(order)
                          )
                        }
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#111111] px-4 py-2.5 text-xs font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98] disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Printer className="h-3.5 w-3.5" />
                        )}
                        <span>{ORDERS_COPY.acceptPrint[lang]}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectReason(ORDERS_COPY.reasonPresets[0][lang]);
                          setRejectTarget(order);
                        }}
                        className="inline-flex items-center justify-center rounded-full border border-[#D92323]/30 bg-white px-4 py-2.5 text-xs font-bold text-[#D92323] transition-colors hover:bg-[#D92323]/5 disabled:opacity-60"
                      >
                        {ORDERS_COPY.reject[lang]}
                      </button>
                    </>
                  )}

                  {order.status !== 'pending' && (
                    <button
                      type="button"
                      disabled={busyOrderId === order.id}
                      onClick={() =>
                        void handleAction(order.id, () => onReprintOrder(order))
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white px-4 py-2.5 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111]/30 disabled:opacity-60"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>{ORDERS_COPY.reprint[lang]}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setRejectTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-[#EBEBE8] bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-[#111111]">
                {ORDERS_COPY.rejectModalTitle[lang]} ({rejectTarget.order_number})
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F7F5] text-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {ORDERS_COPY.reasonPresets.map((preset) => {
                const label = preset[lang];
                const isSelected = rejectReason === label;
                return (
                  <button
                    key={preset.fr}
                    type="button"
                    onClick={() => setRejectReason(label)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                      isSelected
                        ? 'bg-[#111111] text-white'
                        : 'border border-[#EBEBE8] bg-[#F7F7F5] text-[#111111]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={ORDERS_COPY.rejectCustomPlaceholder[lang]}
              className="mt-3 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="flex-1 rounded-full border border-[#EBEBE8] bg-white py-2.5 text-xs font-bold text-[#111111]"
              >
                {ORDERS_COPY.cancel[lang]}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReject()}
                className="flex-1 rounded-full bg-[#D92323] py-2.5 text-xs font-bold text-white"
              >
                {ORDERS_COPY.rejectConfirm[lang]}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt Visual Preview Modal */}
      {previewOrder && (
        <Suspense fallback={null}>
          <ThermalReceiptTemplate
            order={previewOrder}
            settings={storeSettings}
            lang={lang}
            onClose={() => setPreviewOrder(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
