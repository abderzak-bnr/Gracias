import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import {
  Bike,
  Loader2,
  Minus,
  Plus,
  ReceiptText,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { RESTAURANT_INFO, UI_COPY, type Language } from '../data/menuData';
import { formatOrderItemLine } from '../lib/orderFormat';
import type {
  FulfillmentMode,
  OrderLineItem,
  OrderRecord,
} from '../types/order';

/**
 * Configurable delivery fee in DA (displayed when > 0).
 */
export const DELIVERY_FEE = 0;

const DELIVERY_STORAGE_KEY = 'gracias_customer_delivery';

export type OrderDrawerTab = 'current' | 'history';

interface OrderDrawerProps {
  items: OrderLineItem[];
  orderHistory: OrderRecord[];
  lang: Language;
  isOpen: boolean;
  activeTab: OrderDrawerTab;
  deliveryFee?: number;
  lockedMode?: FulfillmentMode;
  isAcceptingOrders?: boolean;
  isSubmitting?: boolean;
  submitError?: string | null;
  onTabChange: (tab: OrderDrawerTab) => void;
  onOpen: () => void;
  onClose: () => void;
  onUpdateQuantity: (lineId: string, delta: number) => void;
  onClear: () => void;
  onCheckout: (payload: {
    fulfillment: FulfillmentMode;
    tableNumber?: string;
    phone?: string;
    address?: string;
    deliveryFee: number;
  }) => void | Promise<void>;
  onViewReceipt: (order: OrderRecord) => void;
  onReorder: (order: OrderRecord) => void;
}

const DRAWER_COPY = {
  tabCurrent: { fr: 'Ma commande', ar: 'طلبي الآن' },
  tabHistory: { fr: 'Mes commandes', ar: 'طلباتي السابقة' },
  dineIn: { fr: 'Sur place', ar: 'في المطعم' },
  delivery: { fr: 'Livraison', ar: 'توصيل' },
  tablePlaceholder: {
    fr: 'N° de table (ex: 5)',
    ar: 'رقم الطاولة (مثال: 5)',
  },
  phonePlaceholder: {
    fr: 'Téléphone (05 / 06 / 07...)',
    ar: 'رقم الهاتف',
  },
  addressPlaceholder: {
    fr: 'Adresse de livraison',
    ar: 'عنوان التوصيل',
  },
  phoneError: {
    fr: 'Entrez un numéro valide (9 à 10 chiffres).',
    ar: 'يرجى إدخال رقم هاتف صحيح (9 إلى 10 أرقام).',
  },
  addressError: {
    fr: 'Veuillez saisir votre adresse de livraison.',
    ar: 'يرجى إدخال عنوان التوصيل.',
  },
  deliveryFeeLabel: { fr: 'Frais de livraison', ar: 'رسوم التوصيل' },
  confirmCta: { fr: 'Confirmer la commande', ar: 'تأكيد الطلب' },
  submittingCta: { fr: 'Envoi en cours...', ar: 'جاري إرسال الطلب...' },
  pausedOrders: {
    fr: 'Les commandes en ligne sont momentanément suspendues.',
    ar: 'الطلبات عبر الإنترنت متوقفة مؤقتاً حالياً.',
  },
  emptyHistoryTitle: {
    fr: 'Aucune commande enregistrée',
    ar: 'لا توجد طلبات سابقة',
  },
  emptyHistorySub: {
    fr: 'Vos commandes confirmées apparaîtront ici.',
    ar: 'ستظهر طلباتك المؤكدة هنا للوصول السريع.',
  },
  viewReceipt: { fr: 'Voir le reçu', ar: 'عرض الوصل' },
  reorder: { fr: 'Recommander', ar: 'إعادة الطلب' },
  tableTag: { fr: 'Table', ar: 'طاولة' },
} as const;

function getInitialTableFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const param = new URLSearchParams(window.location.search).get('table');
  return param ? param.trim() : '';
}

function getSavedDelivery(): { phone: string; address: string } {
  if (typeof window === 'undefined') return { phone: '', address: '' };
  try {
    const raw = window.localStorage.getItem(DELIVERY_STORAGE_KEY);
    if (!raw) return { phone: '', address: '' };
    const parsed = JSON.parse(raw) as { phone?: string; address?: string };
    return {
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      address: typeof parsed.address === 'string' ? parsed.address : '',
    };
  } catch {
    return { phone: '', address: '' };
  }
}

