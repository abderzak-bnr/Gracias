export type PosPaperWidth = '80mm' | '58mm';

export interface PosPrinterInfo {
  name: string;
  displayName?: string;
  description?: string;
  status?: number;
  isDefault?: boolean;
}

export interface PosLocalConfig {
  printerName: string;
  usePrinterDefaultPageSize: boolean;
}

export interface PosPrintResult {
  ok: boolean;
  error?: string;
}

export interface PosPrintThermalPayload {
  html: string;
  customerHtml: string;
  kitchenHtml: string | null;
  paperWidth: PosPaperWidth;
  printKitchenCopy: boolean;
  orderNumber: string;
}

export type PosStorageKey =
  | 'orders.json'
  | 'menu.json'
  | 'sync-queue.json'
  | 'counters.json'
  | 'settings.json';

export interface PosStorageBridge {
  read: (key: PosStorageKey) => Promise<unknown>;
  write: (key: PosStorageKey, data: unknown) => Promise<{ ok: boolean; error?: string }>;
}

export interface PosCacheImageResult {
  ok: boolean;
  localUrl?: string;
  fileName?: string;
  error?: string;
}

export interface GraciasPOSBridge {
  isElectron: true;
  getPrinters: () => Promise<PosPrinterInfo[]>;
  getConfig: () => Promise<PosLocalConfig>;
  saveConfig: (partial: Partial<PosLocalConfig>) => Promise<PosLocalConfig>;
  printThermal: (payload: PosPrintThermalPayload) => Promise<PosPrintResult>;
  printTest: (paperWidth: PosPaperWidth) => Promise<PosPrintResult>;
  getAppVersion: () => Promise<string>;
  storage?: PosStorageBridge;
  storageRead?: (key: PosStorageKey) => Promise<unknown>;
  storageWrite?: (
    key: PosStorageKey,
    data: unknown
  ) => Promise<{ ok: boolean; error?: string }>;
  cacheImage?: (url: string) => Promise<PosCacheImageResult>;
  saveLocalImage?: (payload: {
    fileName: string;
    base64Data: string;
  }) => Promise<PosCacheImageResult>;
  listLocalImages?: () => Promise<string[]>;
}

declare global {
  interface Window {
    graciasPOS?: GraciasPOSBridge;
  }
}
