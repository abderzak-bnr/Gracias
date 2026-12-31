import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChefHat, Minus, Plus, Utensils, X } from 'lucide-react';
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
  insideExtras?: SupplementOption[];
  sideItems?: MenuItem[];
  lang: Language;
  onClose: () => void;
  onAddToOrder: (
    item: MenuItem,
    quantity: number,
    selectedSupplements: SupplementOption[],
    note: string,
    selectedSize?: 'M' | 'L' | 'XL',
    selectedSides?: MenuItem[]
  ) => void;
}

interface ItemModalContentProps {
  item: MenuItem;
  initialSize?: 'M' | 'L' | 'XL';
  insideExtras?: SupplementOption[];
  sideItems?: MenuItem[];
  lang: Language;
  onClose: () => void;
  onAddToOrder: ItemModalProps['onAddToOrder'];
}

const ItemModalContent: React.FC<ItemModalContentProps> = ({
  item,
  initialSize,
  insideExtras,
  sideItems,
  lang,
  onClose,
  onAddToOrder,
}) => {
  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState<'M' | 'L' | 'XL' | undefined>(
    () =>
      initialSize ??
      item.sizes?.find((s) => s.label.toUpperCase() === 'M')?.label ??
      item.sizes?.[0]?.label
  );
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  const [selectedSideIds, setSelectedSideIds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [isNoteOpen, setIsNoteOpen] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUpsellUrls, setFailedUpsellUrls] = useState<
    Record<string, string>
  >({});
  const [loadedUpsellUrls, setLoadedUpsellUrls] = useState<
    Record<string, string>
  >({});

  const showImage = Boolean(item.image) && failedUrl !== item.image;
  const trimmedDesc = item.description?.[lang]?.trim() ?? '';
  const isSideDish = Boolean(item.isSide);
  const hideUpsells = isSideDish || Boolean(item.hideSupplements);

  const sortedInsideExtras = useMemo(() => {
    if (hideUpsells) return [];
    const sourceList =
      insideExtras !== undefined ? insideExtras : (item.supplements ?? []);
    return [...sourceList].sort(
      (a, b) =>
        Number(b.isAvailable !== false) - Number(a.isAvailable !== false) ||
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
  }, [hideUpsells, insideExtras, item.supplements]);

  const sortedSides = useMemo(() => {
    if (hideUpsells || !sideItems || sideItems.length === 0) return [];
    return [...sideItems].sort(
      (a, b) => Number(b.isAvailable !== false) - Number(a.isAvailable !== false)
    );
  }, [hideUpsells, sideItems]);

  const toggleExtra = (id: string) => {
    setSelectedExtraIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const toggleSide = (id: string) => {
    setSelectedSideIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const basePrice =
    item.sizes?.find((s) => s.label === selectedSize)?.price ?? item.price;

  const selectedSupplements = sortedInsideExtras.filter(
    (sup) => sup.isAvailable !== false && selectedExtraIds.includes(sup.id)
  );
  const selectedSides = sortedSides.filter(
    (side) => side.isAvailable !== false && selectedSideIds.includes(side.id)
  );

  const supplementsTotal = selectedSupplements.reduce(
    (sum, sup) => sum + sup.price,
    0
  );
  const sidesTotal = selectedSides.reduce(
    (sum, side) => sum + (side.sizes?.[0]?.price ?? side.price),
    0
  );
  const totalPrice = (basePrice + supplementsTotal) * quantity + sidesTotal;

  const handleConfirm = () => {
    onAddToOrder(
      item,
      quantity,
      selectedSupplements,
      note.trim(),
      selectedSize,
      selectedSides
    );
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
      {/* Compact Hero Dish Image */}
      <div className="relative h-40 w-full shrink-0 bg-[#FFFFFF] sm:h-48">
        {showImage ? (
          <>
            {loadedUrl !== item.image && (
              <div className="absolute inset-0 animate-pulse bg-[#F7F7F5]" />
            )}
            <img
              key={item.image}
              src={item.image}
              alt={item.name[lang]}
              loading="eager"
              decoding="async"
              onLoad={() => setLoadedUrl(item.image)}
              onError={() => setFailedUrl(item.image)}
              className={`h-full w-full object-cover object-center transition-opacity duration-300 ${
                loadedUrl === item.image ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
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
          className="absolute top-3 end-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#111111] shadow-md backdrop-blur-sm transition-transform hover:scale-105"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5">
        {item.isChefChoice && (
          <div className="mb-2.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#D92323]/20 bg-white/95 px-2.5 py-0.5 text-[11px] font-medium text-[#D92323]">
              <ChefHat className="h-3 w-3 shrink-0" />
              {UI_COPY.chefChoiceBadge[lang]}
            </span>
            <p className="mt-1 text-xs font-medium text-[#555555]">
              {(item.chefNote ?? UI_COPY.chefChoiceDefaultNote)[lang]}
            </p>
          </div>
        )}

        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-lg font-extrabold tracking-tight text-[#111111] sm:text-xl">
            {item.name[lang]}
          </h2>
          <span className="shrink-0 rounded-full bg-[#111111] px-3 py-1 text-xs font-extrabold text-white sm:text-sm">
            {basePrice} {RESTAURANT_INFO.currency[lang]}
          </span>
        </div>

        {trimmedDesc && (
          <p className="mt-1.5 text-xs leading-relaxed text-[#666663] sm:text-sm">
            {trimmedDesc}
          </p>
        )}

        {/* M / L / XL Size Selector */}
        {item.sizes && item.sizes.length > 0 && (
          <div className="mt-4">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[#111111]">
              {UI_COPY.sizeTitle[lang]}
            </h3>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {item.sizes.map((size) => {
                const isSelected = size.label === selectedSize;
                return (
                  <button
                    key={size.label}
                    type="button"
                    onClick={() => setSelectedSize(size.label)}
                    className={`flex flex-col items-center justify-center rounded-2xl border py-2 transition-colors ${
                      isSelected
                        ? 'border-[#D92323] bg-[#D92323] text-white'
                        : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] hover:border-[#D92323]/30'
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

        {/* Section 1: Inside Extras (3-Column Visual Grid) */}
        {sortedInsideExtras.length > 0 && (
          <div className="mt-4">
            <h3 className="font-display text-xs font-bold tracking-tight text-[#111111] sm:text-sm">
              {UI_COPY.supplementsTitle[lang]}
            </h3>
            <div className="mt-2.5 grid grid-cols-3 gap-2.5">
              {sortedInsideExtras.map((sup) => {
                const isSupSoldOut = sup.isAvailable === false;
                const isChecked =
                  !isSupSoldOut && selectedExtraIds.includes(sup.id);
                const imgKey = `extra-${sup.id}`;
                const hasSupImage =
                  Boolean(sup.image) && failedUpsellUrls[imgKey] !== sup.image;

                return (
                  <button
                    key={sup.id}
                    type="button"
                    disabled={isSupSoldOut}
                    onClick={() => {
                      if (!isSupSoldOut) toggleExtra(sup.id);
                    }}
                    className={`relative flex flex-col rounded-xl border bg-[#FFFFFF] p-1.5 text-center transition-all ${
                      isSupSoldOut
                        ? 'cursor-not-allowed border-[#EBEBE8] opacity-50 grayscale'
                        : isChecked
                          ? 'border-[#D92323] ring-1 ring-[#D92323] active:scale-[0.97]'
                          : 'border-[#EBEBE8] hover:border-[#D92323]/30 active:scale-[0.97]'
                    }`}
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#FFFFFF]">
                      {hasSupImage ? (
                        <>
                          {loadedUpsellUrls[imgKey] !== sup.image && (
                            <div className="absolute inset-0 animate-pulse bg-[#F7F7F5]" />
                          )}
                          <img
                            key={sup.image}
                            src={sup.image}
                            alt={sup.name[lang]}
                            loading="lazy"
                            decoding="async"
                            onLoad={() =>
                              setLoadedUpsellUrls((prev) => ({
                                ...prev,
                                [imgKey]: sup.image ?? '',
                              }))
                            }
                            onError={() =>
                              setFailedUpsellUrls((prev) => ({
                                ...prev,
                                [imgKey]: sup.image ?? '',
                              }))
                            }
                            className={`h-full w-full object-cover object-center transition-opacity duration-300 ${
                              loadedUpsellUrls[imgKey] === sup.image
                                ? 'opacity-100'
                                : 'opacity-0'
                            }`}
                          />
                        </>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[#F7F7F5]">
                          <Utensils className="h-4 w-4 text-[#666663]/45" />
                        </div>
                      )}

                      {isChecked && (
                        <span className="absolute top-1.5 end-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#D92323] text-white shadow-xs">
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </span>
                      )}

                      {isSupSoldOut && (
                        <span className="absolute inset-x-1 top-1/2 -translate-y-1/2 rounded-full bg-[#111111]/90 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          {UI_COPY.soldOutBadge[lang]}
                        </span>
                      )}
                    </div>

                    <span className="mt-1.5 line-clamp-1 text-[12px] font-semibold text-[#111111]">
                      {sup.name[lang]}
                    </span>
                    <span className="mt-0.5 text-[11px] font-medium tabular-nums text-[#555555]">
                      <span dir="ltr">+{sup.price}</span>{' '}
                      {RESTAURANT_INFO.currency[lang]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Section 2: Outside Sides / Accompagnements (3-Column Visual Grid) */}
        {sortedSides.length > 0 && (
          <div className="mt-5">
            <h3 className="font-display text-xs font-bold tracking-tight text-[#111111] sm:text-sm">
              {UI_COPY.sidesTitle[lang]}
            </h3>
            <div className="mt-2.5 grid grid-cols-3 gap-2.5">
              {sortedSides.map((side) => {
                const isSideSoldOut = side.isAvailable === false;
                const isChecked =
                  !isSideSoldOut && selectedSideIds.includes(side.id);
                const imgKey = `side-${side.id}`;
                const hasSideImage =
                  Boolean(side.image) && failedUpsellUrls[imgKey] !== side.image;
                const sidePrice = side.sizes?.[0]?.price ?? side.price;

                return (
                  <button
                    key={side.id}
                    type="button"
                    disabled={isSideSoldOut}
                    onClick={() => {
                      if (!isSideSoldOut) toggleSide(side.id);
                    }}
                    className={`relative flex flex-col rounded-xl border bg-[#FFFFFF] p-1.5 text-center transition-all ${
                      isSideSoldOut
                        ? 'cursor-not-allowed border-[#EBEBE8] opacity-50 grayscale'
                        : isChecked
                          ? 'border-[#D92323] ring-1 ring-[#D92323] active:scale-[0.97]'
                          : 'border-[#EBEBE8] hover:border-[#D92323]/30 active:scale-[0.97]'
                    }`}
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#FFFFFF]">
                      {hasSideImage ? (
                        <>
                          {loadedUpsellUrls[imgKey] !== side.image && (
                            <div className="absolute inset-0 animate-pulse bg-[#F7F7F5]" />
                          )}
                          <img
                            key={side.image}
                            src={side.image}
                            alt={side.name[lang]}
                            loading="lazy"
                            decoding="async"
                            onLoad={() =>
                              setLoadedUpsellUrls((prev) => ({
                                ...prev,
                                [imgKey]: side.image,
                              }))
                            }
                            onError={() =>
                              setFailedUpsellUrls((prev) => ({
                                ...prev,
                                [imgKey]: side.image,
                              }))
                            }
                            className={`h-full w-full object-cover object-center transition-opacity duration-300 ${
                              loadedUpsellUrls[imgKey] === side.image
                                ? 'opacity-100'
                                : 'opacity-0'
                            }`}
                          />
                        </>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[#F7F7F5]">
                          <Utensils className="h-4 w-4 text-[#666663]/45" />
                        </div>
                      )}

                      {isChecked && (
                        <span className="absolute top-1.5 end-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#D92323] text-white shadow-xs">
                          <Check className="h-3 w-3 stroke-[2.5]" />
                        </span>
                      )}

                      {isSideSoldOut && (
                        <span className="absolute inset-x-1 top-1/2 -translate-y-1/2 rounded-full bg-[#111111]/90 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          {UI_COPY.soldOutBadge[lang]}
                        </span>
                      )}
                    </div>

                    <span className="mt-1.5 line-clamp-1 text-[12px] font-semibold text-[#111111]">
                      {side.name[lang]}
                    </span>
                    <span className="mt-0.5 text-[11px] font-medium tabular-nums text-[#555555]">
                      <span dir="ltr">+{sidePrice}</span>{' '}
                      {RESTAURANT_INFO.currency[lang]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsible Kitchen Note */}
        <div className="mt-4">
          {!isNoteOpen ? (
            <button
              type="button"
              onClick={() => setIsNoteOpen(true)}
              className="text-xs font-bold text-[#666663] transition-colors hover:text-[#111111]"
            >
              {UI_COPY.addNoteToggle[lang]}
            </button>
          ) : (
            <div>
              <label
                htmlFor="item-note"
                className="block font-display text-xs font-bold uppercase tracking-wider text-[#111111]"
              >
                {UI_COPY.noteLabel[lang]}
              </label>
              <textarea
                id="item-note"
                rows={2}
                maxLength={200}
                autoFocus
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1.5 w-full touch-manipulation resize-none rounded-2xl border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-2 text-base text-[#111111] placeholder:text-[#666663] focus:border-[#111111] focus:bg-white focus:outline-none sm:text-sm"
              />
            </div>
          )}
        </div>
      </div>

      {/* Sticky Footer Actions */}
      <div className="flex items-center gap-3 border-t border-[#EBEBE8] bg-white px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] p-1">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111111] shadow-xs transition-transform active:scale-90"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-6 text-center text-sm font-extrabold tabular-nums text-[#111111]">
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
          className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#D92323] px-5 py-3 text-sm font-bold text-white transition-all hover:bg-[#B91C1C] active:scale-[0.98]"
        >
          <span>{UI_COPY.addToOrder[lang]}</span>
          <span aria-hidden="true">•</span>
          <span className="tabular-nums">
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
  insideExtras,
  sideItems,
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
            insideExtras={insideExtras}
            sideItems={sideItems}
            lang={lang}
            onClose={onClose}
            onAddToOrder={onAddToOrder}
          />
        </div>
      )}
    </AnimatePresence>
  );
};
