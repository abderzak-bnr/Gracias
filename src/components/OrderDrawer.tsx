import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { RESTAURANT_INFO, UI_COPY, type Language } from '../data/menuData';
import type { OrderLineItem } from '../types/order';

interface OrderDrawerProps {
  items: OrderLineItem[];
  lang: Language;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onUpdateQuantity: (lineId: string, delta: number) => void;
  onClear: () => void;
}

export const OrderDrawer: React.FC<OrderDrawerProps> = ({
  items,
  lang,
  isOpen,
  onOpen,
  onClose,
  onUpdateQuantity,
  onClear,
}) => {
  const [isConfirmed, setIsConfirmed] = useState(false);

  const totalCount = items.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = items.reduce(
    (sum, line) => sum + line.unitTotal * line.quantity,
    0
  );

  const handleClose = () => {
    setIsConfirmed(false);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <>
      {/* Floating Black Order Bar */}
      <AnimatePresence>
        {totalCount > 0 && !isOpen && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="fixed inset-x-4 bottom-5 z-40 mx-auto max-w-md"
          >
            <motion.button
              key={totalCount}
              type="button"
              onClick={onOpen}
              initial={{ scale: 1.04 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 520, damping: 24 }}
              className="flex w-full items-center justify-between rounded-full bg-[#111111] px-4 py-3 text-white shadow-[0_12px_30px_rgba(17,17,17,0.28)] transition-transform hover:scale-[1.01] active:scale-[0.98]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-[#D92323] px-2 text-xs font-extrabold text-white">
                  {totalCount}
                </span>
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
              onClick={handleClose}
              className="fixed inset-0 bg-[#111111]/55 backdrop-blur-xs"
            />

            <motion.div
              initial={{ y: 50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 50, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 340, damping: 28 }}
              className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#EBEBE8] bg-white shadow-2xl sm:rounded-3xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#EBEBE8] px-5 py-4 sm:px-6">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#111111]">
                    {UI_COPY.orderTitle[lang]}
                  </h2>
                  <p className="text-xs text-[#666663]">
                    {UI_COPY.orderSubtitle[lang]}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {items.length > 0 && (
                    <button
                      type="button"
                      onClick={onClear}
                      className="inline-flex items-center gap-1 rounded-full border border-[#EBEBE8] px-3 py-1.5 text-xs font-semibold text-[#666663] hover:border-[#D92323]/40 hover:text-[#D92323]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {UI_COPY.clearOrder[lang]}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Close drawer"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F7F5] text-[#111111]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6">
                {items.length === 0 ? (
                  <div className="py-12 text-center text-sm text-[#666663]">
                    {UI_COPY.emptyOrder[lang]}
                  </div>
                ) : isConfirmed ? (
                  <motion.div
                    initial={{ scale: 0.96, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="rounded-2xl border border-[#EBEBE8] bg-[#F7F7F5] p-6 text-center"
                  >
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#D92323] text-white">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 font-display text-lg font-extrabold text-[#111111]">
                      {UI_COPY.orderConfirmedTitle[lang]}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#666663]">
                      {UI_COPY.orderConfirmedText[lang]}
                    </p>

                    <div className="mt-5 space-y-2 border-t border-[#EBEBE8] pt-4 text-start">
                      {items.map((line) => (
                        <div
                          key={line.lineId}
                          className="flex items-start justify-between text-sm"
                        >
                          <span className="font-semibold text-[#111111]">
                            {line.quantity}× {line.item.name[lang]}
                            {line.selectedSize && (
                              <span className="ms-1.5 inline-flex items-center rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold text-white">
                                {line.selectedSize}
                              </span>
                            )}
                          </span>
                          <span className="font-bold text-[#111111]">
                            {line.unitTotal * line.quantity}{' '}
                            {RESTAURANT_INFO.currency[lang]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                ) : (
                  <div className="space-y-3">
                    {items.map((line) => (
                      <div
                        key={line.lineId}
                        className="flex items-start justify-between gap-3 rounded-2xl border border-[#EBEBE8] bg-[#F7F7F5]/60 p-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-sm font-bold text-[#111111]">
                              {line.item.name[lang]}
                            </h3>
                            {line.selectedSize && (
                              <span className="inline-flex shrink-0 items-center rounded-full border border-[#EBEBE8] bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#111111]">
                                {line.selectedSize}
                              </span>
                            )}
                          </div>

                          {line.selectedSupplements.length > 0 && (
                            <p className="mt-1 text-xs text-[#666663]">
                              +{' '}
                              {line.selectedSupplements
                                .map((s) => s.name[lang])
                                .join(', ')}
                            </p>
                          )}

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
                            onClick={() => onUpdateQuantity(line.lineId, -1)}
                            aria-label="Decrease"
                            className="flex h-7 w-7 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center text-xs font-extrabold text-[#111111]">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(line.lineId, 1)}
                            aria-label="Increase"
                            className="flex h-7 w-7 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              {items.length > 0 && (
                <div className="border-t border-[#EBEBE8] bg-white px-5 py-4 sm:px-6">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-medium text-[#666663]">
                      {UI_COPY.totalLabel[lang]} ({totalCount}{' '}
                      {UI_COPY.itemsCount[lang]})
                    </span>
                    <span className="rounded-full bg-[#111111] px-3.5 py-1 text-sm font-extrabold text-white">
                      {subtotal} {RESTAURANT_INFO.currency[lang]}
                    </span>
                  </div>

                  {!isConfirmed ? (
                    <button
                      type="button"
                      onClick={() => setIsConfirmed(true)}
                      className="w-full rounded-full bg-[#111111] py-3.5 text-sm font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98]"
                    >
                      {UI_COPY.confirmOrder[lang]}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleClose}
                      className="w-full rounded-full border border-[#111111] bg-white py-3 text-sm font-bold text-[#111111] transition-colors hover:bg-[#F7F7F5]"
                    >
                      OK
                    </button>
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
