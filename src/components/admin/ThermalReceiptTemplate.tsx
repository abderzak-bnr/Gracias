import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import {
  buildCustomerReceiptBodyHtml,
  buildKitchenTicketBodyHtml,
  printOrderTickets,
} from '../../lib/thermalPrinter';
import type {
  AdminLanguage,
  AdminOrder,
  AdminStoreSettings,
} from '../../types/admin';

interface ThermalReceiptTemplateProps {
  order: AdminOrder | null;
  settings: Pick<AdminStoreSettings, 'printer_width' | 'print_kitchen_copy'>;
  lang: AdminLanguage;
  onClose: () => void;
}

export const ThermalReceiptTemplate: React.FC<ThermalReceiptTemplateProps> = ({
  order,
  settings,
  lang,
  onClose,
}) => {
  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const isNarrow = settings.printer_width === '58mm';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#111111]/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Receipt Preview ${order.order_number}`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl border border-[#EBEBE8] bg-[#F7F7F5] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#111111]">
              {lang === 'fr' ? 'Aperçu du reçu' : 'معاينة الوصل'}
            </h2>
            <p className="text-xs font-medium text-[#666663]">
              {settings.printer_width} ·{' '}
              {settings.print_kitchen_copy
                ? lang === 'fr'
                  ? 'Client + Cuisine'
                  : 'الزبون + المطبخ'
                : lang === 'fr'
                  ? 'Reçu Client'
                  : 'وصل الزبون'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111111] shadow-xs"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Thermal Paper Preview (Strictly French LTR) */}
        <div className="max-h-[62vh] space-y-4 overflow-y-auto py-1" dir="ltr" lang="fr">
          <div
            dir="ltr"
            lang="fr"
            className={`mx-auto border border-[#EBEBE8] bg-white p-4 text-left font-mono text-black shadow-sm ${
              isNarrow ? 'max-w-[230px] text-[11px]' : 'max-w-[305px] text-xs'
            }`}
            dangerouslySetInnerHTML={{
              __html: buildCustomerReceiptBodyHtml(order),
            }}
          />

          {settings.print_kitchen_copy && (
            <div
              dir="ltr"
              lang="fr"
              className={`mx-auto border border-[#EBEBE8] bg-white p-4 text-left font-mono text-black shadow-sm ${
                isNarrow
                  ? 'max-w-[230px] text-[11px]'
                  : 'max-w-[305px] text-xs'
              }`}
              dangerouslySetInnerHTML={{
                __html: buildKitchenTicketBodyHtml(order),
              }}
            />
          )}
        </div>

        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-[#EBEBE8] bg-white py-2.5 text-xs font-bold text-[#111111]"
          >
            {lang === 'fr' ? 'Fermer' : 'إغلاق'}
          </button>
          <button
            type="button"
            onClick={() => void printOrderTickets(order, settings)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#111111] py-2.5 text-xs font-bold text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            {lang === 'fr' ? 'Imprimer' : 'طباعة'}
          </button>
        </div>
      </div>
    </div>
  );
};
