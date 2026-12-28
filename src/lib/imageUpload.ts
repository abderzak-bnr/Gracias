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
  return pathPart ? decodeURIComponent(pathPart) : null;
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
    throw new Error(error.message);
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

  const randomSuffix = Math.random().toString(36).slice(2, 6);
  const objectPath = `items/item-${Date.now()}-${randomSuffix}.webp`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(objectPath, blob, {
      upsert: false,
      contentType: 'image/webp',
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(objectPath);

  return {
    publicUrl: data.publicUrl,
    originalSizeKb,
    compressedSizeKb,
  };
}
