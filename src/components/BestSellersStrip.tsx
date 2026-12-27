import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  BEST_SELLER_STRIP_IDS,
  MENU_ITEMS,
  RESTAURANT_INFO,
  UI_COPY,
  type Language,
  type MenuItem,
} from '../data/menuData';

interface BestSellersStripProps {
  lang: Language;
  onSelect: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

export const BestSellersStrip: React.FC<BestSellersStripProps> = ({
  lang,
  onSelect,
  onQuickAdd,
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
        {curatedItems.map((item) => (
          <article
            key={item.id}
            onClick={() => onSelect(item)}
            className="group flex w-[155px] shrink-0 snap-start cursor-pointer flex-col justify-between rounded-2xl border border-[#EBEBE8] bg-white p-2.5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] transition-all duration-200 hover:border-[#111111]/25 hover:shadow-[0_6px_18px_rgba(17,17,17,0.06)]"
          >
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

              <h3 className="mt-2.5 font-display text-sm font-extrabold tracking-tight text-[#111111] transition-colors group-hover:text-[#D92323] line-clamp-1">
                {item.name[lang]}
              </h3>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                {item.price} {RESTAURANT_INFO.currency[lang]}
              </span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickAdd(item);
                }}
                aria-label={`Add ${item.name[lang]}`}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white active:scale-90"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
