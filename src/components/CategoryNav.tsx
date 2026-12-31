import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import type { Language, MenuCategory, MenuItem } from '../data/menuData';

interface CategoryNavProps {
  categories: MenuCategory[];
  items: MenuItem[];
  activeCategoryId: string;
  lang: Language;
  onSelectCategory: (categoryId: string) => void;
}

export const CategoryNav: React.FC<CategoryNavProps> = ({
  categories,
  items,
  activeCategoryId,
  lang,
  onSelectCategory,
}) => {
  const navRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const activeButton = buttonRefs.current[activeCategoryId];
    if (activeButton && navRef.current) {
      activeButton.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeCategoryId]);

  return (
    <nav
      aria-label="Menu categories"
      className="sticky top-16 z-30 border-b border-[#EBEBE8] bg-[#FAFAFA]/95 backdrop-blur-md"
    >
      <div
        ref={navRef}
        className="no-scrollbar mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-3 sm:px-6"
      >
        {categories.map((category) => {
          const isActive = category.id === activeCategoryId;
          const thumbSrc = items.find(
            (item) => item.categoryId === category.id && Boolean(item.image)
          )?.image;

          return (
            <button
              key={category.id}
              ref={(el) => {
                buttonRefs.current[category.id] = el;
              }}
              type="button"
              onClick={() => onSelectCategory(category.id)}
              className={`relative shrink-0 inline-flex items-center gap-2 rounded-full py-1.5 ps-1.5 pe-3.5 text-xs font-bold transition-colors sm:text-sm ${
                isActive
                  ? 'bg-[#D92323] text-white shadow-sm'
                  : 'border border-[#EBEBE8] bg-[#FFFFFF] text-[#111111] hover:border-[#D92323]/30'
              }`}
            >
              {thumbSrc && (
                <img
                  src={thumbSrc}
                  alt=""
                  aria-hidden="true"
                  width={24}
                  height={24}
                  loading="lazy"
                  decoding="async"
                  className={`h-6 w-6 shrink-0 rounded-full object-cover ${
                    isActive ? 'ring-1 ring-white/30' : 'bg-[#FFFFFF]'
                  }`}
                />
              )}
              <span>{category.name[lang]}</span>
              {isActive && (
                <motion.span
                  layoutId="activeCategoryDot"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-white"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
