import React, { createContext, useContext } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Loader2 } from 'lucide-react';
import type { Language } from '../data/menuData';

export type ReceiptPrinterStage = 'processing' | 'printing' | 'complete';
export type ReceiptFeedMotion = 'smooth' | 'stepped';

function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/**
 * 40-tooth serrated thermal paper bottom edge.
 */
const TEETH_COUNT = 40;
const receiptClipPath = (() => {
  const points: string[] = ['0% 0%', '100% 0%', '100% calc(100% - 6px)'];
  for (let i = TEETH_COUNT; i >= 0; i--) {
    const x = ((i / TEETH_COUNT) * 100).toFixed(2);
    const y = i % 2 === 0 ? 'calc(100% - 6px)' : '100%';
    points.push(`${x}% ${y}`);
  }
  points.push('0% calc(100% - 6px)');
  return `polygon(${points.join(', ')})`;
})();

/**
 * 20-step line-by-line thermal feed keyframes & timing (1.75s linear).
 */
const STEPS = 20;
const printingTransformKeyframes: string[] = Array.from(
  { length: STEPS * 2 + 1 },
  (_, idx) => {
    const step = Math.floor((idx + 1) / 2);
    const pct = -100 + (step / STEPS) * 100;
    return `translateY(${pct.toFixed(2)}%)`;
  }
);

const printingKeyframeTimes: number[] = Array.from(
  { length: STEPS * 2 + 1 },
  (_, idx) => {
    if (idx === 0) return 0;
    if (idx === STEPS * 2) return 1;
    const step = Math.floor((idx + 1) / 2);
    const isHold = idx % 2 === 1;
    const base = step / STEPS;
    return Number(
      Math.min(1, Math.max(0, isHold ? base - 0.018 : base)).toFixed(4)
    );
  }
);

const STAGE_COPY: Record<ReceiptPrinterStage, { fr: string; ar: string }> = {
  processing: {
    fr: 'Enregistrement de la commande...',
    ar: 'جاري تأكيد طلبك...',
  },
  printing: {
    fr: 'Impression du reçu...',
    ar: 'جاري طباعة الوصل...',
  },
  complete: {
    fr: 'Commande confirmée',
    ar: 'تم تأكيد الطلب',
  },
};

interface ReceiptPrinterContextValue {
  stage: ReceiptPrinterStage;
  feedMotion: ReceiptFeedMotion;
  lang: Language;
}

const ReceiptPrinterContext = createContext<ReceiptPrinterContextValue>({
  stage: 'complete',
  feedMotion: 'stepped',
  lang: 'fr',
});

interface RootProps {
  stage: ReceiptPrinterStage;
  feedMotion?: ReceiptFeedMotion;
  lang?: Language;
  className?: string;
  children: React.ReactNode;
}

const Root: React.FC<RootProps> = ({
  stage,
  feedMotion = 'stepped',
  lang = 'fr',
  className,
  children,
}) => {
  return (
    <ReceiptPrinterContext.Provider value={{ stage, feedMotion, lang }}>
      <div className={cn('relative mx-auto w-full max-w-sm', className)}>
        {children}
      </div>
    </ReceiptPrinterContext.Provider>
  );
};

interface SectionProps {
  className?: string;
  children?: React.ReactNode;
}

const Machine: React.FC<SectionProps> = ({ className, children }) => {
  return (
    <div
      className={cn(
        'relative z-20 overflow-hidden rounded-3xl border border-[#262626] bg-[#161616] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.45)]',
        className
      )}
    >
      {/* Subtle matte hardware sheen */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.04] via-transparent to-black/30" />
      <div className="relative z-10">{children}</div>
    </div>
  );
};

const Header: React.FC<SectionProps> = ({ className, children }) => {
  const { stage } = useContext(ReceiptPrinterContext);
  const isDone = stage === 'complete';

  return (
    <div
      className={cn(
        'mb-3 flex items-center justify-between gap-2',
        className
      )}
    >
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#D92323]" />
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">
          GRACIAS POS
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        {children}
        <span
          className={cn(
            'h-2 w-2 rounded-full transition-colors duration-300',
            isDone ? 'bg-[#16A34A]' : 'bg-[#D92323]'
          )}
        />
      </div>
    </div>
  );
};

const Screen: React.FC<SectionProps> = ({ className, children }) => {
  return (
    <div
      className={cn(
        'rounded-2xl border border-white/10 bg-[#0B0B0B] px-3.5 py-2.5 text-white shadow-inner',
        className
      )}
    >
      {children}
    </div>
  );
};

const Status: React.FC<{ className?: string }> = ({ className }) => {
  const { stage, lang } = useContext(ReceiptPrinterContext);
  const isComplete = stage === 'complete';

  return (
    <div className={cn('flex items-center gap-2.5 text-xs font-medium', className)}>
      {isComplete ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
      ) : (
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#D92323]" />
      )}
      <span className="truncate text-white/95">{STAGE_COPY[stage][lang]}</span>
    </div>
  );
};

const Output: React.FC<SectionProps> = ({ className, children }) => {
  return (
    <div className={cn('relative z-10 -mt-3 px-3', className)}>
      {/* Recessed thermal paper exit slot */}
      <div className="mx-auto h-3 w-[94%] rounded-b-lg border-x border-b border-[#262626] bg-[#0B0B0B] shadow-inner" />
      <div className="overflow-hidden pt-0 pb-6">{children}</div>
    </div>
  );
};

const Paper: React.FC<SectionProps> = ({ className, children }) => {
  const { stage, feedMotion } = useContext(ReceiptPrinterContext);
  const shouldReduceMotion = useReducedMotion();

  const isVisible = stage === 'printing' || stage === 'complete';
  const isStepped = feedMotion === 'stepped' && !shouldReduceMotion;

  if (!isVisible) {
    return null;
  }

  return (
    <motion.div
      initial={
        shouldReduceMotion || feedMotion === 'smooth'
          ? { opacity: 0, transform: 'translateY(0%)' }
          : { transform: 'translateY(-100%)' }
      }
      animate={
        isStepped
          ? { transform: printingTransformKeyframes }
          : { opacity: 1, transform: 'translateY(0%)' }
      }
      transition={
        isStepped
          ? {
              duration: 1.75,
              times: printingKeyframeTimes,
              ease: 'linear',
            }
          : {
              duration: shouldReduceMotion ? 0.15 : 0.7,
              ease: 'easeOut',
            }
      }
      style={{ clipPath: receiptClipPath }}
      className={cn(
        'relative mx-auto w-[92%] bg-[#FCFCFA] px-4 pt-5 pb-7 font-mono text-[#111111] shadow-[0_14px_30px_rgba(0,0,0,0.28)]',
        className
      )}
    >
      {/* Top slot shadow inside paper */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-black/10 to-transparent" />
      {children}
    </motion.div>
  );
};

export const ReceiptPrinter = Object.assign(Root, {
  Root,
  Machine,
  Header,
  Screen,
  Status,
  Output,
  Paper,
});
