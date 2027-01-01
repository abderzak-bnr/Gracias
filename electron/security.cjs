'use strict';

const path = require('node:path');
const { fileURLToPath } = require('node:url');

const ALLOWED_PAPER_WIDTHS = new Set(['58mm', '80mm']);
const ALLOWED_STORAGE_KEYS = new Set([
  'orders.json',
  'menu.json',
  'sync-queue.json',
  'counters.json',
  'settings.json',
]);
const MAX_PRINTER_NAME_LENGTH = 200;
const MAX_RECEIPT_HTML_BYTES = 262144; // 256 KB
const MAX_STORAGE_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_LOCAL_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const SAFE_IMAGE_FILENAME_RE = /^[a-zA-Z0-9._-]{1,120}\.(webp|png|jpe?g)$/i;
function hasControlChars(str) {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 32 || code === 127) {
      return true;
    }
  }
  return false;
}

const PRINT_CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; script-src \'none\'; frame-src \'none\';">';

const DANGEROUS_HTML_PATTERNS = [
  /<\s*script\b/i,
  /<\s*\/\s*script\b/i,
  /<\s*iframe\b/i,
  /<\s*object\b/i,
  /<\s*embed\b/i,
  /<\s*link\b/i,
  /<\s*meta\b[^>]*http-equiv\s*=\s*["']?\s*refresh/i,
  /\bon[a-z]+\s*=/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
];

function isPlainObject(value) {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function getSafeDevOrigin(devUrl, isPackaged) {
  if (isPackaged || typeof devUrl !== 'string' || !devUrl.trim()) {
    return null;
  }
  try {
    const parsed = new URL(devUrl.trim());
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

function isAllowedInAppUrl(targetUrl, devUrl, isPackaged, distIndexPath) {
  if (typeof targetUrl !== 'string' || !targetUrl) return false;
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol === 'gracias:') {
      return parsed.hostname === 'pos';
    }
    if (parsed.protocol === 'file:' && typeof distIndexPath === 'string' && distIndexPath) {
      try {
        const requestedFile = path.resolve(fileURLToPath(parsed));
        const allowedFile = path.resolve(distIndexPath);
        if (process.platform === 'win32') {
          return requestedFile.toLowerCase() === allowedFile.toLowerCase();
        }
        return requestedFile === allowedFile;
      } catch {
        return false;
      }
    }
    const devOrigin = getSafeDevOrigin(devUrl, isPackaged);
    if (devOrigin) {
      return parsed.origin === devOrigin;
    }
    return false;
  } catch {
    return false;
  }
}

function isTrustedExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function isAuthorizedIpcEvent(event, mainWindow, devUrl, isPackaged, distIndexPath) {
  if (!event || !mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;

  const frameUrl =
    (event.senderFrame && typeof event.senderFrame.url === 'string'
      ? event.senderFrame.url
      : '') ||
    (typeof event.sender.getURL === 'function' ? event.sender.getURL() : '');

  return isAllowedInAppUrl(frameUrl, devUrl, isPackaged, distIndexPath);
}

function validateStorageKey(key) {
  if (typeof key !== 'string' || !ALLOWED_STORAGE_KEYS.has(key)) {
    return { ok: false, error: 'Disallowed storage key' };
  }
  return { ok: true, value: key };
}

function validateStorageWritePayload(key, data) {
  const keyCheck = validateStorageKey(key);
  if (!keyCheck.ok) {
    return keyCheck;
  }
  if (data === undefined) {
    return { ok: false, error: 'Storage payload cannot be undefined' };
  }
  let serialized;
  try {
    serialized = JSON.stringify(data);
  } catch {
    return { ok: false, error: 'Storage payload is not JSON-serializable' };
  }
  if (typeof serialized !== 'string') {
    return { ok: false, error: 'Storage payload is not JSON-serializable' };
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_STORAGE_FILE_BYTES) {
    return { ok: false, error: 'Storage payload exceeds size limit' };
  }
  return {
    ok: true,
    value: {
      key: keyCheck.value,
      serialized,
    },
  };
}

function validatePaperWidth(paperWidth) {
  if (paperWidth === undefined || paperWidth === null) {
    return { ok: true, value: '80mm' };
  }
  if (typeof paperWidth !== 'string' || !ALLOWED_PAPER_WIDTHS.has(paperWidth)) {
    return { ok: false, error: 'Invalid paperWidth (must be 58mm or 80mm)' };
  }
  return { ok: true, value: paperWidth };
}

function validateSaveConfigPayload(partial) {
  if (!isPlainObject(partial)) {
    return { ok: false, error: 'Invalid config payload' };
  }

  const clean = {};

  if ('printerName' in partial) {
    if (
      typeof partial.printerName !== 'string' ||
      partial.printerName.length > MAX_PRINTER_NAME_LENGTH ||
      hasControlChars(partial.printerName)
    ) {
      return { ok: false, error: 'Invalid printerName' };
    }
    clean.printerName = partial.printerName.trim();
  }

  if ('usePrinterDefaultPageSize' in partial) {
    if (typeof partial.usePrinterDefaultPageSize !== 'boolean') {
      return { ok: false, error: 'Invalid usePrinterDefaultPageSize' };
    }
    clean.usePrinterDefaultPageSize = partial.usePrinterDefaultPageSize;
  }

  return { ok: true, value: clean };
}

function sanitizeAndValidateReceiptHtml(html) {
  if (typeof html !== 'string' || !html.trim()) {
    return { ok: false, error: 'Empty thermal receipt HTML' };
  }

  if (Buffer.byteLength(html, 'utf8') > MAX_RECEIPT_HTML_BYTES) {
    return { ok: false, error: 'Thermal receipt HTML exceeds size limit' };
  }

  for (const pattern of DANGEROUS_HTML_PATTERNS) {
    if (pattern.test(html)) {
      return { ok: false, error: 'Disallowed markup in thermal receipt HTML' };
    }
  }

  let hardenedHtml = html;
  if (/<head\b[^>]*>/i.test(hardenedHtml)) {
    hardenedHtml = hardenedHtml.replace(
      /<head\b[^>]*>/i,
      (match) => `${match}${PRINT_CSP_META}`
    );
  } else {
    hardenedHtml = `<!doctype html><html lang="fr" dir="ltr"><head><meta charset="UTF-8">${PRINT_CSP_META}</head><body>${hardenedHtml}</body></html>`;
  }

  return { ok: true, value: hardenedHtml };
}

function validatePrintThermalPayload(payload) {
  if (!isPlainObject(payload)) {
    return { ok: false, error: 'Invalid print payload' };
  }

  const widthCheck = validatePaperWidth(payload.paperWidth);
  if (!widthCheck.ok) {
    return widthCheck;
  }

  const rawCustomerHtml = payload.customerHtml || payload.html;
  const customerCheck = sanitizeAndValidateReceiptHtml(rawCustomerHtml);
  if (!customerCheck.ok) {
    return customerCheck;
  }

  let kitchenHtml = null;
  if (payload.printKitchenCopy === true && payload.kitchenHtml) {
    const kitchenCheck = sanitizeAndValidateReceiptHtml(payload.kitchenHtml);
    if (!kitchenCheck.ok) {
      return kitchenCheck;
    }
    kitchenHtml = kitchenCheck.value;
  }

  return {
    ok: true,
    value: {
      paperWidth: widthCheck.value,
      customerHtml: customerCheck.value,
      kitchenHtml,
    },
  };
}

function isSafeLocalImageFilename(name) {
  return (
    typeof name === 'string' &&
    !name.includes('..') &&
    !name.includes('/') &&
    !name.includes('\\') &&
    SAFE_IMAGE_FILENAME_RE.test(name)
  );
}

function validateImageCacheUrl(rawUrl) {
  if (!isTrustedExternalUrl(rawUrl)) {
    return { ok: false, error: 'Untrusted image URL' };
  }
  return { ok: true, value: rawUrl.trim() };
}

function validateLocalImageSavePayload(payload) {
  if (!isPlainObject(payload)) {
    return { ok: false, error: 'Invalid image payload' };
  }
  if (!isSafeLocalImageFilename(payload.fileName)) {
    return { ok: false, error: 'Invalid image filename' };
  }
  if (typeof payload.base64Data !== 'string' || !payload.base64Data.trim()) {
    return { ok: false, error: 'Empty image data' };
  }
  const cleanB64 = payload.base64Data.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '');
  const buffer = Buffer.from(cleanB64, 'base64');
  if (!buffer.length || buffer.length > MAX_LOCAL_IMAGE_BYTES) {
    return { ok: false, error: 'Image size out of bounds' };
  }
  return {
    ok: true,
    value: {
      fileName: payload.fileName,
      buffer,
    },
  };
}

module.exports = {
  ALLOWED_STORAGE_KEYS,
  getSafeDevOrigin,
  isAllowedInAppUrl,
  isTrustedExternalUrl,
  isAuthorizedIpcEvent,
  isSafeLocalImageFilename,
  validatePaperWidth,
  validateSaveConfigPayload,
  validateStorageKey,
  validateStorageWritePayload,
  validateImageCacheUrl,
  validateLocalImageSavePayload,
  sanitizeAndValidateReceiptHtml,
  validatePrintThermalPayload,
};
