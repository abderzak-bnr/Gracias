import type { FulfillmentMode, OrderLineItem } from '../types/order';

export const MAX_IMAGE_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB before compression
export const MAX_IMAGE_OUTPUT_BYTES = 5 * 1024 * 1024; // 5 MB after compression
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
export const ALLOWED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
]);

function stripControlChars(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if ((code >= 32 && code !== 127) || code > 127) {
      out += str[i];
    }
  }
  return out;
}

export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return stripControlChars(value).trim().slice(0, maxLength);
}

export function isSafeCategorySlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 60;
}

export function isValidImageSignature(
  bytes: Uint8Array,
  mimeType: string
): boolean {
  if (bytes.length < 12) return false;

  if (mimeType === 'image/jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (mimeType === 'image/png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (mimeType === 'image/webp') {
    // RIFF....WEBP
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }

  return false;
}

export function validateImageFileMetaAndBytes(params: {
  mimeType: string;
  fileName: string;
  fileSizeBytes: number;
  headerBytes: Uint8Array;
}): { ok: true } | { ok: false; error: string } {
  const mime = params.mimeType.toLowerCase().trim();
  const dotIdx = params.fileName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? params.fileName.slice(dotIdx).toLowerCase() : '';

  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return {
      ok: false,
      error: 'Format non autorisé. Utilisez uniquement JPG, PNG ou WebP.',
    };
  }

  if (ext && !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'Extension de fichier non autorisée (.jpg, .png, .webp uniquement).',
    };
  }

  if (
    !Number.isFinite(params.fileSizeBytes) ||
    params.fileSizeBytes <= 0 ||
    params.fileSizeBytes > MAX_IMAGE_INPUT_BYTES
  ) {
    return {
      ok: false,
      error: 'La taille de l’image doit être inférieure à 10 Mo.',
    };
  }

  if (!isValidImageSignature(params.headerBytes, mime)) {
    return {
      ok: false,
      error: 'Le contenu du fichier ne correspond pas à une image valide.',
    };
  }

  return { ok: true };
}

export function validateCustomerOrderInput(input: {
  fulfillment: FulfillmentMode;
  tableNumber?: string;
  phone?: string;
  address?: string;
  items: OrderLineItem[];
}): { ok: true } | { ok: false; error: string } {
  if (input.fulfillment !== 'dine-in' && input.fulfillment !== 'delivery') {
    return { ok: false, error: 'Mode de commande invalide.' };
  }

  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) {
    return { ok: false, error: 'La commande doit contenir entre 1 et 50 articles.' };
  }

  for (const line of input.items) {
    if (!line?.item?.id || typeof line.item.id !== 'string') {
      return { ok: false, error: 'Article invalide dans le panier.' };
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 50) {
      return { ok: false, error: 'Quantité d’article invalide (1 à 50).' };
    }
    if (typeof line.note === 'string' && line.note.length > 200) {
      return { ok: false, error: 'Note cuisine trop longue (max 200 caractères).' };
    }
  }

  if (input.fulfillment === 'dine-in') {
    const cleanTable = sanitizeText(input.tableNumber ?? '', 20);
    if (input.tableNumber && cleanTable.length > 20) {
      return { ok: false, error: 'Numéro de table invalide.' };
    }
  } else {
    const digitsOnly = (input.phone ?? '').replace(/\D/g, '');
    if (digitsOnly.length < 9 || digitsOnly.length > 10) {
      return { ok: false, error: 'Numéro de téléphone invalide (9 à 10 chiffres).' };
    }
    const cleanAddress = sanitizeText(input.address ?? '', 300);
    if (cleanAddress.length < 3) {
      return { ok: false, error: 'Adresse de livraison invalide.' };
    }
  }

  return { ok: true };
}

export function mapSafeErrorMessage(_err: unknown, fallback: string): string {
  return fallback;
}
