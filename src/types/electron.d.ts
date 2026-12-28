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

export interface GraciasPOSBridge {
  isElectron: true;
  getPrinters: () => Promise<PosPrinterInfo[]>;
  getConfig: () => Promise<PosLocalConfig>;
  saveConfig: (partial: Partial<PosLocalConfig>) => Promise<PosLocalConfig>;
  printThermal: (payload: PosPrintThermalPayload) => Promise<PosPrintResult>;
  printTest: (paperWidth: PosPaperWidth) => Promise<PosPrintResult>;
  getAppVersion: () => Promise<string>;
}

declare global {
  interface Window {
    graciasPOS?: GraciasPOSBridge;
  }
}
