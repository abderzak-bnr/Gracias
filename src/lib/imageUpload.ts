import {
  MAX_IMAGE_OUTPUT_BYTES,
  validateImageFileMetaAndBytes,
} from './security';
import { supabase } from './supabase';

const BUCKET_NAME = 'menu-images';
const MAX_DIMENSION = 800;
const WEBP_QUALITY = 0.82;

export interface CompressedImageResult {
  blob: Blob;
  originalSizeKb: number;
  compressedSizeKb: number;
}

export interface UploadedImageResult {
  publicUrl: string;
  originalSizeKb: number;
  compressedSizeKb: number;
}

function generateSecureSuffix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function readFileHeaderBytes(file: File, count = 16): Promise<Uint8Array> {
  const slice = file.slice(0, count);
  const buffer = await slice.arrayBuffer();
  return new Uint8Array(buffer);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Impossible de lire le fichier image.'));
    };
    img.src = objectUrl;
  });
}

export async function compressImageToWebP(
  file: File
): Promise<CompressedImageResult> {
  const headerBytes = await readFileHeaderBytes(file, 16);
  const validation = validateImageFileMetaAndBytes({
    mimeType: file.type,
    fileName: file.name,
    fileSizeBytes: file.size,
    headerBytes,
  });

  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const img = await loadImageElement(file);
  const { naturalWidth, naturalHeight } = img;

  if (!naturalWidth || !naturalHeight) {
    throw new Error('Dimensions d’image invalides.');
  }

  let targetWidth = naturalWidth;
  let targetHeight = naturalHeight;

  if (naturalWidth > MAX_DIMENSION || naturalHeight > MAX_DIMENSION) {
    const ratio = Math.min(
      MAX_DIMENSION / naturalWidth,
      MAX_DIMENSION / naturalHeight
    );
    targetWidth = Math.round(naturalWidth * ratio);
    targetHeight = Math.round(naturalHeight * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte Canvas indisponible.');
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) {
          reject(new Error('Échec de la compression WebP.'));
          return;
        }
        resolve(result);
      },
      'image/webp',
      WEBP_QUALITY
    );
  });

  if (blob.size > MAX_IMAGE_OUTPUT_BYTES) {
    throw new Error('Image compressée trop volumineuse (max 5 Mo).');
  }

  return {
    blob,
    originalSizeKb: Math.max(1, Math.round(file.size / 1024)),
    compressedSizeKb: Math.max(1, Math.round(blob.size / 1024)),
  };
}

export function extractMenuImagesObjectPath(
  imageUrl: string | null | undefined
): string | null {
  if (!imageUrl) return null;
  const marker = `/storage/v1/object/public/${BUCKET_NAME}/`;
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return null;
  const pathPart = imageUrl.slice(idx + marker.length).split('?')[0];
  if (!pathPart) return null;
  try {
    const decoded = decodeURIComponent(pathPart);
    if (
      !decoded.startsWith('items/') ||
      decoded.includes('..') ||
      decoded.includes('\\')
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function deleteMenuImageIfOwned(
  imageUrl: string | null | undefined
): Promise<void> {
  if (!supabase) return;
  const objectPath = extractMenuImagesObjectPath(imageUrl);
  if (!objectPath) return;

  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .remove([objectPath]);

  if (error) {
    throw new Error('Impossible de supprimer l’ancienne image.');
  }
}

export async function uploadMenuImage(
  file: File
): Promise<UploadedImageResult> {
  if (!supabase) {
    throw new Error('Supabase non configuré.');
  }

  const { blob, originalSizeKb, compressedSizeKb } =
    await compressImageToWebP(file);

  const objectPath = `items/item-${generateSecureSuffix()}.webp`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(objectPath, blob, {
      upsert: false,
      contentType: 'image/webp',
    });

  if (uploadError) {
    throw new Error('Échec de l’envoi de l’image.');
  }

  const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(objectPath);

  return {
    publicUrl: data.publicUrl,
    originalSizeKb,
    compressedSizeKb,
  };
}
