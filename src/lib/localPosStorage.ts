import type { PosStorageKey } from '../types/electron';

const IDB_NAME = 'gracias_pos_storage';
const IDB_VERSION = 1;
const IDB_STORE = 'files';

let idbPromise: Promise<IDBDatabase | null> | null = null;

export function isElectronPos(): boolean {
  return typeof window !== 'undefined' && Boolean(window.graciasPOS?.isElectron);
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (idbPromise) return idbPromise;

  idbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return idbPromise;
}

async function idbRead<T>(key: PosStorageKey): Promise<T | null> {
  const db = await openIdb();
  if (!db) return null;

  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        resolve(req.result === undefined ? null : (req.result as T));
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbWrite<T>(key: PosStorageKey, data: T): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(data, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function readPersistentFile<T>(
  key: PosStorageKey
): Promise<T | null> {
  if (typeof window === 'undefined') return null;

  const bridge = window.graciasPOS;
  const electronRead = bridge?.storage?.read ?? bridge?.storageRead;
  if (bridge?.isElectron && typeof electronRead === 'function') {
    try {
      const result = await electronRead(key);
      return result === undefined ? null : (result as T | null);
    } catch {
      return null;
    }
  }

  return idbRead<T>(key);
}

export async function writePersistentFile<T>(
  key: PosStorageKey,
  data: T
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const bridge = window.graciasPOS;
  const electronWrite = bridge?.storage?.write ?? bridge?.storageWrite;
  if (bridge?.isElectron && typeof electronWrite === 'function') {
    try {
      const res = await electronWrite(key, data);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  }

  return idbWrite(key, data);
}

export const SUPABASE_TIMEOUT_MS = 3000;

export async function withTimeout<T>(
  promise: PromiseLike<T>,
  ms = SUPABASE_TIMEOUT_MS,
  label = 'Network request timed out'
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      const err = new Error(label);
      err.name = 'AbortError';
      reject(err);
    }, ms);
  });

  try {
    return await Promise.race([Promise.resolve(promise), timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export async function hashPinSha256(pin: string): Promise<string> {
  const normalized = `gracias-pos-pin-v1:${pin.trim()}`;
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    try {
      const buf = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(normalized)
      );
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to deterministic fallback if crypto.subtle unavailable on file://
    }
  }

  // Deterministic 64-bit FNV-1a hex fallback for non-secure contexts
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fnv:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}
