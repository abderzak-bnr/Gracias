import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { formatOrderItemLine } from '../../lib/orderFormat';
import {
  formatReceiptDate,
  formatReceiptTime,
  getReceiptFulfillmentText,
  getReceiptSourceLabel,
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
  lang?: AdminLanguage;
  onClose: () => void;
}

const CustomerReceiptPreview: React.FC<{ order: AdminOrder }> = ({ order }) => {
  const deliveryFee = Math.max(0, Math.round(Number(order.delivery_fee || 0)));
  const subtotal = Math.max(0, Math.round(Number(order.subtotal || 0)));
  const total = Math.max(0, Math.round(Number(order.total || 0)));

  return (
    <div dir="ltr" lang="fr" className="space-y-1.5 text-left text-black">
      <div className="text-center text-base font-black tracking-[2px]">
        GRACIAS
      </div>
      <div className="text-center text-[10px] font-bold">
        Takbou / Medea · Tél : 0560 68 74 62
      </div>
      <div className="text-center text-[11px] font-bold">
        Reçu Client · {getReceiptSourceLabel(order.source)}
      </div>

      <div className="border-t-2 border-black pt-1.5" />

      <div className="text-center text-xl font-black tracking-wider">
        {order.order_number}
      </div>
      <div className="text-center text-[11px] font-bold">
        {getReceiptFulfillmentText(order)}
      </div>
      <div className="text-center text-[11px] font-bold">
        {formatReceiptDate(order.created_at)}
      </div>

      {order.order_type === 'delivery' && (
        <div className="space-y-0.5 text-[11px] font-bold">
          {order.customer_phone && <div>Tél : {order.customer_phone}</div>}
          {order.delivery_address && (
            <div>Adresse : {order.delivery_address}</div>
          )}
        </div>
      )}

      {order.status === 'rejected' && (
        <div className="border border-black px-1.5 py-1 text-[11px] font-extrabold">
          <div>STATUT : REFUSÉE</div>
          {order.rejection_reason && (
            <div>Motif : {order.rejection_reason}</div>
          )}
        </div>
      )}

      <div className="border-t border-dashed border-black pt-1.5" />

      <div className="space-y-1.5">
        {order.items.map((item, idx) => {
          const frLine = formatOrderItemLine({
            nameFr: item.name_fr,
            nameAr: item.name_ar,
            size: item.size,
            supplements: item.supplements,
            lang: 'fr',
            qty: item.qty,
          });
          const note = (item as { note?: string }).note?.trim();
          const lineTotal = Math.max(0, Math.round(Number(item.line_total || 0)));

          return (
            <div
              key={`${item.item_id}-${idx}`}
              className="flex items-start justify-between gap-2"
            >
              <div className="min-w-0 flex-1 font-bold">
                <div>{frLine}</div>
                {note && (
                  <div className="mt-0.5 pl-2 text-[10px] font-bold">
                    Note : {note}
                  </div>
                )}
              </div>
              <div className="shrink-0 font-extrabold whitespace-nowrap">
                {lineTotal} DA
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-dashed border-black pt-1.5" />

      {deliveryFee > 0 && (
        <div className="space-y-1 text-[11px] font-bold">
          <div className="flex justify-between">
            <span>Sous-total</span>
            <span>{subtotal} DA</span>
          </div>
          <div className="flex justify-between">
            <span>Livraison</span>
            <span>{deliveryFee} DA</span>
          </div>
        </div>
      )}

      <div className="flex justify-between text-sm font-black">
        <span>TOTAL</span>
        <span>{total} DA</span>
      </div>

      <div className="border-t border-dashed border-black pt-1.5" />

      <div className="text-center text-[11px] font-bold">
        Merci pour votre visite !
      </div>
    </div>
  );
};

const KitchenTicketPreview: React.FC<{ order: AdminOrder }> = ({ order }) => (
  <div dir="ltr" lang="fr" className="space-y-1.5 text-left text-black">
    <div className="text-center text-[11px] font-extrabold">BON CUISINE</div>
    <div className="text-center text-xl font-black tracking-wider">
      {order.order_number}
    </div>
    <div className="text-center text-[11px] font-extrabold">
      {getReceiptFulfillmentText(order)}
    </div>
    <div className="text-center text-[11px] font-bold">
      {formatReceiptTime(order.created_at)}
    </div>

    <div className="border-t-2 border-black pt-1.5" />

    <div className="space-y-2 py-1">
      {order.items.map((item, idx) => {
        const frLine = formatOrderItemLine({
          nameFr: item.name_fr,
          nameAr: item.name_ar,
          size: item.size,
          supplements: item.supplements,
          lang: 'fr',
          qty: item.qty,
        });
        const note = (item as { note?: string }).note?.trim();

        return (
          <div
            key={`${item.item_id}-k-${idx}`}
            className="text-sm font-black leading-snug"
          >
            <div>{frLine}</div>
            {note && (
              <div className="mt-0.5 pl-2.5 text-[11px] font-bold">
                Note : {note}
              </div>
            )}
          </div>
        );
      })}
    </div>

    <div className="border-t-2 border-black" />
  </div>
);

export const ThermalReceiptTemplate: React.FC<ThermalReceiptTemplateProps> = ({
  order,
  settings,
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
        dir="ltr"
        lang="fr"
        className="w-full max-w-md rounded-3xl border border-[#EBEBE8] bg-[#F7F7F5] p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#111111]">
              Aperçu du reçu
            </h2>
            <p className="text-xs font-medium text-[#666663]">
              {settings.printer_width} ·{' '}
              {settings.print_kitchen_copy ? 'Client + Cuisine' : 'Reçu Client'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'aperçu"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111111] shadow-xs"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Thermal Paper Preview (Strictly French LTR, pure React JSX escaping) */}
        <div
          className="max-h-[62vh] space-y-4 overflow-y-auto py-1"
          dir="ltr"
          lang="fr"
        >
          <div
            dir="ltr"
            lang="fr"
            className={`mx-auto border border-[#EBEBE8] bg-white p-4 text-left font-mono text-black shadow-sm ${
              isNarrow ? 'max-w-[230px] text-[11px]' : 'max-w-[305px] text-xs'
            }`}
          >
            <CustomerReceiptPreview order={order} />
          </div>

          {settings.print_kitchen_copy && (
            <div
              dir="ltr"
              lang="fr"
              className={`mx-auto border border-[#EBEBE8] bg-white p-4 text-left font-mono text-black shadow-sm ${
                isNarrow
                  ? 'max-w-[230px] text-[11px]'
                  : 'max-w-[305px] text-xs'
              }`}
            >
              <KitchenTicketPreview order={order} />
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-[#EBEBE8] bg-white py-2.5 text-xs font-bold text-[#111111]"
          >
            Fermer
          </button>
          <button
            type="button"
            onClick={() => void printOrderTickets(order, settings)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#111111] py-2.5 text-xs font-bold text-white"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimer
          </button>
        </div>
      </div>
    </div>
  );
};
