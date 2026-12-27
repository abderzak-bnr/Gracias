import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, MapPin, Play, X } from 'lucide-react';
import { RESTAURANT_INFO, UI_COPY, type Language } from '../data/menuData';

interface TourVideoModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
}

export const TourVideoModal: React.FC<TourVideoModalProps> = ({
  isOpen,
  lang,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={UI_COPY.tourModalTitle[lang]}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#111111]/80 backdrop-blur-sm"
          />

          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            className="relative z-10 w-full max-w-[360px]"
          >
            {/* 9:16 Vertical Reel Container */}
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-3xl border border-white/15 bg-[#161412] shadow-2xl">
              {/* Close Button */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close tour modal"
                className="absolute top-4 end-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/75"
              >
                <X className="h-4 w-4" />
              </button>

              {RESTAURANT_INFO.tourVideoUrl ? (
                <video
                  src={RESTAURANT_INFO.tourVideoUrl}
                  autoPlay
                  loop
                  playsInline
                  controls
                  className="h-full w-full object-cover"
                />
              ) : (
                /* Styled 9:16 Industrial Shop Tour Placeholder */
                <div className="relative flex h-full w-full flex-col justify-between bg-[#141210] p-6 text-white">

                  {/* Top Brand Tag */}
                  <div className="relative z-10 flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D92323] font-display text-[9px] font-extrabold text-white">
                      Gracias
                    </span>
                    <div>
                      <p className="font-display text-xs font-bold tracking-wide text-white">
                        {UI_COPY.tourModalTitle[lang]}
                      </p>
                      <p className="text-[11px] text-white/65">
                        {RESTAURANT_INFO.address[lang]}
                      </p>
                    </div>
                  </div>

                  {/* Center Glowing Signage / Play Indicator */}
                  <div className="relative z-10 flex flex-col items-center text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur-md ring-4 ring-[#D92323]/40">
                      <Play className="h-6 w-6 fill-white text-white ms-0.5" />
                    </div>
                    <p className="mt-5 font-display text-lg font-extrabold tracking-tight text-white">
                      {UI_COPY.tourModalSubtitle[lang]}
                    </p>
                    <span className="mt-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/80">
                      {UI_COPY.tourVideoReadyLabel[lang]}
                    </span>
                  </div>

                  {/* Bottom Quick Links: Instagram & Google Maps */}
                  <div className="relative z-10 flex flex-col gap-2">
                    <a
                      href={RESTAURANT_INFO.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-full bg-white px-4 py-2.5 text-xs font-bold text-[#111111] transition-transform hover:scale-[1.02]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-4 w-4 text-[#D92323]"
                          aria-hidden="true"
                        >
                          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                        </svg>
                        {UI_COPY.visitInstagram[lang]}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#666663]" />
                    </a>

                    <a
                      href={RESTAURANT_INFO.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-md transition-colors hover:bg-white/20"
                    >
                      <span className="inline-flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-[#D92323]" />
                        {UI_COPY.openMaps[lang]}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-white/70" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
