import { RECEIPT_LOGO_DATA_URL } from '../assets/receiptLogo';
import type {
  AdminOrder,
  AdminStoreSettings,
  PrinterWidth,
} from '../types/admin';
import { formatOrderItemLine } from './orderFormat';

export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeMoney(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
}

export function formatReceiptDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return String(iso);
  }
}

export function formatReceiptTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return String(iso);
  }
}

export function getReceiptFulfillmentText(order: AdminOrder): string {
  if (order.order_type === 'dine_in') {
    return order.table_number
      ? `SUR PLACE - Table ${order.table_number}`
      : 'SUR PLACE';
  }
  if (order.order_type === 'delivery') {
    return 'LIVRAISON';
  }
  return 'COMPTOIR';
}

export function getReceiptSourceLabel(source: string): string {
  return source === 'pos' ? 'CAISSE' : 'WEB';
}

function getThermalBaseCss(paperWidth: PrinterWidth): string {
  const is58 = paperWidth === '58mm';
  const safeWidth = is58 ? '48mm' : '72mm';
  const baseFontSize = is58 ? '12px' : '14px';
  const logoWidth = is58 ? '84px' : '118px';
  const brandSize = is58 ? '18px' : '20px';
  const storeInfoSize = is58 ? '11.5px' : '13px';
  const metaSize = is58 ? '12px' : '13.5px';
  const orderNumSize = is58 ? '21px' : '24px';
  const itemSize = is58 ? '12.5px' : '14.5px';
  const noteSize = is58 ? '11.5px' : '13px';
  const totalSize = is58 ? '16px' : '18px';
  const kitchenItemSize = is58 ? '14px' : '16px';
  const footerSize = is58 ? '12px' : '13.5px';

  return `
    @page {
      size: ${paperWidth} auto;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      color: #000000;
    }
    html, body {
      width: ${safeWidth};
      background: #FFFFFF;
      color: #000000;
      direction: ltr;
      font-family: 'Courier New', 'Consolas', 'Arial', monospace;
      font-size: ${baseFontSize};
      font-weight: 600;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .ticket {
      width: ${safeWidth};
      padding: 3.5mm 1mm 6mm;
      background: #FFFFFF;
      color: #000000;
      direction: ltr;
      text-align: left;
    }
    .logo-wrap {
      text-align: center;
      margin-bottom: 5px;
    }
    .receipt-logo {
      display: block;
      margin: 0 auto;
      width: ${logoWidth};
      height: auto;
      object-fit: contain;
      filter: grayscale(100%) contrast(200%);
      -webkit-filter: grayscale(100%) contrast(200%);
    }
    .center { text-align: center; }
    .bold { font-weight: 800; }
    .brand {
      font-size: ${brandSize};
      font-weight: 900;
      letter-spacing: 2px;
      text-align: center;
      color: #000000;
    }
    .store-info {
      text-align: center;
      font-size: ${storeInfoSize};
      font-weight: 600;
      color: #000000;
      margin-top: 2px;
    }
    .order-num {
      font-size: ${orderNumSize};
      font-weight: 900;
      text-align: center;
      color: #000000;
      margin: 5px 0;
      letter-spacing: 1px;
    }
    .divider {
      border-top: 1.5px dashed #000000;
      margin: 6px 0;
    }
    .divider-solid {
      border-top: 2px solid #000000;
      margin: 6px 0;
    }
    .meta {
      font-size: ${metaSize};
      font-weight: 600;
      color: #000000;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    .status-rejected {
      border: 1.5px solid #000000;
      padding: 4px 6px;
      margin: 6px 0;
      font-size: ${metaSize};
      font-weight: 800;
      color: #000000;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 6px;
      margin: 5px 0;
      font-size: ${itemSize};
      font-weight: 700;
      color: #000000;
    }
    .item-name {
      flex: 1;
      min-width: 0;
      font-weight: 700;
      color: #000000;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    .item-price {
      white-space: nowrap;
      flex-shrink: 0;
      font-weight: 700;
      color: #000000;
    }
    .item-note {
      margin-top: 2px;
      padding-left: 8px;
      font-size: ${noteSize};
      font-weight: 600;
      color: #000000;
      overflow-wrap: break-word;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: ${totalSize};
      font-weight: 800;
      color: #000000;
      margin: 7px 0;
    }
    .kitchen-item {
      font-size: ${kitchenItemSize};
      font-weight: 900;
      color: #000000;
      margin: 8px 0;
      line-height: 1.3;
      overflow-wrap: break-word;
    }
    .kitchen-note {
      margin-top: 2px;
      padding-left: 10px;
      font-size: ${metaSize};
      font-weight: 700;
      color: #000000;
    }
    .footer {
      text-align: center;
      font-size: ${footerSize};
      font-weight: 700;
      color: #000000;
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
      const note = (item as { note?: string }).note?.trim();

      return `
        <div class="row">
          <div class="item-name">
            <span>${escapeHtml(frLine)}</span>
            ${note ? `<div class="item-note">Note : ${escapeHtml(note)}</div>` : ''}
          </div>
          <div class="item-price">${safeMoney(item.line_total)} DA</div>
        </div>
      `;
    })
    .join('');

  const deliveryBlock =
    order.order_type === 'delivery'
      ? `
        ${order.customer_phone ? `<div class="meta">Tél : ${escapeHtml(order.customer_phone)}</div>` : ''}
        ${order.delivery_address ? `<div class="meta">Adresse : ${escapeHtml(order.delivery_address)}</div>` : ''}
      `
      : '';

  const rejectedBlock =
    order.status === 'rejected'
      ? `
        <div class="status-rejected">
          <div>STATUT : REFUSÉE</div>
          ${order.rejection_reason ? `<div>Motif : ${escapeHtml(order.rejection_reason)}</div>` : ''}
        </div>
      `
      : '';

  const deliveryFee = safeMoney(order.delivery_fee);
  const deliveryFeeRow =
    deliveryFee > 0
      ? `
        <div class="row">
          <span>Sous-total</span>
          <span>${safeMoney(order.subtotal)} DA</span>
        </div>
        <div class="row">
          <span>Livraison</span>
          <span>${deliveryFee} DA</span>
        </div>
      `
      : '';

  return `
    <div class="ticket" dir="ltr" lang="fr">
      <div class="logo-wrap">
        <img class="receipt-logo" src="${RECEIPT_LOGO_DATA_URL}" alt="Gracias" />
      </div>
      <div class="brand">GRACIAS</div>
      <div class="store-info">Takbou / Medea · Tél : 0560 68 74 62</div>
      <div class="center meta" style="margin-top: 2px;">Reçu Client · ${escapeHtml(getReceiptSourceLabel(order.source))}</div>
      <div class="divider-solid"></div>
      <div class="order-num">${escapeHtml(order.order_number)}</div>
      <div class="center meta">${escapeHtml(getReceiptFulfillmentText(order))}</div>
      <div class="center meta">${escapeHtml(formatReceiptDate(order.created_at))}</div>
      ${deliveryBlock}
      ${rejectedBlock}
      <div class="divider"></div>
      ${itemsHtml}
      <div class="divider"></div>
      ${deliveryFeeRow}
      <div class="total-row">
        <span>TOTAL</span>
        <span>${safeMoney(order.total)} DA</span>
      </div>
      <div class="divider"></div>
      <div class="footer">
        <div>Merci pour votre visite !</div>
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
      const note = (item as { note?: string }).note?.trim();

      return `
        <div class="kitchen-item">
          <div>${escapeHtml(frLine)}</div>
          ${note ? `<div class="kitchen-note">Note : ${escapeHtml(note)}</div>` : ''}
        </div>
      `;
    })
    .join('');

  return `
    <div class="ticket" dir="ltr" lang="fr">
      <div class="center meta bold">BON CUISINE</div>
      <div class="order-num">${escapeHtml(order.order_number)}</div>
      <div class="center meta bold">${escapeHtml(getReceiptFulfillmentText(order))}</div>
      <div class="center meta">${escapeHtml(formatReceiptTime(order.created_at))}</div>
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
<html lang="fr" dir="ltr">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'none'; frame-src 'none';" />
    <title>${escapeHtml(order.order_number)}</title>
    <style>${getThermalBaseCss(paperWidth)}</style>
  </head>
  <body dir="ltr">
    ${customerHtml}
    ${kitchenHtml}
  </body>
</html>`;
}

