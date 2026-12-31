import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, X } from 'lucide-react';
import { RESTAURANT_INFO, type Language } from '../data/menuData';
import { formatOrderItemLine } from '../lib/orderFormat';
import type { OrderLineItem } from '../types/order';
import { ReceiptPrinter, type ReceiptPrinterStage } from './ReceiptPrinter';

export interface ReceiptOrderData {
  id: string;
  timestamp: string;
  items: OrderLineItem[];
  total: number;
}

interface OrderReceiptModalProps {
  order: ReceiptOrderData | null;
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
  replayAnimation?: boolean;
}

const MODAL_COPY = {
  close: { fr: 'Fermer', ar: 'إغلاق' },
  replay: { fr: 'Revoir', ar: 'إعادة' },
  orderLabel: { fr: 'Commande', ar: 'طلب رقم' },
  totalLabel: { fr: 'TOTAL', ar: 'المجموع' },
  footerLine: {
    fr: 'Merci pour votre visite !',
    ar: 'شكراً لزيارتكم — Gracias',
  },
  showAtCounter: {
    fr: 'Présentez ce reçu au comptoir',
    ar: 'أظهر هذا الوصل عند الصندوق',
  },
} as const;

interface ReceiptContentProps {
  order: ReceiptOrderData;
  lang: Language;
  replayAnimation: boolean;
  onClose: () => void;
}

const ReceiptContent: React.FC<ReceiptContentProps> = ({
  order,
  lang,
  replayAnimation,
  onClose,
}) => {
  const [replayCount, setReplayCount] = useState(0);
  const [stage, setStage] = useState<ReceiptPrinterStage>(() =>
    replayAnimation ? 'processing' : 'complete'
  );

  useEffect(() => {
    const shouldAnimate = replayAnimation || replayCount > 0;
    if (!shouldAnimate) return;

    const printTimer = setTimeout(() => {
      setStage('printing');
    }, 700);

    const completeTimer = setTimeout(() => {
      setStage('complete');
    }, 700 + 1850);

    return () => {
      clearTimeout(printTimer);
      clearTimeout(completeTimer);
    };
  }, [replayAnimation, replayCount]);

  const handleReplay = () => {
    setStage('processing');
    setReplayCount((c) => c + 1);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 20, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="relative z-10 mx-auto w-full max-w-sm px-4 py-6"
    >
      <ReceiptPrinter.Root
        stage={stage}
        feedMotion={replayAnimation || replayCount > 0 ? 'stepped' : 'smooth'}
        lang={lang}
      >
        <ReceiptPrinter.Machine>
          <ReceiptPrinter.Header>
            <button
              type="button"
              onClick={onClose}
              aria-label={MODAL_COPY.close[lang]}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </ReceiptPrinter.Header>
          <ReceiptPrinter.Screen>
            <ReceiptPrinter.Status />
          </ReceiptPrinter.Screen>
        </ReceiptPrinter.Machine>

        <ReceiptPrinter.Output>
          <ReceiptPrinter.Paper key={`${order.id}-${replayCount}`}>
            {/* Top Brand Mark */}
            <div className="flex flex-col items-center text-center">
              <img
                src="/logo/photo_2026-12-28_17-07-10-Photoroom%20(1).png"
                alt="Gracias"
                width={64}
                height={64}
                loading="eager"
                decoding="async"
                className="h-16 w-16 object-contain"
              />
              <h2 className="mt-1.5 text-base font-extrabold tracking-[0.2em] text-[#111111]">
                GRACIAS
              </h2>
              <p className="mt-0.5 text-[10px] text-[#666663]">
                {RESTAURANT_INFO.address[lang]}
              </p>
            </div>

            <div className="my-3 border-t border-dashed border-[#111111]/30" />

            {/* Order Number & Timestamp */}
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span>
                {MODAL_COPY.orderLabel[lang]} {order.id}
              </span>
              <span className="font-normal text-[#555555]">
                {order.timestamp}
              </span>
            </div>

            <div className="my-3 border-t border-dashed border-[#111111]/30" />

            {/* Itemized List */}
            <div className="space-y-2 text-xs">
              {order.items.map((line) => (
                <div key={line.lineId}>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      dir={lang === 'ar' ? 'rtl' : 'ltr'}
                      className="font-bold text-[#111111]"
                    >
                      {formatOrderItemLine({
                        nameFr: line.item.name.fr,
                        nameAr: line.item.name.ar,
                        size: line.selectedSize,
                        supplements: line.selectedSupplements,
                        lang,
                        qty: line.quantity,
                      })}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-[#111111]">
                      {line.unitTotal * line.quantity}{' '}
                      {RESTAURANT_INFO.currency[lang]}
                    </span>
                  </div>

                  {line.note && (
                    <div className="mt-0.5 ps-3 text-[10px] italic text-[#D92323]">
                      “{line.note}”
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="my-3 border-t border-dashed border-[#111111]/30" />

            {/* Total */}
            <div className="flex items-center justify-between text-sm font-extrabold text-[#111111]">
              <span>{MODAL_COPY.totalLabel[lang]}</span>
              <span className="tabular-nums">
                {order.total} {RESTAURANT_INFO.currency[lang]}
              </span>
            </div>

            <div className="my-3 border-t border-dashed border-[#111111]/30" />

            {/* Friendly Bilingual Footer */}
            <div className="text-center">
              <p className="text-[11px] font-bold text-[#111111]">
                {MODAL_COPY.footerLine[lang]}
              </p>
              <p className="mt-1 text-[10px] text-[#666663]">
                {MODAL_COPY.showAtCounter[lang]}
              </p>
            </div>
          </ReceiptPrinter.Paper>
        </ReceiptPrinter.Output>
      </ReceiptPrinter.Root>

      {/* Bottom Action Bar once complete */}
      <AnimatePresence>
        {stage === 'complete' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2 }}
            className="mt-1 flex items-center justify-center gap-2.5"
          >
            {!replayAnimation && (
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {MODAL_COPY.replay[lang]}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-full bg-[#111111] px-6 py-3 text-sm font-bold text-white shadow-lg ring-1 ring-white/15 transition-transform hover:bg-[#111111]/90 active:scale-[0.98]"
            >
              {MODAL_COPY.close[lang]}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export const OrderReceiptModal: React.FC<OrderReceiptModalProps> = ({
  order,
  lang,
  isOpen,
  onClose,
  replayAnimation = true,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && order && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Receipt ${order.id}`}
        >
          <div
            onClick={onClose}
            className="flex min-h-full items-center justify-center py-4"
          >
            <div onClick={(e) => e.stopPropagation()} className="w-full">
              <ReceiptContent
                key={`${order.id}-${replayAnimation ? 'anim' : 'static'}`}
                order={order}
                lang={lang}
                replayAnimation={replayAnimation}
                onClose={onClose}
              />
            </div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};
