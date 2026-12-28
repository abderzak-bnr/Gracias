import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChefHat, Minus, Plus, X } from 'lucide-react';
import {
  RESTAURANT_INFO,
  UI_COPY,
  type Language,
  type MenuItem,
  type SupplementOption,
} from '../data/menuData';

interface ItemModalProps {
  item: MenuItem | null;
  initialSize?: 'M' | 'L' | 'XL';
  lang: Language;
  onClose: () => void;
  onAddToOrder: (
    item: MenuItem,
    quantity: number,
    selectedSupplements: SupplementOption[],
    note: string,
    selectedSize?: 'M' | 'L' | 'XL'
  ) => void;
}

interface ItemModalContentProps {
  item: MenuItem;
  initialSize?: 'M' | 'L' | 'XL';
  lang: Language;
  onClose: () => void;
  onAddToOrder: ItemModalProps['onAddToOrder'];
}

const ItemModalContent: React.FC<ItemModalContentProps> = ({
  item,
  initialSize,
  lang,
  onClose,
  onAddToOrder,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState<'M' | 'L' | 'XL' | undefined>(
    () => initialSize ?? item.sizes?.[0]?.label
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(item.image) && failedUrl !== item.image;

  const toggleSupplement = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const basePrice =
    item.sizes?.find((s) => s.label === selectedSize)?.price ?? item.price;

  const selectedSupplements =
    item.supplements?.filter(
      (sup) => sup.isAvailable !== false && selectedIds.includes(sup.id)
    ) ?? [];

  const supplementsTotal = selectedSupplements.reduce(
    (sum, sup) => sum + sup.price,
    0
  );
  const totalPrice = (basePrice + supplementsTotal) * quantity;

  const handleConfirm = () => {
    onAddToOrder(item, quantity, selectedSupplements, note.trim(), selectedSize);
    onClose();
  };

  return (
    <motion.div
      initial={{ y: 40, opacity: 0, scale: 0.98 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 40, opacity: 0, scale: 0.98 }}
      transition={{ type: 'spring', damping: 28, stiffness: 340 }}
      className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#EBEBE8] bg-white shadow-2xl sm:rounded-3xl"
    >
      {/* Image Header */}
      <div className="relative h-56 w-full shrink-0 bg-[#F7F7F5] sm:h-64">
        {showImage ? (
          <img
            key={item.image}
            src={item.image}
            alt={item.name[lang]}
            onError={() => setFailedUrl(item.image)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#F7F7F5]">
            <span className="font-display text-sm font-bold text-[#111111]">
              Gracias
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-3.5 end-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#111111] shadow-md backdrop-blur-sm transition-transform hover:scale-105"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 sm:p-6">
        {item.isChefChoice && (
          <div className="mb-3">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#D92323]/20 bg-white/95 px-2.5 py-0.5 text-[11px] font-medium text-[#D92323]">
              <ChefHat className="h-3 w-3 shrink-0" />
              {UI_COPY.chefChoiceBadge[lang]}
            </span>
            <p className="mt-1.5 text-xs font-medium text-[#555555]">
              {(item.chefNote ?? UI_COPY.chefChoiceDefaultNote)[lang]}
            </p>
          </div>
        )}

        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl">
            {item.name[lang]}
          </h2>
          <span className="shrink-0 rounded-full bg-[#111111] px-3.5 py-1 text-sm font-extrabold text-white">
            {basePrice} {RESTAURANT_INFO.currency[lang]}
          </span>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-[#666663]">
          {item.description[lang]}
        </p>

        {/* M / L / XL Size Selector */}
        {item.sizes && item.sizes.length > 0 && (
          <div className="mt-5">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#111111]">
              {UI_COPY.sizeTitle[lang]}
            </h3>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {item.sizes.map((size) => {
                const isSelected = size.label === selectedSize;
                return (
                  <button
                    key={size.label}
                    type="button"
                    onClick={() => setSelectedSize(size.label)}
                    className={`flex flex-col items-center justify-center rounded-2xl border py-2.5 transition-colors ${
                      isSelected
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]/30'
                    }`}
                  >
                    <span className="font-display text-sm font-extrabold">
                      {size.label}
                    </span>
                    <span
                      className={`mt-0.5 text-[11px] font-semibold ${
                        isSelected ? 'text-white/80' : 'text-[#666663]'
                      }`}
                    >
                      {size.price} {RESTAURANT_INFO.currency[lang]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {item.supplements && item.supplements.length > 0 && (
          <div className="mt-6">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#111111]">
              {UI_COPY.supplementsTitle[lang]}
            </h3>
            <div className="mt-2.5 divide-y divide-[#EBEBE8] rounded-2xl border border-[#EBEBE8] bg-[#F7F7F5]/60">
              {item.supplements.map((sup) => {
                const isSupSoldOut = sup.isAvailable === false;
                const isChecked = !isSupSoldOut && selectedIds.includes(sup.id);
                return (
                  <button
                    key={sup.id}
                    type="button"
                    disabled={isSupSoldOut}
                    onClick={() => {
                      if (!isSupSoldOut) toggleSupplement(sup.id);
                    }}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-start transition-colors ${
                      isSupSoldOut
                        ? 'cursor-not-allowed opacity-50'
                        : 'hover:bg-white/70'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
                          isChecked
                            ? 'border-[#111111] bg-[#111111] text-white'
                            : 'border-[#EBEBE8] bg-white'
                        }`}
                      >
                        {isChecked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span className="text-sm font-medium text-[#111111]">
                        {sup.name[lang]}
                      </span>
                      {isSupSoldOut && (
                        <span className="rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold text-white">
                          {UI_COPY.soldOutBadge[lang]}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold text-[#111111]">
                      +{sup.price} {RESTAURANT_INFO.currency[lang]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-5">
          <label
            htmlFor="item-note"
            className="block font-display text-xs font-bold uppercase tracking-wider text-[#111111]"
          >
            {UI_COPY.noteLabel[lang]}
          </label>
          <textarea
            id="item-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-2 w-full resize-none rounded-2xl border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-2.5 text-sm text-[#111111] placeholder:text-[#666663] focus:border-[#111111] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Sticky Footer Actions */}
      <div className="flex items-center gap-3 border-t border-[#EBEBE8] bg-white px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] p-1">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111111] shadow-xs transition-transform active:scale-90"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-6 text-center text-sm font-extrabold text-[#111111]">
            {quantity}
          </span>
          <button
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            aria-label="Increase quantity"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111111] shadow-xs transition-transform active:scale-90"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleConfirm}
          className="flex flex-1 items-center justify-between rounded-full bg-[#111111] px-5 py-3 text-sm font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98]"
        >
          <span>{UI_COPY.addToOrder[lang]}</span>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-extrabold">
            {totalPrice} {RESTAURANT_INFO.currency[lang]}
          </span>
        </button>
      </div>
    </motion.div>
  );
};

export const ItemModal: React.FC<ItemModalProps> = ({
  item,
  initialSize,
  lang,
  onClose,
  onAddToOrder,
}) => {
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [item, onClose]);

  return (
    <AnimatePresence>
      {item && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={item.name[lang]}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#111111]/55 backdrop-blur-xs"
          />

          <ItemModalContent
            key={`${item.id}-${initialSize ?? 'default'}`}
            item={item}
            initialSize={initialSize}
            lang={lang}
            onClose={onClose}
            onAddToOrder={onAddToOrder}
          />
        </div>
      )}
    </AnimatePresence>
  );
};