function createEl(
  tag: keyof HTMLElementTagNameMap,
  className?: string,
  text?: string
): HTMLElement {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function buildCustomerReceiptDom(order: AdminOrder): HTMLElement {
  const ticket = createEl('div', 'ticket');
  ticket.setAttribute('dir', 'ltr');
  ticket.setAttribute('lang', 'fr');

  const logoWrap = createEl('div', 'logo-wrap');
  const logoImg = document.createElement('img');
  logoImg.className = 'receipt-logo';
  logoImg.src = RECEIPT_LOGO_DATA_URL;
  logoImg.alt = 'Gracias';
  logoWrap.appendChild(logoImg);
  ticket.appendChild(logoWrap);

  ticket.appendChild(createEl('div', 'brand', 'GRACIAS'));
  ticket.appendChild(
    createEl('div', 'store-info', 'Takbou / Medea · Tél : 0560 68 74 62')
  );

  const sourceMeta = createEl(
    'div',
    'center meta',
    `Reçu Client · ${getReceiptSourceLabel(order.source)}`
  );
  sourceMeta.style.marginTop = '2px';
  ticket.appendChild(sourceMeta);

  ticket.appendChild(createEl('div', 'divider-solid'));
  ticket.appendChild(createEl('div', 'order-num', order.order_number));
  ticket.appendChild(
    createEl('div', 'center meta', getReceiptFulfillmentText(order))
  );
  ticket.appendChild(
    createEl('div', 'center meta', formatReceiptDate(order.created_at))
  );

  if (order.order_type === 'delivery') {
    if (order.customer_phone) {
      ticket.appendChild(
        createEl('div', 'meta', `Tél : ${order.customer_phone}`)
      );
    }
    if (order.delivery_address) {
      ticket.appendChild(
        createEl('div', 'meta', `Adresse : ${order.delivery_address}`)
      );
    }
  }

  if (order.status === 'rejected') {
    const rej = createEl('div', 'status-rejected');
    rej.appendChild(createEl('div', undefined, 'STATUT : REFUSÉE'));
    if (order.rejection_reason) {
      rej.appendChild(
        createEl('div', undefined, `Motif : ${order.rejection_reason}`)
      );
    }
    ticket.appendChild(rej);
  }

  ticket.appendChild(createEl('div', 'divider'));

  for (const item of order.items) {
    const row = createEl('div', 'row');
    const nameWrap = createEl('div', 'item-name');
    const frLine = formatOrderItemLine({
      nameFr: item.name_fr,
      nameAr: item.name_ar,
      size: item.size,
      supplements: item.supplements,
      lang: 'fr',
      qty: item.qty,
    });
    nameWrap.appendChild(createEl('span', undefined, frLine));
    const note = (item as { note?: string }).note?.trim();
    if (note) {
      nameWrap.appendChild(createEl('div', 'item-note', `Note : ${note}`));
    }
    row.appendChild(nameWrap);
    row.appendChild(
      createEl('div', 'item-price', `${safeMoney(item.line_total)} DA`)
    );
    ticket.appendChild(row);
  }

  ticket.appendChild(createEl('div', 'divider'));

  const deliveryFee = safeMoney(order.delivery_fee);
  if (deliveryFee > 0) {
    const subRow = createEl('div', 'row');
    subRow.appendChild(createEl('span', undefined, 'Sous-total'));
    subRow.appendChild(
      createEl('span', undefined, `${safeMoney(order.subtotal)} DA`)
    );
    ticket.appendChild(subRow);

    const feeRow = createEl('div', 'row');
    feeRow.appendChild(createEl('span', undefined, 'Livraison'));
    feeRow.appendChild(createEl('span', undefined, `${deliveryFee} DA`));
    ticket.appendChild(feeRow);
  }

  const totalRow = createEl('div', 'total-row');
  totalRow.appendChild(createEl('span', undefined, 'TOTAL'));
  totalRow.appendChild(
    createEl('span', undefined, `${safeMoney(order.total)} DA`)
  );
  ticket.appendChild(totalRow);

  ticket.appendChild(createEl('div', 'divider'));

  const footer = createEl('div', 'footer');
  footer.appendChild(createEl('div', undefined, 'Merci pour votre visite !'));
  ticket.appendChild(footer);

  return ticket;
}

function buildKitchenTicketDom(order: AdminOrder): HTMLElement {
  const ticket = createEl('div', 'ticket');
  ticket.setAttribute('dir', 'ltr');
  ticket.setAttribute('lang', 'fr');

  ticket.appendChild(createEl('div', 'center meta bold', 'BON CUISINE'));
  ticket.appendChild(createEl('div', 'order-num', order.order_number));
  ticket.appendChild(
    createEl('div', 'center meta bold', getReceiptFulfillmentText(order))
  );
  ticket.appendChild(
    createEl('div', 'center meta', formatReceiptTime(order.created_at))
  );
  ticket.appendChild(createEl('div', 'divider-solid'));

  for (const item of order.items) {
    const wrap = createEl('div', 'kitchen-item');
    const frLine = formatOrderItemLine({
      nameFr: item.name_fr,
      nameAr: item.name_ar,
      size: item.size,
      supplements: item.supplements,
      lang: 'fr',
      qty: item.qty,
    });
    wrap.appendChild(createEl('div', undefined, frLine));
    const note = (item as { note?: string }).note?.trim();
    if (note) {
      wrap.appendChild(createEl('div', 'kitchen-note', `Note : ${note}`));
    }
    ticket.appendChild(wrap);
  }

  ticket.appendChild(createEl('div', 'divider-solid'));
  return ticket;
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

  const bridge = window.graciasPOS;

  if (bridge?.printThermal) {
    const css = getThermalBaseCss(paperWidth);
    const wrap = (body: string) =>
      `<!doctype html><html lang="fr" dir="ltr"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'none'; frame-src 'none';"><style>${css}</style></head><body dir="ltr">${body}</body></html>`;

    const res = await bridge.printThermal({
      html: fullHtml,
      customerHtml: wrap(buildCustomerReceiptBodyHtml(order)),
      kitchenHtml: settings.print_kitchen_copy
        ? wrap(buildKitchenTicketBodyHtml(order))
        : null,
      paperWidth,
      printKitchenCopy: settings.print_kitchen_copy,
      orderNumber: order.order_number,
    });
    if (res && !res.ok && res.error) {
      throw new Error(res.error);
    }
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
  printRoot.setAttribute('dir', 'ltr');
  printRoot.setAttribute('lang', 'fr');

  printRoot.appendChild(buildCustomerReceiptDom(order));
  if (settings.print_kitchen_copy) {
    printRoot.appendChild(createEl('div', 'page-break'));
    printRoot.appendChild(buildKitchenTicketDom(order));
  }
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

  // Wait for embedded logo image to finish decoding before opening print dialog
  const imgs = Array.from(printRoot.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) {
        return typeof img.decode === 'function'
          ? img.decode().catch(() => {})
          : Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 1500);
      });
    })
  );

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
