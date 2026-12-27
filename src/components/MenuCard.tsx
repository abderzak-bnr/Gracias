import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChefHat, Flame, Minus, Plus } from 'lucide-react';
import {
  RESTAURANT_INFO,
  UI_COPY,
  type Language,
  type MenuItem,
} from '../data/menuData';

interface MenuCardProps {
  item: MenuItem;
  lang: Language;
  quantity: number;
  onSelect: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
  onQuickRemove: (item: MenuItem) => void;
}

export const MenuCard: React.FC<MenuCardProps> = ({
  item,
  lang,
  quantity,
  onSelect,
  onQuickAdd,
  onQuickRemove,
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <article
      onClick={() => onSelect(item)}
      className="group relative flex cursor-pointer items-stretch justify-between gap-3.5 rounded-2xl border border-[#EBEBE8] bg-white p-3.5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] transition-all duration-200 hover:border-[#111111]/25 hover:shadow-[0_6px_20px_rgba(17,17,17,0.06)]"
    >
      {/* Left Content */}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          {(item.isChefChoice || item.isSpicy) && (
            <div className="mb-1.5 flex items-center gap-2">
              {item.isChefChoice && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#D92323]/20 bg-white/95 px-2 py-0.5 text-[10px] font-medium text-[#D92323] sm:text-[11px]">
                  <ChefHat className="h-3 w-3 shrink-0" />
                  {UI_COPY.chefChoiceBadge[lang]}
                </span>
              )}
              {item.isSpicy && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#666663]">
                  <Flame className="h-2.5 w-2.5 text-[#D92323]" />
                  {UI_COPY.spicyBadge[lang]}
                </span>
              )}
            </div>
          )}

          <h3 className="font-display text-base font-extrabold tracking-tight text-[#111111] transition-colors group-hover:text-[#D92323] line-clamp-1">
            {item.name[lang]}
          </h3>

          <p className="mt-1 text-xs leading-relaxed text-[#666663] line-clamp-2 sm:text-[13px]">
            {item.description[lang]}
          </p>
        </div>

        {/* Bottom Row: Signature Black Pill Price Tag + Morphing Quick-Add */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="inline-flex shrink-0 items-center rounded-full bg-[#111111] px-3 py-1 text-xs font-extrabold tracking-tight text-white">
            {item.price} {RESTAURANT_INFO.currency[lang]}
          </span>

          <motion.div
            layout
            transition={{ type: 'spring', stiffness: 480, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className={`flex h-9 shrink-0 items-center overflow-hidden rounded-full ${
              quantity > 0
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
                  transition={{ duration: 0.14 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickAdd(item);
                  }}
                  aria-label={`Add ${item.name[lang]}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[#111111] hover:text-white active:scale-90"
                >
                  <Plus className="h-4 w-4" />
                </motion.button>
              ) : (
                <motion.div
                  key="qty-stepper"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.14 }}
                  className="flex h-9 items-center px-0.5"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickRemove(item);
                    }}
                    aria-label={`Remove one ${item.name[lang]}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-90"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[18px] text-center text-xs font-extrabold tabular-nums text-white">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onQuickAdd(item);
                    }}
                    aria-label={`Add one more ${item.name[lang]}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-90"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>

      {/* Right Square Thumbnail */}
      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-[#F7F7F5] shadow-[0_6px_16px_rgba(17,17,17,0.08)] transition-transform duration-200 group-hover:-translate-y-1 active:scale-105 sm:h-32 sm:w-32">
        {!imgError ? (
          <img
            src={item.image}
            alt={item.name[lang]}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover drop-shadow-[0_4px_10px_rgba(17,17,17,0.08)]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#F7F7F5]">
            <span className="font-display text-xs font-bold text-[#111111]">
              Gracias
            </span>
          </div>
        )}
      </div>
    </article>
  );
};
