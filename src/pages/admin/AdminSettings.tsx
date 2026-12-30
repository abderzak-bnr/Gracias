import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Printer,
  RefreshCw,
  Save,
} from 'lucide-react';
import { AdminQrGenerator } from '../../components/admin/AdminQrGenerator';
import { supabase } from '../../lib/supabase';
import type { AdminLanguage, PrinterWidth } from '../../types/admin';
import type { PosPrinterInfo } from '../../types/electron';

interface AdminSettingsProps {
  lang: AdminLanguage;
}

const SETTINGS_COPY = {
  ordersSectionTitle: {
    fr: 'Commandes en ligne',
    ar: 'الطلبات عبر الإنترنت',
  },
  acceptingLabel: {
    fr: 'Accepter les commandes clients',
    ar: 'استقبال طلبات الزبائن',
  },
  acceptingHint: {
    fr: 'Activez ou suspendez la prise de commande depuis le menu QR.',
    ar: 'تفعيل أو إيقاف استقبال الطلبات من قائمة الزبائن.',
  },
  deliveryFeeLabel: {
    fr: 'Frais de livraison (DA)',
    ar: 'رسوم التوصيل (د.ج)',
  },
  printerSectionTitle: {
    fr: 'Impression thermique',
    ar: 'الطباعة الحرارية',
  },
  printerWidthLabel: {
    fr: 'Largeur du papier',
    ar: 'عرض ورق الطابعة',
  },
  kitchenCopyLabel: {
    fr: 'Copie cuisine sans prix',
    ar: 'نسخة إضافية للمطبخ بدون أسعار',
  },
  kitchenCopyHint: {
    fr: 'Imprime un second ticket simplifié destiné à la cuisine.',
    ar: 'طباعة وصل ثانٍ مبسط للمطبخ بدون إظهار الأسعار.',
  },
  save: { fr: 'Enregistrer les paramètres', ar: 'حفظ الإعدادات' },
  saving: { fr: 'Enregistrement...', ar: 'جاري الحفظ...' },
  savedToast: {
    fr: 'Paramètres enregistrés avec succès.',
    ar: 'تم حفظ الإعدادات بنجاح.',
  },
  loadError: {
    fr: 'Impossible de charger les paramètres.',
    ar: 'تعذر تحميل الإعدادات.',
  },
  saveError: {
    fr: 'Erreur lors de l’enregistrement.',
    ar: 'حدث خطأ أثناء حفظ الإعدادات.',
  },
  offlineRequired: {
    fr: 'Connexion requise pour cette action.',
    ar: 'هذه العملية تتطلب اتصالاً بالإنترنت.',
  },
  electronCardTitle: {
    fr: 'Imprimante Electron',
    ar: 'الطابعة الحرارية',
  },
  electronConnected: {
    fr: 'Connectée (Mode Desktop)',
    ar: 'متصل (برنامج سطح المكتب)',
  },
  electronWebPreview: {
    fr: 'Mode Aperçu Web',
    ar: 'وضع معاينة المتصفح',
  },
  printerSelectLabel: {
    fr: 'Imprimante thermique locale',
    ar: 'الطابعة الحرارية المحلية',
  },
  defaultSystemPrinter: {
    fr: 'Imprimante par défaut du système',
    ar: 'الطابعة الافتراضية للنظام',
  },
  refreshPrinters: {
    fr: 'Actualiser',
    ar: 'تحديث',
  },
  driverPageSizeLabel: {
    fr: 'Utiliser le format papier du pilote Windows',
    ar: 'استخدام مقاس الورق من تعريف ويندوز',
  },
  driverPageSizeHint: {
    fr: 'À activer uniquement si les reçus sortent coupés ou rétrécis.',
    ar: 'فعّل هذا الخيار فقط إذا ظهر الوصل مقطوعاً أو مصغراً.',
  },
  localConfigSaved: {
    fr: 'Configuration locale de l’imprimante enregistrée.',
    ar: 'تم حفظ إعدادات الطابعة المحلية.',
  },
  localConfigError: {
    fr: 'Impossible de sauvegarder la configuration locale.',
    ar: 'تعذر حفظ الإعدادات المحلية للطابعة.',
  },
  testPrintBtn: {
    fr: 'Imprimer un ticket test',
    ar: 'طباعة وصل تجريبي',
  },
  testPrinting: {
    fr: 'Impression test...',
    ar: 'جاري الطباعة التجريبية...',
  },
  testPrintSuccess: {
    fr: 'Ticket test envoyé à l’imprimante.',
    ar: 'تم إرسال الوصل التجريبي للطابعة.',
  },
  testPrintError: {
    fr: 'Erreur lors de l’impression test.',
    ar: 'حدث خطأ أثناء الطباعة التجريبية.',
  },
} as const;

