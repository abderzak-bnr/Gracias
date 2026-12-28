import React, { useMemo, useState } from 'react';
import {
  Bike,
  Check,
  Eye,
  Loader2,
  MapPin,
  Phone,
  Printer,
  ShoppingBag,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ThermalReceiptTemplate } from '../../components/admin/ThermalReceiptTemplate';
import type {
  AdminLanguage,
  AdminOrder,
  AdminOrderStatus,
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
  onCompleteOrder: (orderId: string) => Promise<void>;
  onReprintOrder: (order: AdminOrder) => Promise<void>;
}

type FilterStatus = 'pending' | 'accepted' | 'completed' | 'rejected';

const ORDERS_COPY = {
  soundOn: { fr: 'Son actif', ar: 'الصوت مفعّل' },
  soundOff: { fr: 'Activer le son', ar: 'تفعيل الصوت' },
  tabs: {
    pending: { fr: 'En attente', ar: 'في الانتظار' },
    accepted: { fr: 'En préparation', ar: 'قيد التحضير' },
    completed: { fr: 'Terminées', ar: 'مكتملة' },
    rejected: { fr: 'Refusées', ar: 'مرفوضة' },
  },
  empty: {
    fr: 'Aucune commande dans cette catégorie.',
    ar: 'لا توجد طلبات في هذه القائمة.',
  },
  acceptPrint: { fr: 'Accepter & Imprimer', ar: 'قبول وطباعة الوصل' },
  reject: { fr: 'Refuser', ar: 'رفض' },
  markDone: { fr: 'Marquer terminée', ar: 'إكمال الطلب' },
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
  onCompleteOrder,
  onReprintOrder,
}) => {
  const [activeStatus, setActiveStatus] = useState<FilterStatus>('pending');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminOrder | null>(null);
  const [rejectReason, setRejectReason] = useState<string>(
    ORDERS_COPY.reasonPresets[0].fr
  );
  const [previewOrder, setPreviewOrder] = useState<AdminOrder | null>(null);

  const counts = useMemo(() => {
    const map: Record<FilterStatus, number> = {
      pending: 0,
      accepted: 0,
      completed: 0,
      rejected: 0,
    };
    for (const o of orders) {
      if (o.status === 'pending') map.pending += 1;
      else if (o.status === 'accepted' || o.status === 'preparing' || o.status === 'ready')
        map.accepted += 1;
      else if (o.status === 'completed') map.completed += 1;
      else if (o.status === 'rejected') map.rejected += 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (activeStatus === 'accepted') {
        return (
          o.status === 'accepted' ||
          o.status === 'preparing' ||
          o.status === 'ready'
        );
      }
      return o.status === (activeStatus as AdminOrderStatus);
    });
  }, [orders, activeStatus]);

  const handleAction = async (orderId: string, fn: () => Promise<void>) => {
    setBusyOrderId(orderId);
    try {
      await fn();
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
          {(
            ['pending', 'accepted', 'completed', 'rejected'] as FilterStatus[]
          ).map((status) => {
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
                    {order.items.map((item, idx) => (
                      <div key={`${item.item_id}-${idx}`} className="py-2">
                        <div className="flex items-start justify-between gap-2 text-sm">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-[#111111]">
                              {item.qty}×{' '}
                              {lang === 'ar' && item.name_ar
                                ? item.name_ar
                                : item.name_fr}
                              {item.size ? ` (${item.size})` : ''}
                            </p>
                            {lang === 'fr' && item.name_ar && (
                              <p
                                dir="rtl"
                                className="text-xs font-medium text-[#666663]"
                              >
                                {item.name_ar}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-xs font-extrabold text-[#111111]">
                            {item.line_total} DA
                          </span>
                        </div>

                        {item.supplements && item.supplements.length > 0 && (
                          <div className="mt-1 space-y-0.5 ps-4 text-xs text-[#666663]">
                            {item.supplements.map((sup) => (
                              <div key={sup.id}>
                                + {lang === 'ar' ? sup.name_ar : sup.name_fr} (
                                {sup.price} DA)
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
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

                  {(order.status === 'accepted' ||
                    order.status === 'preparing' ||
                    order.status === 'ready') && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleAction(order.id, () =>
                            onCompleteOrder(order.id)
                          )
                        }
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#111111] px-4 py-2.5 text-xs font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98] disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>{ORDERS_COPY.markDone[lang]}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onReprintOrder(order)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white px-4 py-2.5 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111]/30"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>{ORDERS_COPY.reprint[lang]}</span>
                      </button>
                    </>
                  )}

                  {(order.status === 'completed' ||
                    order.status === 'rejected') && (
                    <button
                      type="button"
                      onClick={() => void onReprintOrder(order)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white px-4 py-2.5 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111]/30"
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
      <ThermalReceiptTemplate
        order={previewOrder}
        settings={storeSettings}
        lang={lang}
        onClose={() => setPreviewOrder(null)}
      />
    </div>
  );
};
