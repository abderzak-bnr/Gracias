import type {
  AdminOrder,
  AdminStoreSettings,
  PrinterWidth,
} from '../types/admin';
import { formatOrderItemLine } from './orderFormat';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatReceiptDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getFulfillmentLabel(order: AdminOrder): string {
  if (order.order_type === 'dine_in') {
    return order.table_number
      ? `SUR PLACE — TABLE ${escapeHtml(order.table_number)}`
      : 'SUR PLACE';
  }
  if (order.order_type === 'delivery') {
    return 'LIVRAISON';
  }
  return 'COMPTOIR';
}

function getThermalBaseCss(paperWidth: PrinterWidth): string {
  const safeWidth = paperWidth === '58mm' ? '48mm' : '72mm';
  const fontSize = paperWidth === '58mm' ? '11px' : '12px';

  return `
    @page {
      size: ${paperWidth} auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: ${safeWidth};
      background: #FFFFFF;
      color: #000000;
      font-family: 'IBM Plex Sans Arabic', 'Tahoma', 'Arial', monospace;
      font-size: ${fontSize};
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .ticket {
      width: ${safeWidth};
      padding: 4mm 1mm 6mm;
      background: #FFFFFF;
      color: #000000;
    }
    .center { text-align: center; }
    .bold { font-weight: 800; }
    .brand {
      font-size: 18px;
      font-weight: 900;
      letter-spacing: 2px;
      text-align: center;
    }
    .order-num {
      font-size: 24px;
      font-weight: 900;
      text-align: center;
      margin: 4px 0;
      letter-spacing: 1px;
    }
    .divider {
      border-top: 1px dashed #000000;
      margin: 6px 0;
    }
    .divider-solid {
      border-top: 2px solid #000000;
      margin: 6px 0;
    }
    .meta {
      font-size: 11px;
      font-weight: 700;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 6px;
      margin: 4px 0;
    }
    .item-name {
      flex: 1;
      font-weight: 700;
    }
    .item-ar {
      display: block;
      direction: rtl;
      unicode-bidi: isolate;
      font-size: 11px;
      font-weight: 700;
    }
    .item-price {
      white-space: nowrap;
      font-weight: 800;
    }
    .sup {
      padding-left: 10px;
      font-size: 10px;
      font-weight: 600;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      font-size: 15px;
      font-weight: 900;
      margin: 6px 0;
    }
    .kitchen-item {
      font-size: 15px;
      font-weight: 900;
      margin: 6px 0 2px;
    }
    .kitchen-ar {
      display: block;
      direction: rtl;
      unicode-bidi: isolate;
      font-size: 14px;
      font-weight: 800;
    }
    .kitchen-sup {
      padding-left: 12px;
      font-size: 12px;
      font-weight: 700;
    }
    .footer {
      text-align: center;
      font-size: 11px;
      font-weight: 700;
      margin-top: 8px;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
  `;
}

export function buildCustomerReceiptBodyHtml(order: AdminOrder): string {
  const itemsHtml = order.items
    .map((item) => {
      const frLine = formatOrderItemLine({
        nameFr: item.name_fr,
        nameAr: item.name_ar,
        size: item.size,
        supplements: item.supplements,
        lang: 'fr',
        qty: item.qty,
      });
      const arLine = item.name_ar
        ? formatOrderItemLine({
            nameFr: item.name_fr,
            nameAr: item.name_ar,
            size: item.size,
            supplements: item.supplements,
            lang: 'ar',
            qty: item.qty,
          })
        : '';

      return `
        <div class="row">
          <div class="item-name">
            <span dir="ltr">${escapeHtml(frLine)}</span>
            ${arLine ? `<span class="item-ar" dir="rtl">${escapeHtml(arLine)}</span>` : ''}
          </div>
          <div class="item-price">${item.line_total} DA</div>
        </div>
      `;
    })
    .join('');

  const deliveryBlock =
    order.order_type === 'delivery'
      ? `
        ${order.customer_phone ? `<div class="meta">TEL: ${escapeHtml(order.customer_phone)}</div>` : ''}
        ${order.delivery_address ? `<div class="meta">ADR: ${escapeHtml(order.delivery_address)}</div>` : ''}
      `
      : '';

  const deliveryFeeRow =
    order.delivery_fee > 0
      ? `
        <div class="row">
          <span>Sous-total</span>
          <span>${order.subtotal} DA</span>
        </div>
        <div class="row">
          <span>Livraison</span>
          <span>${order.delivery_fee} DA</span>
        </div>
      `
      : '';

  return `
    <div class="ticket">
      <div class="brand">GRACIAS</div>
      <div class="center meta">Reçu Client</div>
      <div class="divider-solid"></div>
      <div class="order-num">${escapeHtml(order.order_number)}</div>
      <div class="center meta">${getFulfillmentLabel(order)}</div>
      <div class="center meta">${formatReceiptDate(order.created_at)}</div>
      ${deliveryBlock}
      <div class="divider"></div>
      ${itemsHtml}
      <div class="divider"></div>
      ${deliveryFeeRow}
      <div class="total-row">
        <span>TOTAL</span>
        <span>${order.total} DA</span>
      </div>
      <div class="divider"></div>
      <div class="footer">
        <div>Merci pour votre visite !</div>
        <div dir="rtl">شكراً لزيارتكم — Gracias</div>
      </div>
    </div>
  `;
}

