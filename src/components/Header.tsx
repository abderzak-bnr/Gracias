import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ReceiptText, Search, X } from 'lucide-react';
import { RESTAURANT_INFO, UI_COPY, type Language } from '../data/menuData';

interface HeaderProps {
  lang: Language;
  onToggleLang: (lang: Language) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  isSearchOpen: boolean;
  onToggleSearch: () => void;
  isAcceptingOrders?: boolean;
  tableNumber?: string;
  isDeliveryMode?: boolean;
  hasOrderHistory?: boolean;
  onOpenHistory?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  onToggleLang,
  searchQuery,
  onSearchChange,
  isSearchOpen,
  onToggleSearch,
  isAcceptingOrders = true,
  tableNumber,
  isDeliveryMode = false,
  hasOrderHistory = false,
  onOpenHistory,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isSearchOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 120);
      return () => clearTimeout(timer);
    }
  }, [isSearchOpen]);

  const formattedTable =
    tableNumber && /^\d$/.test(tableNumber)
      ? `0${tableNumber}`
      : tableNumber;

  return (
    <header className="sticky top-0 z-40 border-b border-[#EBEBE8] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        {/* Start: Circular Red Gracias Logo + Brand + Live Status + Table Badge */}
        <a
          href="#top"
          className="flex min-w-0 items-center gap-2.5 focus:outline-none sm:gap-3"
          aria-label="Gracias Home"
        >
          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-[#D92323] shadow-xs">
            <img
              src="/logo.png?v=2"
              alt="Gracias Logo"
              width={40}
              height={40}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="h-full w-full object-cover object-center"
            />
          </div>

          <div className="min-w-0">
            <span className="block font-display text-base font-extrabold tracking-tight text-[#111111] leading-none">
              {RESTAURANT_INFO.name}
            </span>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#666663]">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    isAcceptingOrders ? 'bg-[#16A34A]' : 'bg-[#D92323]'
                  }`}
                />
                {isAcceptingOrders
                  ? RESTAURANT_INFO.statusOpen[lang]
                  : RESTAURANT_INFO.statusClosed[lang]}
              </span>

              {formattedTable && (
                <span className="inline-flex items-center rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold text-white">
                  {UI_COPY.tableBadge[lang]} {formattedTable}
                </span>
              )}

              {!formattedTable && isDeliveryMode && (
                <span className="inline-flex items-center rounded-full bg-[#D92323] px-2 py-0.5 text-[10px] font-bold text-white">
                  {lang === 'fr' ? 'Livraison' : 'توصيل'}
                </span>
              )}
            </div>
          </div>
        </a>

        {/* End: History Icon (when orders exist) + Search Toggle + Language Switcher */}
        <div className="flex shrink-0 items-center gap-2">
          {hasOrderHistory && onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label={lang === 'fr' ? 'Mes commandes' : 'طلباتي السابقة'}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] transition-colors hover:border-[#111111]/30"
            >
              <ReceiptText className="h-4 w-4" />
              <span className="absolute top-1.5 end-1.5 h-1.5 w-1.5 rounded-full bg-[#D92323]" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSearch}
            aria-label={isSearchOpen ? 'Close search' : 'Open search'}
            className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              isSearchOpen
                ? 'border-[#111111] bg-[#111111] text-white'
                : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]/30'
            }`}
          >
            {isSearchOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Search className="h-4 w-4" />
            )}
          </button>

          {/* Language Toggle FR | AR */}
          <div
            className="flex items-center rounded-full border border-[#EBEBE8] bg-[#F7F7F5] p-0.5"
            role="group"
            aria-label="Language switcher"
          >
            <button
              type="button"
              onClick={() => onToggleLang('fr')}
              className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                lang === 'fr'
                  ? 'bg-[#D92323] text-white'
                  : 'text-[#666666] hover:text-[#111111]'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => onToggleLang('ar')}
              className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                lang === 'ar'
                  ? 'bg-[#D92323] text-white'
                  : 'text-[#666666] hover:text-[#111111]'
              }`}
            >
              AR
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Inline Search Bar */}
      <AnimatePresence initial={false}>
        {isSearchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="overflow-hidden border-t border-[#EBEBE8] bg-white"
          >
            <div className="mx-auto max-w-6xl px-4 py-2.5 sm:px-6">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute start-3.5 h-4 w-4 text-[#666663]" />
                <input
                  ref={inputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={UI_COPY.searchPlaceholder[lang]}
                  className="w-full touch-manipulation rounded-full border border-[#EBEBE8] bg-[#F7F7F5] py-2 ps-10 pe-9 text-base text-[#111111] placeholder:text-[#666663] focus:border-[#111111] focus:bg-white focus:outline-none sm:text-sm"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label="Clear search"
                    className="absolute end-3 rounded-full p-0.5 text-[#666663] hover:text-[#111111]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
