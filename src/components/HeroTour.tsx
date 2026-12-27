import React from 'react';
import { motion } from 'framer-motion';
import { MapPin, Play, Clock } from 'lucide-react';
import { RESTAURANT_INFO, UI_COPY, type Language } from '../data/menuData';

interface HeroTourProps {
  lang: Language;
  onOpenTour: () => void;
}

export const HeroTour: React.FC<HeroTourProps> = ({ lang, onOpenTour }) => {
  return (
    <section
      id="top"
      className="mx-auto max-w-6xl px-4 pt-5 pb-4 sm:px-6 sm:pt-7 sm:pb-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Compact Editorial Headline & Meta */}
        <div className="max-w-xl">
          <p className="text-sm font-medium text-[#666663] sm:text-base">
            {RESTAURANT_INFO.tagline[lang]}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#666663]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#D92323]" />
              {RESTAURANT_INFO.address[lang]}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[#111111]" />
              {RESTAURANT_INFO.hours[lang]}
            </span>
          </div>
        </div>

        {/* Sleek Instagram-Stories-Inspired Tour Pill Button */}
        <motion.button
          type="button"
          onClick={onOpenTour}
          whileTap={{ scale: 0.97 }}
          whileHover={{ y: -1 }}
          className="group inline-flex w-fit items-center gap-2.5 self-start rounded-full border border-[#EBEBE8] bg-white py-1.5 ps-1.5 pe-4 shadow-[0_2px_10px_rgba(17,17,17,0.05)] transition-shadow hover:shadow-[0_4px_16px_rgba(17,17,17,0.09)] sm:self-center"
        >
          {/* Red Ring Indicator + Play Icon */}
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full p-[2px] ring-2 ring-[#D92323]">
            <span className="flex h-full w-full items-center justify-center rounded-full bg-[#111111] text-white transition-transform group-hover:scale-105">
              <Play className="h-3.5 w-3.5 fill-white ms-0.5" />
            </span>
          </span>

          <span className="font-display text-xs font-bold tracking-tight text-[#111111] sm:text-sm">
            {UI_COPY.tourButton[lang]}
          </span>
        </motion.button>
      </div>
    </section>
  );
};