export function buildKitchenTicketBodyHtml(order: AdminOrder): string {
  const itemsHtml = order.items
    .map((item) => {
      const frLine = formatOrderItemLine({
        nameFr: item.name_fr,
        nameAr: item.name_ar,
        size: item.size,
        supplements: item.supplements,
        lang: 'fr',
        qty: item.qty,
      });
      const arLine = item.name_ar
        ? formatOrderItemLine({
            nameFr: item.name_fr,
            nameAr: item.name_ar,
            size: item.size,
            supplements: item.supplements,
            lang: 'ar',
            qty: item.qty,
          })
        : '';

      return `
        <div class="kitchen-item" style="margin: 8px 0;">
          <div dir="ltr">${escapeHtml(frLine)}</div>
          ${arLine ? `<span class="kitchen-ar" dir="rtl">${escapeHtml(arLine)}</span>` : ''}
        </div>
      `;
    })
    .join('');

  return `
    <div class="ticket">
      <div class="center meta bold">*** BON CUISINE ***</div>
      <div class="order-num">${escapeHtml(order.order_number)}</div>
      <div class="center meta bold">${getFulfillmentLabel(order)}</div>
      <div class="center meta">${formatReceiptDate(order.created_at)}</div>
      <div class="divider-solid"></div>
      ${itemsHtml}
      <div class="divider-solid"></div>
    </div>
  `;
}

export function buildThermalDocumentHtml(
  order: AdminOrder,
  settings: Pick<AdminStoreSettings, 'printer_width' | 'print_kitchen_copy'>
): string {
  const paperWidth: PrinterWidth =
    settings.printer_width === '58mm' ? '58mm' : '80mm';
  const customerHtml = buildCustomerReceiptBodyHtml(order);
  const kitchenHtml = settings.print_kitchen_copy
    ? `<div class="page-break"></div>${buildKitchenTicketBodyHtml(order)}`
    : '';

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml(order.order_number)}</title>
    <style>${getThermalBaseCss(paperWidth)}</style>
  </head>
  <body>
    ${customerHtml}
    ${kitchenHtml}
  </body>
</html>`;
}

interface ElectronGraciasPOS {
  printThermal?: (payload: {
    html: string;
    customerHtml: string;
    kitchenHtml: string | null;
    paperWidth: PrinterWidth;
    printKitchenCopy: boolean;
    orderNumber: string;
  }) => Promise<void> | void;
}

export async function printOrderTickets(
  order: AdminOrder,
  settings: Pick<AdminStoreSettings, 'printer_width' | 'print_kitchen_copy'>
): Promise<void> {
  const paperWidth: PrinterWidth =
    settings.printer_width === '58mm' ? '58mm' : '80mm';
  const fullHtml = buildThermalDocumentHtml(order, {
    printer_width: paperWidth,
    print_kitchen_copy: settings.print_kitchen_copy,
  });

  const bridge = (
    window as unknown as { graciasPOS?: ElectronGraciasPOS }
  ).graciasPOS;

  if (bridge?.printThermal) {
    const css = getThermalBaseCss(paperWidth);
    const wrap = (body: string) =>
      `<!doctype html><html><head><meta charset="UTF-8"><style>${css}</style></head><body>${body}</body></html>`;

    await bridge.printThermal({
      html: fullHtml,
      customerHtml: wrap(buildCustomerReceiptBodyHtml(order)),
      kitchenHtml: settings.print_kitchen_copy
        ? wrap(buildKitchenTicketBodyHtml(order))
        : null,
      paperWidth,
      printKitchenCopy: settings.print_kitchen_copy,
      orderNumber: order.order_number,
    });
    return;
  }

  // Web browser fallback: top-level Print Portal (#gracias-print-root) directly in document.body
  if (typeof document === 'undefined') return;

  const existingRoot = document.getElementById('gracias-print-root');
  if (existingRoot) existingRoot.remove();
  const existingPageStyle = document.getElementById('gracias-page-size');
  if (existingPageStyle) existingPageStyle.remove();

  const pageStyle = document.createElement('style');
  pageStyle.id = 'gracias-page-size';
  pageStyle.textContent = `@page { size: ${paperWidth} auto; margin: 0; }`;
  document.head.appendChild(pageStyle);

  const printRoot = document.createElement('div');
  printRoot.id = 'gracias-print-root';
  printRoot.setAttribute('data-width', paperWidth);

  const customerBody = buildCustomerReceiptBodyHtml(order);
  const kitchenBody = settings.print_kitchen_copy
    ? `<div class="page-break"></div>${buildKitchenTicketBodyHtml(order)}`
    : '';
  printRoot.innerHTML = `${customerBody}${kitchenBody}`;
  document.body.appendChild(printRoot);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener('afterprint', cleanup);
    printRoot.remove();
    pageStyle.remove();
  };

  window.addEventListener('afterprint', cleanup, { once: true });

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          try {
            window.print();
          } finally {
            setTimeout(cleanup, 60000);
            resolve();
          }
        }, 120);
      });
    });
  });
}
