import { isElectronPos } from './localPosStorage';
import { isLocalOnlyMode } from './offlinePOS';

const IMAGE_MAP_STORAGE_KEY = 'gracias_local_image_map';
export const LOCAL_IMAGES_UPDATED_EVENT = 'gracias-local-images-updated';

let inMemoryMap: Record<string, string> | null = null;
let isCachingBatch = false;

function loadImageMap(): Record<string, string> {
  if (inMemoryMap) return inMemoryMap;
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(IMAGE_MAP_STORAGE_KEY);
    if (!raw) {
      inMemoryMap = {};
      return inMemoryMap;
    }
    const parsed = JSON.parse(raw);
    inMemoryMap =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : {};
    return inMemoryMap;
  } catch {
    inMemoryMap = {};
    return inMemoryMap;
  }
}

function saveImageMap(next: Record<string, string>): void {
  inMemoryMap = next;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(IMAGE_MAP_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(LOCAL_IMAGES_UPDATED_EVENT));
}

export function getCachedImageCount(): number {
  return Object.keys(loadImageMap()).length;
}

/**
 * Resolves a menu item's image URL for display in Electron POS.
 * If a local disk copy exists (`gracias://pos/local-images/...`),
 * returns it immediately so images load at 0ms even offline or in Local-Only Mode.
 */
export function resolvePosImageUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('gracias://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  if (!isElectronPos()) {
    return trimmed;
  }
  const map = loadImageMap();
  return map[trimmed] || trimmed;
}

export async function cacheMenuImagesToDisk(
  urls: Array<string | null | undefined>,
  options?: {
    force?: boolean;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<{ cached: number; total: number }> {
  if (typeof window === 'undefined') return { cached: 0, total: 0 };
  const bridge = window.graciasPOS;
  if (!bridge?.isElectron || typeof bridge.cacheImage !== 'function') {
    return { cached: 0, total: 0 };
  }
  if (!options?.force && isLocalOnlyMode()) {
    return { cached: 0, total: 0 };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { cached: 0, total: 0 };
  }
  if (isCachingBatch) {
    return { cached: 0, total: 0 };
  }

  const uniqueRemoteUrls = Array.from(
    new Set(
      urls
        .filter((u): u is string => typeof u === 'string' && /^https:\/\//i.test(u.trim()))
        .map((u) => u.trim())
    )
  );

  if (uniqueRemoteUrls.length === 0) {
    return { cached: 0, total: 0 };
  }

  const map = { ...loadImageMap() };
  const pending = options?.force
    ? uniqueRemoteUrls
    : uniqueRemoteUrls.filter((u) => !map[u]);

  if (pending.length === 0) {
    return { cached: uniqueRemoteUrls.length, total: uniqueRemoteUrls.length };
  }

  isCachingBatch = true;
  let completed = 0;
  let updatedAny = false;

  try {
    const CONCURRENCY = 4;
    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      const chunk = pending.slice(i, i + CONCURRENCY);
      const results = await Promise.all(
        chunk.map(async (remoteUrl) => {
          try {
            const res = await bridge.cacheImage!(remoteUrl);
            if (res?.ok && res.localUrl) {
              return { remoteUrl, localUrl: res.localUrl };
            }
          } catch {
            // Skip failed single image
          }
          return null;
        })
      );

      for (const item of results) {
        if (item) {
          map[item.remoteUrl] = item.localUrl;
          updatedAny = true;
        }
      }

      completed += chunk.length;
      options?.onProgress?.(completed, pending.length);
    }

    if (updatedAny) {
      saveImageMap(map);
    }
  } finally {
    isCachingBatch = false;
  }

  return {
    cached: Object.keys(map).filter((k) => uniqueRemoteUrls.includes(k)).length,
    total: uniqueRemoteUrls.length,
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image blob'));
    reader.readAsDataURL(blob);
  });
}

export async function saveCompressedImageToDisk(
  blob: Blob,
  mappedRemoteUrl?: string
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const bridge = window.graciasPOS;
  if (!bridge?.isElectron || typeof bridge.saveLocalImage !== 'function') {
    return null;
  }

  try {
    const base64Data = await blobToBase64(blob);
    const suffix = Math.random().toString(36).slice(2, 8);
    const fileName = `local-${Date.now()}-${suffix}.webp`;
    const res = await bridge.saveLocalImage({ fileName, base64Data });
    if (res?.ok && res.localUrl) {
      if (mappedRemoteUrl) {
        const nextMap = { ...loadImageMap(), [mappedRemoteUrl]: res.localUrl };
        saveImageMap(nextMap);
      }
      return res.localUrl;
    }
  } catch {
    // Ignore disk cache write errors
  }
  return null;
}
