import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Minus, Plus } from 'lucide-react';
import {
  BEST_SELLER_STRIP_IDS,
  RESTAURANT_INFO,
  UI_COPY,
  type Language,
  type MenuItem,
} from '../data/menuData';
import type { OrderLineItem } from '../types/order';

interface BestSellersStripProps {
  lang: Language;
  items: MenuItem[];
  bestSellerIds: string[];
  orderItems: OrderLineItem[];
  onSelect: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
  onQuickRemove: (item: MenuItem) => void;
}

export const BestSellersStrip: React.FC<BestSellersStripProps> = ({
  lang,
  items,
  bestSellerIds,
  orderItems,
  onSelect,
  onQuickAdd,
  onQuickRemove,
}) => {
  const [failedUrls, setFailedUrls] = useState<Record<string, string>>({});
  const [loadedUrls, setLoadedUrls] = useState<Record<string, string>>({});

  const idsToUse =
    bestSellerIds.length > 0 ? bestSellerIds : [...BEST_SELLER_STRIP_IDS];

  const curatedItems = idsToUse
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is MenuItem => Boolean(item));

  if (curatedItems.length === 0) return null;

  return (
    <section
      aria-label={UI_COPY.bestSellersStripTitle[lang]}
      className="mx-auto max-w-6xl pt-5 pb-1"
    >
      {/* Compact Header with #D92323 red dot */}
      <div className="mb-3 flex items-center gap-2 px-4 sm:px-6">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[#D92323]" />
        <h2 className="font-display text-sm font-extrabold tracking-tight text-[#111111] sm:text-base">
          {UI_COPY.bestSellersStripTitle[lang]}
        </h2>
      </div>

      {/* Horizontal Snap-Scroll Strip */}
      <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:px-6">
        {curatedItems.map((item, idx) => {
          const isSoldOut = item.isAvailable === false;
          const isAboveFold = idx < 4;
          const quantity = orderItems
            .filter((line) => line.item.id === item.id)
            .reduce((sum, line) => sum + line.quantity, 0);

          return (
            <article
              key={item.id}
              onClick={() => {
                if (!isSoldOut) onSelect(item);
              }}
              className={`group relative flex w-[155px] shrink-0 snap-start flex-col justify-between rounded-2xl border bg-[#FFFFFF] p-2.5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all duration-200 ${
                isSoldOut
                  ? 'cursor-default border-[#EBEBE8]'
                  : quantity >= 1
                    ? 'cursor-pointer border-[#D92323]/35 hover:shadow-[0_6px_18px_rgba(17,17,17,0.06)]'
                    : 'cursor-pointer border-[#EBEBE8] hover:border-[#D92323]/30 hover:shadow-[0_6px_18px_rgba(17,17,17,0.06)]'
              }`}
            >
              <div>
                <div className="relative h-24 w-full overflow-hidden rounded-xl bg-[#FFFFFF]">
                  {item.image && failedUrls[item.id] !== item.image ? (
                    <>
                      {loadedUrls[item.id] !== item.image && (
                        <div className="absolute inset-0 animate-pulse bg-[#F7F7F5]" />
                      )}
                      <img
                        key={item.image}
                        src={item.image}
                        alt={item.name[lang]}
                        loading={isAboveFold ? 'eager' : 'lazy'}
                        fetchPriority={isAboveFold ? 'high' : undefined}
                        decoding="async"
                        onLoad={() =>
                          setLoadedUrls((prev) => ({
                            ...prev,
                            [item.id]: item.image,
                          }))
                        }
                        onError={() =>
                          setFailedUrls((prev) => ({
                            ...prev,
                            [item.id]: item.image,
                          }))
                        }
                        className={`h-full w-full object-cover object-center transition-opacity duration-300 ${
                          loadedUrls[item.id] === item.image
                            ? isSoldOut
                              ? 'opacity-55 grayscale'
                              : 'opacity-100 group-hover:scale-105'
                            : 'opacity-0'
                        }`}
                      />
                    </>
                  ) : (
                    <div
                      className={`flex h-full w-full items-center justify-center bg-[#F7F7F5] ${
                        isSoldOut ? 'opacity-55' : ''
                      }`}
                    >
                      <span className="font-display text-[11px] font-bold text-[#666666]">
                        Gracias
                      </span>
                    </div>
                  )}

                  {isSoldOut && (
                    <span className="absolute top-2 start-2 z-10 inline-flex items-center gap-1 rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D92323]" />
                      {UI_COPY.soldOutBadge[lang]}
                    </span>
                  )}
                </div>

                <h3
                  className={`mt-2.5 truncate font-display text-sm font-bold tracking-tight transition-colors ${
                    isSoldOut
                      ? 'text-[#666663]'
                      : 'text-[#111111] group-hover:text-[#D92323]'
                  }`}
                >
                  {item.name[lang]}
                </h3>
              </div>

              {/* Fixed Single-Row Bottom Bar */}
              <div className="mt-2 flex min-h-[32px] items-center justify-between gap-1.5">
                <span
                  className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold tracking-tight tabular-nums ${
                    isSoldOut
                      ? 'border-[#EBEBE8] bg-[#F7F7F5] text-[#666666]'
                      : 'border-[#D92323]/15 bg-[#FEF2F2] text-[#D92323]'
                  }`}
                >
                  {item.price} {RESTAURANT_INFO.currency[lang]}
                </span>

                {!isSoldOut && (
                  <motion.div
                  layout
                  transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                  onClick={(e) => e.stopPropagation()}
                  className={`flex shrink-0 items-center overflow-hidden rounded-full shadow-sm ${
                    quantity >= 1
                      ? 'h-8 bg-[#D92323] text-white'
                      : 'h-9 bg-[#D92323] text-white hover:bg-[#B91C1C]'
                  }`}
                >
                  <AnimatePresence mode="popLayout" initial={false}>
                    {quantity === 0 ? (
                      <motion.button
                        key="add-single"
                        type="button"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        transition={{ duration: 0.12 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(item);
                        }}
                        aria-label={`Add ${item.name[lang]}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D92323] text-white transition-colors hover:bg-[#B91C1C] active:scale-95"
                      >
                        <Plus className="h-4 w-4" />
                      </motion.button>
                    ) : (
                      <motion.div
                        key="qty-stepper"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.12 }}
                        className="flex h-8 items-center gap-0.5 px-1 text-xs font-bold"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickRemove(item);
                          }}
                          aria-label={`Remove one ${item.name[lang]}`}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-90"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[14px] text-center text-xs font-bold tabular-nums text-white">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickAdd(item);
                          }}
                          aria-label={`Add one more ${item.name[lang]}`}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-90"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  </motion.div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
