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
        {curatedItems.map((item) => {
          const quantity = orderItems
            .filter((line) => line.item.id === item.id)
            .reduce((sum, line) => sum + line.quantity, 0);

          return (
            <article
              key={item.id}
              onClick={() => onSelect(item)}
              className={`group relative flex w-[155px] shrink-0 snap-start cursor-pointer flex-col justify-between rounded-2xl border bg-white p-2.5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] transition-all duration-200 hover:shadow-[0_6px_18px_rgba(17,17,17,0.06)] ${
                quantity >= 1
                  ? 'border-[#111111]/35'
                  : 'border-[#EBEBE8] hover:border-[#111111]/25'
              }`}
            >
              <div>
                <div className="relative h-24 w-full overflow-hidden rounded-xl bg-[#F7F7F5] shadow-[0_4px_12px_rgba(17,17,17,0.06)]">
                  {item.image && failedUrls[item.id] !== item.image ? (
                    <img
                      key={item.image}
                      src={item.image}
                      alt={item.name[lang]}
                      loading="lazy"
                      onError={() =>
                        setFailedUrls((prev) => ({
                          ...prev,
                          [item.id]: item.image,
                        }))
                      }
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#F7F7F5]">
                      <span className="font-display text-[11px] font-bold text-[#111111]">
                        Gracias
                      </span>
                    </div>
                  )}
                </div>

                <h3 className="mt-2.5 truncate font-display text-sm font-bold tracking-tight text-[#111111] transition-colors group-hover:text-[#D92323]">
                  {item.name[lang]}
                </h3>
              </div>

              {/* Fixed Single-Row Bottom Bar */}
              <div className="mt-2 flex min-h-[32px] items-center justify-between gap-1.5">
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[#111111] px-2.5 py-1 text-[11px] font-bold tracking-tight text-white">
                  {item.price} {RESTAURANT_INFO.currency[lang]}
                </span>

                <motion.div
                  layout
                  transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                  onClick={(e) => e.stopPropagation()}
                  className={`flex h-8 shrink-0 items-center overflow-hidden rounded-full ${
                    quantity >= 1
                      ? 'bg-[#111111] text-white shadow-xs'
                      : 'border border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]'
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
                          onQuickAdd(item);
                        }}
                        aria-label={`Add ${item.name[lang]}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[#111111] hover:text-white active:scale-90"
                      >
                        <Plus className="h-3.5 w-3.5" />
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
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
