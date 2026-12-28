import React from 'react';
import { Clock, MapPin, Phone } from 'lucide-react';
import { RESTAURANT_INFO, type Language } from '../data/menuData';

interface HeroTourProps {
  lang: Language;
}

export const HeroTour: React.FC<HeroTourProps> = ({ lang }) => {
  return (
    <section
      id="top"
      className="mx-auto max-w-6xl px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4"
    >
      <p className="text-sm font-medium text-[#666663] sm:text-base">
        {RESTAURANT_INFO.tagline[lang]}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#666663]">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D92323]" />
          <span>{RESTAURANT_INFO.address[lang]}</span>
        </span>

        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 shrink-0 text-[#111111]" />
          <span dir="ltr">{RESTAURANT_INFO.hours[lang]}</span>
        </span>

        <a
          href={`tel:${RESTAURANT_INFO.phone}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white px-3 py-1 text-xs font-bold text-[#111111] shadow-[0_1px_4px_rgba(17,17,17,0.03)] transition-colors hover:border-[#111111]/30"
        >
          <Phone className="h-3.5 w-3.5 shrink-0 text-[#D92323]" />
          <span dir="ltr">{RESTAURANT_INFO.phoneDisplay}</span>
        </a>
      </div>
    </section>
  );
};
