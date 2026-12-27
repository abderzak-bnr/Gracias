import React, { useState } from 'react';
import {
  BEST_SELLER_STRIP_IDS,
  MENU_ITEMS,
  RESTAURANT_INFO,
  UI_COPY,
  type Language,
  type MenuItem,
} from '../data/menuData';
import type { OrderLineItem } from '../types/order';

interface BestSellersStripProps {
  lang: Language;
  orderItems: OrderLineItem[];
  onSelect: (item: MenuItem) => void;
}

export const BestSellersStrip: React.FC<BestSellersStripProps> = ({
  lang,
  orderItems,
  onSelect,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const curatedItems = BEST_SELLER_STRIP_IDS.map((id) =>
    MENU_ITEMS.find((item) => item.id === id)
  ).filter((item): item is MenuItem => Boolean(item));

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
              {/* Red Circular Quantity Badge */}
              {quantity >= 1 && (
                <span className="absolute top-2 end-2 z-10 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#D92323] px-1 text-[11px] font-bold tabular-nums text-white shadow-sm ring-2 ring-white">
                  {quantity}
                </span>
              )}

              <div>
                <div className="relative h-24 w-full overflow-hidden rounded-xl bg-[#F7F7F5] shadow-[0_4px_12px_rgba(17,17,17,0.06)]">
                  {!failedImages[item.id] ? (
                    <img
                      src={item.image}
                      alt={item.name[lang]}
                      loading="lazy"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.id]: true }))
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

              <div className="mt-2 flex items-center">
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[#111111] px-2.5 py-1 text-[11px] font-bold tracking-tight text-white">
                  {item.price} {RESTAURANT_INFO.currency[lang]}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
