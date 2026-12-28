import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChefHat, Minus, Plus } from 'lucide-react';
import {
  RESTAURANT_INFO,
  UI_COPY,
  type Language,
  type MenuItem,
} from '../data/menuData';
import type { OrderLineItem } from '../types/order';

interface MenuCardProps {
  item: MenuItem;
  lang: Language;
  orderItems: OrderLineItem[];
  onSelect: (item: MenuItem, initialSize?: 'M' | 'L' | 'XL') => void;
  onQuickAdd: (item: MenuItem, selectedSize?: 'M' | 'L' | 'XL') => void;
  onQuickRemove: (item: MenuItem, selectedSize?: 'M' | 'L' | 'XL') => void;
}

export const MenuCard: React.FC<MenuCardProps> = ({
  item,
  lang,
  orderItems,
  onSelect,
  onQuickAdd,
  onQuickRemove,
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<'M' | 'L' | 'XL' | undefined>(
    () => item.sizes?.[0]?.label
  );
  const showImage = Boolean(item.image) && failedUrl !== item.image;

  const activeSizeObj = item.sizes?.find((s) => s.label === selectedSize);
  const displayPrice = activeSizeObj ? activeSizeObj.price : item.price;

  const totalItemQuantity = orderItems
    .filter((line) => line.item.id === item.id)
    .reduce((sum, line) => sum + line.quantity, 0);

  const activeQuantity = item.sizes
    ? orderItems
        .filter(
          (line) =>
            line.item.id === item.id && line.selectedSize === selectedSize
        )
        .reduce((sum, line) => sum + line.quantity, 0)
    : totalItemQuantity;

  return (
    <article
      onClick={() => onSelect(item, selectedSize)}
      className={`group relative flex cursor-pointer flex-col justify-between rounded-2xl border bg-white p-2.5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] transition-all duration-200 hover:shadow-[0_6px_20px_rgba(17,17,17,0.06)] ${
        totalItemQuantity >= 1
          ? 'border-[#111111]/35'
          : 'border-[#EBEBE8] hover:border-[#111111]/25'
      }`}
    >
      {/* Top: Image Container (~60%) */}
      <div>
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F7F7F5] shadow-[0_6px_16px_rgba(17,17,17,0.08)]">
          {showImage ? (
            <img
              key={item.image}
              src={item.image}
              alt={item.name[lang]}
              loading="lazy"
              onError={() => setFailedUrl(item.image)}
              className="h-full w-full object-cover drop-shadow-[0_4px_10px_rgba(17,17,17,0.08)] transition-transform duration-200 group-hover:-translate-y-1 active:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#F7F7F5]">
              <span className="font-display text-xs font-bold text-[#111111]">
                Gracias
              </span>
            </div>
          )}

          {item.isChefChoice && (
            <span className="absolute top-2 start-2 z-10 inline-flex items-center gap-1 rounded-full border border-[#D92323]/20 bg-white/95 px-2 py-0.5 text-[10px] font-medium text-[#D92323] shadow-xs">
              <ChefHat className="h-3 w-3 shrink-0" />
              {UI_COPY.chefChoiceBadge[lang]}
            </span>
          )}
        </div>

        {/* Bold 1-line Dish Title */}
        <h3 className="mt-2.5 truncate font-display text-sm font-bold tracking-tight text-[#111111] transition-colors group-hover:text-[#D92323]">
          {item.name[lang]}
        </h3>

        {/* Inline M / L / XL Size Selector for Tacos */}
        {item.sizes && item.sizes.length > 0 && (
          <div
            className="mt-2 grid grid-cols-3 gap-1 rounded-full bg-[#F7F7F5] p-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            {item.sizes.map((size) => {
              const isSelected = size.label === selectedSize;
              return (
                <button
                  key={size.label}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSize(size.label);
                  }}
                  className={`rounded-full py-1 text-[11px] font-bold transition-colors ${
                    isSelected
                      ? 'bg-[#111111] text-white shadow-xs'
                      : 'text-[#555555] hover:text-[#111111]'
                  }`}
                >
                  {size.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom: Fixed Single-Row Bar (Zero Layout Shift) */}
      <div className="mt-2.5 flex min-h-[32px] items-center justify-between gap-1">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[#111111] px-2 py-1 text-[11px] font-bold tracking-tight text-white">
          {displayPrice} {RESTAURANT_INFO.currency[lang]}
        </span>

        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 34 }}
          onClick={(e) => e.stopPropagation()}
          className={`flex h-8 shrink-0 items-center overflow-hidden rounded-full ${
            activeQuantity >= 1
              ? 'bg-[#111111] text-white shadow-xs'
              : 'border border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]'
          }`}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {activeQuantity === 0 ? (
              <motion.button
                key="add-single"
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.12 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickAdd(item, selectedSize);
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
                    onQuickRemove(item, selectedSize);
                  }}
                  aria-label={`Remove one ${item.name[lang]}`}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-90"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="min-w-[14px] text-center text-xs font-bold tabular-nums text-white">
                  {activeQuantity}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickAdd(item, selectedSize);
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
};