function printBrowserTestTicket(paperWidth: PrinterWidth): void {
  if (typeof document === 'undefined') return;

  const existingRoot = document.getElementById('gracias-print-root');
  if (existingRoot) existingRoot.remove();
  const existingPageStyle = document.getElementById('gracias-page-size');
  if (existingPageStyle) existingPageStyle.remove();

  const pageStyle = document.createElement('style');
  pageStyle.id = 'gracias-page-size';
  pageStyle.textContent = `@page { size: ${paperWidth} auto; margin: 0; }`;
  document.head.appendChild(pageStyle);

  const safeWidth = paperWidth === '58mm' ? '48mm' : '72mm';
  const nowStr = new Date().toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const printRoot = document.createElement('div');
  printRoot.id = 'gracias-print-root';
  printRoot.setAttribute('data-width', paperWidth);
  printRoot.setAttribute('dir', 'ltr');
  printRoot.setAttribute('lang', 'fr');

  const ticket = document.createElement('div');
  ticket.className = 'ticket';
  ticket.setAttribute('dir', 'ltr');
  ticket.setAttribute('lang', 'fr');

  const makeDiv = (cls: string, text?: string) => {
    const el = document.createElement('div');
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  ticket.appendChild(makeDiv('brand', 'GRACIAS POS'));
  ticket.appendChild(makeDiv('center meta', `TEST D'IMPRESSION (${paperWidth})`));
  ticket.appendChild(makeDiv('divider-solid'));
  ticket.appendChild(makeDiv('center meta', `Zone d'impression : ${safeWidth}`));
  ticket.appendChild(makeDiv('center meta', nowStr));
  ticket.appendChild(makeDiv('divider'));
  ticket.appendChild(makeDiv('footer', 'Alignement OK'));

  printRoot.appendChild(ticket);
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

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          window.print();
        } finally {
          setTimeout(cleanup, 60000);
        }
      }, 100);
    });
  });
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({ lang }) => {
  const [isLoading, setIsLoading] = useState(() => Boolean(supabase));
  const [isSaving, setIsSaving] = useState(false);
  const [isAcceptingOrders, setIsAcceptingOrders] = useState(true);
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [printerWidth, setPrinterWidth] = useState<PrinterWidth>('80mm');
  const [printKitchenCopy, setPrintKitchenCopy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSavedToast, setShowSavedToast] = useState(false);

  // Electron Desktop Local Printer State
  const posBridge = typeof window !== 'undefined' ? window.graciasPOS : undefined;
  const isElectron = Boolean(posBridge?.isElectron);

  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [printers, setPrinters] = useState<PosPrinterInfo[]>([]);
  const [isLoadingPrinters, setIsLoadingPrinters] = useState(false);
  const [selectedPrinterName, setSelectedPrinterName] = useState('');
  const [useDriverPageSize, setUseDriverPageSize] = useState(false);
  const [isTestingPrint, setIsTestingPrint] = useState(false);
  const [printerNotice, setPrinterNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadElectronPrinters = useCallback(async () => {
    if (!posBridge?.isElectron) return;
    setIsLoadingPrinters(true);
    try {
      const list = await posBridge.getPrinters();
      setPrinters(Array.isArray(list) ? list : []);
    } catch {
      setPrinters([]);
    } finally {
      setIsLoadingPrinters(false);
    }
  }, [posBridge]);

  useEffect(() => {
    if (!posBridge?.isElectron) return;
    let isMounted = true;

    async function initElectronData() {
      try {
        const [config, version, printerList] = await Promise.all([
          posBridge!.getConfig(),
          posBridge!.getAppVersion(),
          posBridge!.getPrinters(),
        ]);
        if (!isMounted) return;
        setSelectedPrinterName(config.printerName ?? '');
        setUseDriverPageSize(Boolean(config.usePrinterDefaultPageSize));
        setAppVersion(version || null);
        setPrinters(Array.isArray(printerList) ? printerList : []);
      } catch {
        // Keep defaults if bridge read fails
      }
    }

    initElectronData();
    return () => {
      isMounted = false;
    };
  }, [posBridge]);

  useEffect(() => {
    if (!supabase) return;

    let isMounted = true;
    const client = supabase;

    async function loadSettings() {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await (client as any)
          .from('store_settings')
          .select('*')
          .eq('id', 1)
          .maybeSingle();

        if (!isMounted) return;

        if (error) {
          setErrorMsg(SETTINGS_COPY.loadError[lang]);
        } else if (data) {
          setIsAcceptingOrders(Boolean(data.is_accepting_orders));
          setDeliveryFee(String(Math.round(Number(data.delivery_fee ?? 0))));
          setPrinterWidth(data.printer_width === '58mm' ? '58mm' : '80mm');
          setPrintKitchenCopy(Boolean(data.print_kitchen_copy));
        }
      } catch {
        if (isMounted) setErrorMsg(SETTINGS_COPY.loadError[lang]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadSettings();
    return () => {
      isMounted = false;
    };
  }, [lang]);

  const showPrinterToast = (type: 'success' | 'error', message: string) => {
    setPrinterNotice({ type, message });
    if (type === 'success') {
      setTimeout(() => setPrinterNotice(null), 3500);
    }
  };

  const handleSaveLocalPrinterConfig = async (
    nextPartial: Partial<{
      printerName: string;
      usePrinterDefaultPageSize: boolean;
    }>
  ) => {
    if (!posBridge?.isElectron) return;
    try {
      const updated = await posBridge.saveConfig(nextPartial);
      setSelectedPrinterName(updated.printerName ?? '');
      setUseDriverPageSize(Boolean(updated.usePrinterDefaultPageSize));
      showPrinterToast('success', SETTINGS_COPY.localConfigSaved[lang]);
    } catch {
      showPrinterToast('error', SETTINGS_COPY.localConfigError[lang]);
    }
  };

  const handleTestPrint = async () => {
    if (isTestingPrint) return;
    setPrinterNotice(null);

    if (!posBridge?.isElectron) {
      printBrowserTestTicket(printerWidth);
      return;
    }

    setIsTestingPrint(true);
    try {
      const res = await posBridge.printTest(printerWidth);
      if (res.ok) {
        showPrinterToast('success', SETTINGS_COPY.testPrintSuccess[lang]);
      } else {
        showPrinterToast(
          'error',
          res.error || SETTINGS_COPY.testPrintError[lang]
        );
      }
    } catch (err) {
      showPrinterToast(
        'error',
        err instanceof Error ? err.message : SETTINGS_COPY.testPrintError[lang]
      );
    } finally {
      setIsTestingPrint(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg(SETTINGS_COPY.offlineRequired[lang]);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    setShowSavedToast(false);

    const parsedFee = Math.max(0, Math.round(Number(deliveryFee) || 0));

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from('store_settings')
        .upsert(
          {
            id: 1,
            is_accepting_orders: isAcceptingOrders,
            delivery_fee: parsedFee,
            printer_width: printerWidth,
            print_kitchen_copy: printKitchenCopy,
          },
          { onConflict: 'id' }
        );

      if (error) {
        setErrorMsg(SETTINGS_COPY.saveError[lang]);
      } else {
        setDeliveryFee(String(parsedFee));
        setShowSavedToast(true);
        setTimeout(() => setShowSavedToast(false), 3000);
      }
    } catch {
      setErrorMsg(SETTINGS_COPY.saveError[lang]);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#EBEBE8] bg-white p-12">
        <Loader2 className="h-6 w-6 animate-spin text-[#111111]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-5">
        {/* Online Orders Card */}
        <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] sm:p-6">
          <h2 className="font-display text-base font-extrabold text-[#111111]">
            {SETTINGS_COPY.ordersSectionTitle[lang]}
          </h2>

          <div className="mt-4 flex items-center justify-between gap-4 border-b border-[#EBEBE8] pb-4">
            <div>
              <p className="text-sm font-bold text-[#111111]">
                {SETTINGS_COPY.acceptingLabel[lang]}
              </p>
              <p className="mt-0.5 text-xs text-[#666663]">
                {SETTINGS_COPY.acceptingHint[lang]}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isAcceptingOrders}
              onClick={() => setIsAcceptingOrders((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                isAcceptingOrders ? 'bg-[#111111]' : 'bg-[#EBEBE8]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                  isAcceptingOrders
                    ? 'translate-x-6 rtl:-translate-x-6'
                    : 'translate-x-1 rtl:-translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-4 max-w-xs">
            <label
              htmlFor="delivery-fee"
              className="block text-xs font-bold uppercase tracking-wider text-[#111111]"
            >
              {SETTINGS_COPY.deliveryFeeLabel[lang]}
            </label>
            <input
              id="delivery-fee"
              type="number"
              min={0}
              step={10}
              inputMode="numeric"
              dir="ltr"
              value={deliveryFee}
              onChange={(e) => setDeliveryFee(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-2.5 text-sm font-bold text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>
        </section>

        {/* Thermal Printer Settings Card */}
        <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] sm:p-6">
          <h2 className="font-display text-base font-extrabold text-[#111111]">
            {SETTINGS_COPY.printerSectionTitle[lang]}
          </h2>

          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">
              {SETTINGS_COPY.printerWidthLabel[lang]}
            </p>
            <div className="mt-2 inline-grid grid-cols-2 gap-1 rounded-xl bg-[#F7F7F5] p-1">
              {(['80mm', '58mm'] as const).map((width) => (
                <button
                  key={width}
                  type="button"
                  onClick={() => setPrinterWidth(width)}
                  className={`rounded-lg px-5 py-2 text-xs font-bold transition-colors ${
                    printerWidth === width
                      ? 'bg-[#111111] text-white shadow-xs'
                      : 'text-[#666663] hover:text-[#111111]'
                  }`}
                >
                  {width}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-4 border-t border-[#EBEBE8] pt-4">
            <div>
              <p className="text-sm font-bold text-[#111111]">
                {SETTINGS_COPY.kitchenCopyLabel[lang]}
              </p>
              <p className="mt-0.5 text-xs text-[#666663]">
                {SETTINGS_COPY.kitchenCopyHint[lang]}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={printKitchenCopy}
              onClick={() => setPrintKitchenCopy((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                printKitchenCopy ? 'bg-[#111111]' : 'bg-[#EBEBE8]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                  printKitchenCopy
                    ? 'translate-x-6 rtl:-translate-x-6'
                    : 'translate-x-1 rtl:-translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Feedback & Save Button */}
        {errorMsg && (
          <div className="rounded-xl border border-[#D92323]/25 bg-[#D92323]/5 px-4 py-2.5 text-xs font-semibold text-[#D92323]">
            {errorMsg}
          </div>
        )}

        {showSavedToast && (
          <div className="flex items-center gap-2 rounded-xl border border-[#16A34A]/25 bg-white px-4 py-2.5 text-xs font-bold text-[#111111] shadow-xs">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
            <span>{SETTINGS_COPY.savedToast[lang]}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#111111] px-6 py-3 text-sm font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{SETTINGS_COPY.saving[lang]}</span>
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              <span>{SETTINGS_COPY.save[lang]}</span>
            </>
          )}
        </button>
      </form>

      {/* Electron Desktop Printer Selector & Test Ticket Card */}
      <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F7F7F5] text-[#111111]">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm font-extrabold text-[#111111]">
                  {SETTINGS_COPY.electronCardTitle[lang]}
                </h3>
                {isElectron && appVersion && (
                  <span
                    dir="ltr"
                    className="rounded-full bg-[#F7F7F5] px-2 py-0.5 font-mono text-[10px] font-bold text-[#666663]"
                  >
                    v{appVersion}
                  </span>
                )}
              </div>
              <p className="mt-1 inline-flex items-center gap-2 text-xs font-medium text-[#666663]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isElectron ? 'bg-[#16A34A]' : 'bg-[#666663]'
                  }`}
                />
                <span
                  className={
                    isElectron
                      ? 'font-bold text-[#16A34A]'
                      : 'font-semibold text-[#666663]'
                  }
                >
                  {isElectron
                    ? SETTINGS_COPY.electronConnected[lang]
                    : SETTINGS_COPY.electronWebPreview[lang]}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isTestingPrint}
            onClick={() => void handleTestPrint()}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#EBEBE8] bg-[#111111] px-4 py-2 text-xs font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98] disabled:opacity-60"
          >
            {isTestingPrint ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{SETTINGS_COPY.testPrinting[lang]}</span>
              </>
            ) : (
              <>
                <Printer className="h-3.5 w-3.5" />
                <span>{SETTINGS_COPY.testPrintBtn[lang]}</span>
              </>
            )}
          </button>
        </div>

        {/* Desktop-only Printer Selector & Driver Page Size Toggle */}
        {isElectron && (
          <div className="mt-5 space-y-4 border-t border-[#EBEBE8] pt-4">
            <div>
              <label
                htmlFor="local-printer-select"
                className="block text-xs font-bold uppercase tracking-wider text-[#111111]"
              >
                {SETTINGS_COPY.printerSelectLabel[lang]}
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select
                  id="local-printer-select"
                  value={selectedPrinterName}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSelectedPrinterName(next);
                    void handleSaveLocalPrinterConfig({ printerName: next });
                  }}
                  className="min-w-[240px] flex-1 rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3.5 py-2.5 text-xs font-bold text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                >
                  <option value="">
                    {SETTINGS_COPY.defaultSystemPrinter[lang]}
                  </option>
                  {printers.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.displayName || p.name}
                      {p.isDefault ? ' ★' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={isLoadingPrinters}
                  onClick={() => void loadElectronPrinters()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#EBEBE8] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111111] hover:border-[#111111] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isLoadingPrinters ? 'animate-spin' : ''
                    }`}
                  />
                  <span>{SETTINGS_COPY.refreshPrinters[lang]}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[#EBEBE8] pt-4">
              <div>
                <p className="text-sm font-bold text-[#111111]">
                  {SETTINGS_COPY.driverPageSizeLabel[lang]}
                </p>
                <p className="mt-0.5 text-xs text-[#666663]">
                  {SETTINGS_COPY.driverPageSizeHint[lang]}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={useDriverPageSize}
                onClick={() => {
                  const next = !useDriverPageSize;
                  setUseDriverPageSize(next);
                  void handleSaveLocalPrinterConfig({
                    usePrinterDefaultPageSize: next,
                  });
                }}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                  useDriverPageSize ? 'bg-[#111111]' : 'bg-[#EBEBE8]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                    useDriverPageSize
                      ? 'translate-x-6 rtl:-translate-x-6'
                      : 'translate-x-1 rtl:-translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {printerNotice && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
              printerNotice.type === 'success'
                ? 'border-[#16A34A]/25 bg-[#F7F7F5] text-[#111111]'
                : 'border-[#D92323]/30 bg-[#D92323]/5 text-[#D92323]'
            }`}
          >
            {printerNotice.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#D92323]" />
            )}
            <span>{printerNotice.message}</span>
          </div>
        )}
      </section>

      {/* QR Code Generator for Tables (1..6) & Delivery */}
      <AdminQrGenerator lang={lang} />
    </div>
  );
};