export const OrderDrawer: React.FC<OrderDrawerProps> = ({
  items,
  orderHistory,
  lang,
  isOpen,
  activeTab,
  deliveryFee = DELIVERY_FEE,
  lockedMode,
  isAcceptingOrders = true,
  isSubmitting = false,
  submitError = null,
  onTabChange,
  onOpen,
  onClose,
  onUpdateQuantity,
  onClear,
  onCheckout,
  onViewReceipt,
  onReorder,
}) => {
  const [fulfillment, setFulfillment] = useState<FulfillmentMode>(
    () => lockedMode ?? 'dine-in'
  );
  const [tableNumber, setTableNumber] = useState<string>(getInitialTableFromUrl);
  const [phone, setPhone] = useState<string>(() => getSavedDelivery().phone);
  const [address, setAddress] = useState<string>(
    () => getSavedDelivery().address
  );
  const [phoneError, setPhoneError] = useState('');
  const [addressError, setAddressError] = useState('');

  const totalCount = items.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = items.reduce(
    (sum, line) => sum + line.unitTotal * line.quantity,
    0
  );
  const activeDeliveryFee = fulfillment === 'delivery' ? deliveryFee : 0;
  const grandTotal = subtotal + activeDeliveryFee;

  const prevCountRef = useRef(totalCount);
  const barControls = useAnimationControls();
  const badgeControls = useAnimationControls();

  useEffect(() => {
    const prevCount = prevCountRef.current;
    prevCountRef.current = totalCount;

    if (prevCount > 0 && totalCount > 0 && totalCount !== prevCount && !isOpen) {
      barControls.start({
        scale: [1, 1.015, 1],
        transition: { type: 'tween', duration: 0.18, ease: 'easeOut' },
      });
      badgeControls.start({
        scale: [1, 1.15, 1],
        transition: { type: 'tween', duration: 0.18, ease: 'easeOut' },
      });
    }
  }, [totalCount, isOpen, barControls, badgeControls]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleConfirmSubmit = () => {
    if (items.length === 0) return;

    if (fulfillment === 'delivery') {
      const digitsOnly = phone.replace(/\D/g, '');
      const isPhoneValid = digitsOnly.length >= 9 && digitsOnly.length <= 10;
      const isAddressValid = address.trim().length > 0;

      setPhoneError(isPhoneValid ? '' : DRAWER_COPY.phoneError[lang]);
      setAddressError(isAddressValid ? '' : DRAWER_COPY.addressError[lang]);

      if (!isPhoneValid || !isAddressValid) return;

      try {
        window.localStorage.setItem(
          DELIVERY_STORAGE_KEY,
          JSON.stringify({ phone: phone.trim(), address: address.trim() })
        );
      } catch {
        // Ignore storage quota errors
      }
    }

    setPhoneError('');
    setAddressError('');
    onCheckout({
      fulfillment,
      tableNumber: fulfillment === 'dine-in' ? tableNumber.trim() : undefined,
      phone: fulfillment === 'delivery' ? phone.trim() : undefined,
      address: fulfillment === 'delivery' ? address.trim() : undefined,
      deliveryFee: activeDeliveryFee,
    });
  };

  return (
    <>
      {/* Floating Black Order Bar */}
      <AnimatePresence>
        {totalCount > 0 && !isOpen && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: 'tween', duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-4 bottom-5 z-40 mx-auto max-w-md will-change-transform"
          >
            <motion.button
              type="button"
              onClick={onOpen}
              animate={barControls}
              whileTap={{ scale: 0.98 }}
              className="flex w-full items-center justify-between rounded-full bg-[#D92323] px-4 py-3 text-white shadow-[0_12px_30px_rgba(217,35,35,0.28)] transition-colors hover:bg-[#B91C1C] will-change-transform"
            >
              <div className="flex items-center gap-3">
                <motion.span
                  animate={badgeControls}
                  className="flex h-7 min-w-7 items-center justify-center rounded-full bg-white px-2 text-xs font-extrabold text-[#D92323] will-change-transform"
                >
                  {totalCount}
                </motion.span>
                <span className="font-display text-sm font-bold">
                  {UI_COPY.viewOrder[lang]}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold">
                  {subtotal} {RESTAURANT_INFO.currency[lang]}
                </span>
                <ShoppingBag className="h-4 w-4 text-white/80" />
              </div>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Order Drawer / Bottom Sheet */}
      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={UI_COPY.orderTitle[lang]}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 bg-[#111111]/55 backdrop-blur-xs"
            />

            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 340, damping: 28 }}
              className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#EBEBE8] bg-white shadow-2xl sm:rounded-3xl"
            >
              {/* Top Two-Tab Segmented Header */}
              <div className="border-b border-[#EBEBE8] px-4 pt-4 pb-3 sm:px-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="grid flex-1 grid-cols-2 gap-1 rounded-full bg-[#F7F7F5] p-1">
                    <button
                      type="button"
                      onClick={() => onTabChange('current')}
                      className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                        activeTab === 'current'
                          ? 'bg-[#111111] text-white shadow-xs'
                          : 'text-[#555555] hover:text-[#111111]'
                      }`}
                    >
                      <span>{DRAWER_COPY.tabCurrent[lang]}</span>
                      {totalCount > 0 && (
                        <span
                          className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-extrabold ${
                            activeTab === 'current'
                              ? 'bg-[#D92323] text-white'
                              : 'bg-[#111111]/10 text-[#111111]'
                          }`}
                        >
                          {totalCount}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onTabChange('history')}
                      className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                        activeTab === 'history'
                          ? 'bg-[#111111] text-white shadow-xs'
                          : 'text-[#555555] hover:text-[#111111]'
                      }`}
                    >
                      <span>{DRAWER_COPY.tabHistory[lang]}</span>
                      {orderHistory.length > 0 && (
                        <span
                          className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-extrabold ${
                            activeTab === 'history'
                              ? 'bg-white/20 text-white'
                              : 'bg-[#111111]/10 text-[#111111]'
                          }`}
                        >
                          {orderHistory.length}
                        </span>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close drawer"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F7F7F5] text-[#111111] transition-colors hover:bg-[#EBEBE8]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Tab Body */}
              {activeTab === 'current' ? (
                <>
                  <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                    {items.length === 0 ? (
                      <div className="py-12 text-center text-sm text-[#666663]">
                        {UI_COPY.emptyOrder[lang]}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Clear Cart Row */}
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[#666663]">
                            {totalCount} {UI_COPY.itemsCount[lang]}
                          </span>
                          <button
                            type="button"
                            onClick={onClear}
                            className="inline-flex items-center gap-1 rounded-full border border-[#EBEBE8] px-2.5 py-1 text-[11px] font-semibold text-[#666663] hover:border-[#D92323]/40 hover:text-[#D92323]"
                          >
                            <Trash2 className="h-3 w-3" />
                            {UI_COPY.clearOrder[lang]}
                          </button>
                        </div>

                        {/* Cart Items */}
                        <div className="space-y-2.5">
                          {items.map((line) => (
                            <div
                              key={line.lineId}
                              className="flex items-start justify-between gap-3 rounded-2xl border border-[#EBEBE8] bg-[#F7F7F5]/60 p-3"
                            >
                              <div className="min-w-0 flex-1">
                                <h3
                                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                                  className="font-display text-sm font-bold text-[#111111]"
                                >
                                  {formatOrderItemLine({
                                    nameFr: line.item.name.fr,
                                    nameAr: line.item.name.ar,
                                    size: line.selectedSize,
                                    supplements: line.selectedSupplements,
                                    lang,
                                  })}
                                </h3>

                                {line.note && (
                                  <p className="mt-1 text-xs italic text-[#D92323]">
                                    “{line.note}”
                                  </p>
                                )}

                                <span className="mt-2 inline-flex rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-bold text-white">
                                  {line.unitTotal * line.quantity}{' '}
                                  {RESTAURANT_INFO.currency[lang]}
                                </span>
                              </div>

                              {/* Quantity Controls */}
                              <div className="flex items-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white p-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateQuantity(line.lineId, -1)
                                  }
                                  aria-label="Decrease"
                                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="w-5 text-center text-xs font-extrabold tabular-nums text-[#111111]">
                                  {line.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateQuantity(line.lineId, 1)
                                  }
                                  aria-label="Increase"
                                  className="flex h-7 w-7 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Fulfillment Selector: Locked QR Mode OR Free Choice */}
                        <div className="pt-1">
                          {lockedMode === 'dine-in' ? (
                            <div className="flex items-center justify-between rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-2.5 text-xs font-bold text-[#111111]">
                              <span className="inline-flex items-center gap-2">
                                <Utensils className="h-3.5 w-3.5 text-[#D92323]" />
                                {DRAWER_COPY.dineIn[lang]}
                              </span>
                              <span className="rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                                {DRAWER_COPY.tableTag[lang]} {tableNumber}
                              </span>
                            </div>
                          ) : lockedMode === 'delivery' ? (
                            <div className="flex items-center gap-2 rounded-xl border border-[#D92323]/20 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-bold text-[#D92323]">
                              <Bike className="h-4 w-4 shrink-0" />
                              <span>
                                {lang === 'fr'
                                  ? 'Commande en livraison'
                                  : 'طلب توصيل'}
                              </span>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F7F7F5] p-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setFulfillment('dine-in');
                                  setPhoneError('');
                                  setAddressError('');
                                }}
                                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors ${
                                  fulfillment === 'dine-in'
                                    ? 'bg-[#D92323] text-white shadow-xs'
                                    : 'text-[#666666] hover:text-[#111111]'
                                }`}
                              >
                                <Utensils className="h-3.5 w-3.5" />
                                {DRAWER_COPY.dineIn[lang]}
                              </button>

                              <button
                                type="button"
                                onClick={() => setFulfillment('delivery')}
                                className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-colors ${
                                  fulfillment === 'delivery'
                                    ? 'bg-[#D92323] text-white shadow-xs'
                                    : 'text-[#666666] hover:text-[#111111]'
                                }`}
                              >
                                <Bike className="h-3.5 w-3.5" />
                                {DRAWER_COPY.delivery[lang]}
                              </button>
                            </div>
                          )}

                          {/* Conditional Fulfillment Inputs */}
                          <AnimatePresence mode="wait" initial={false}>
                            {fulfillment === 'dine-in' ? (
                              lockedMode !== 'dine-in' && (
                                <motion.div
                                  key="dine-in-fields"
                                  initial={{ opacity: 0, y: 4 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -4 }}
                                  transition={{ duration: 0.15 }}
                                  className="mt-2.5"
                                >
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={20}
                                    value={tableNumber}
                                    onChange={(e) =>
                                      setTableNumber(e.target.value)
                                    }
                                    placeholder={
                                      DRAWER_COPY.tablePlaceholder[lang]
                                    }
                                    className="w-full touch-manipulation rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-2.5 text-base text-[#111111] placeholder:text-[#666663] focus:border-[#111111] focus:bg-white focus:outline-none"
                                  />
                                </motion.div>
                              )
                            ) : (
                              <motion.div
                                key="delivery-fields"
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                transition={{ duration: 0.15 }}
                                className="mt-2.5 space-y-2.5"
                              >
                                <div>
                                  <input
                                    type="tel"
                                    dir="ltr"
                                    maxLength={20}
                                    value={phone}
                                    onChange={(e) => {
                                      setPhone(e.target.value);
                                      if (phoneError) setPhoneError('');
                                    }}
                                    placeholder={
                                      DRAWER_COPY.phonePlaceholder[lang]
                                    }
                                    className={`w-full touch-manipulation rounded-xl border bg-[#F7F7F5] px-3.5 py-2.5 text-base text-[#111111] placeholder:text-[#666663] focus:bg-white focus:outline-none ${
                                      phoneError
                                        ? 'border-[#D92323]'
                                        : 'border-[#EBEBE8] focus:border-[#111111]'
                                    }`}
                                  />
                                  {phoneError && (
                                    <p className="mt-1 text-[11px] font-medium text-[#D92323]">
                                      {phoneError}
                                    </p>
                                  )}
                                </div>

                                <div>
                                  <input
                                    type="text"
                                    maxLength={250}
                                    value={address}
                                    onChange={(e) => {
                                      setAddress(e.target.value);
                                      if (addressError) setAddressError('');
                                    }}
                                    placeholder={
                                      DRAWER_COPY.addressPlaceholder[lang]
                                    }
                                    className={`w-full touch-manipulation rounded-xl border bg-[#F7F7F5] px-3.5 py-2.5 text-base text-[#111111] placeholder:text-[#666663] focus:bg-white focus:outline-none ${
                                      addressError
                                        ? 'border-[#D92323]'
                                        : 'border-[#EBEBE8] focus:border-[#111111]'
                                    }`}
                                  />
                                  {addressError && (
                                    <p className="mt-1 text-[11px] font-medium text-[#D92323]">
                                      {addressError}
                                    </p>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Sticky Checkout Footer */}
                  {items.length > 0 && (
                    <div className="border-t border-[#EBEBE8] bg-white px-4 py-4 sm:px-6">
                      {activeDeliveryFee > 0 && (
                        <div className="mb-2 flex items-center justify-between text-xs text-[#666663]">
                          <span>{DRAWER_COPY.deliveryFeeLabel[lang]}</span>
                          <span className="font-bold text-[#111111]">
                            {activeDeliveryFee} {RESTAURANT_INFO.currency[lang]}
                          </span>
                        </div>
                      )}

                      {(!isAcceptingOrders || submitError) && (
                        <p className="mb-2.5 text-center text-xs font-medium text-[#D92323]">
                          {!isAcceptingOrders
                            ? DRAWER_COPY.pausedOrders[lang]
                            : submitError}
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={isSubmitting || !isAcceptingOrders}
                        onClick={handleConfirmSubmit}
                        className="flex w-full items-center justify-center gap-2 rounded-full bg-[#D92323] py-3.5 text-sm font-bold text-white transition-all hover:bg-[#B91C1C] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>{DRAWER_COPY.submittingCta[lang]}</span>
                          </>
                        ) : (
                          <span>
                            {DRAWER_COPY.confirmCta[lang]} — {grandTotal}{' '}
                            {RESTAURANT_INFO.currency[lang]}
                          </span>
                        )}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                /* Tab 2: Mes commandes / طلباتي السابقة */
                <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                  {orderHistory.length === 0 ? (
                    <div className="py-12 text-center">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F7F7F5] text-[#666663]">
                        <ReceiptText className="h-5 w-5" />
                      </div>
                      <p className="mt-3 font-display text-sm font-bold text-[#111111]">
                        {DRAWER_COPY.emptyHistoryTitle[lang]}
                      </p>
                      <p className="mt-1 text-xs text-[#666663]">
                        {DRAWER_COPY.emptyHistorySub[lang]}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {orderHistory.map((order) => {
                        const modeBadge =
                          order.fulfillment === 'dine-in'
                            ? order.tableNumber
                              ? `${DRAWER_COPY.dineIn[lang]} • ${DRAWER_COPY.tableTag[lang]} ${order.tableNumber}`
                              : DRAWER_COPY.dineIn[lang]
                            : DRAWER_COPY.delivery[lang];

                        const summaryText = order.items
                          .map(
                            (l) =>
                              `${l.quantity}× ${l.item.name[lang]}${
                                l.selectedSize ? ` (${l.selectedSize})` : ''
                              }`
                          )
                          .join(' · ');

                        return (
                          <div
                            key={order.id}
                            className="rounded-2xl border border-[#EBEBE8] bg-white p-3.5 shadow-[0_1px_4px_rgba(17,17,17,0.03)]"
                          >
                            {/* Top Row */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs font-extrabold text-[#111111]">
                                    {order.id}
                                  </span>
                                  <span className="rounded-full bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-bold text-[#555555]">
                                    {modeBadge}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-[#666663]">
                                  {order.timestamp}
                                </p>
                              </div>

                              <span className="shrink-0 rounded-full bg-[#111111] px-2.5 py-0.5 text-xs font-extrabold text-white">
                                {order.total} {RESTAURANT_INFO.currency[lang]}
                              </span>
                            </div>

                            {/* 1-2 line Dish Summary */}
                            <p className="mt-2 text-xs leading-relaxed text-[#555555] line-clamp-2">
                              {summaryText}
                            </p>

                            {/* Actions */}
                            <div className="mt-3 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onViewReceipt(order)}
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white px-3 py-2 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111]/30 hover:bg-[#F7F7F5]"
                              >
                                <ReceiptText className="h-3.5 w-3.5" />
                                {DRAWER_COPY.viewReceipt[lang]}
                              </button>
                              <button
                                type="button"
                                onClick={() => onReorder(order)}
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#111111] px-3 py-2 text-xs font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98]"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                {DRAWER_COPY.reorder[lang]}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
