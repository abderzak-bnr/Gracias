import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Printer, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { AdminLanguage, PrinterWidth } from '../../types/admin';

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
  electronCardTitle: {
    fr: 'Imprimante Electron',
    ar: 'الطابعة الحرارية',
  },
  electronConnected: {
    fr: 'Connectée — Mode Desktop Electron',
    ar: 'متصلة — وضع تطبيق سطح المكتب Electron',
  },
  electronWebPreview: {
    fr: 'Mode Aperçu Web (Imprimante Electron non détectée)',
    ar: 'وضع المعاينة على الويب (طابعة Electron غير متصلة)',
  },
  testPrintBtn: {
    fr: 'Aperçu / Test (Phase 3)',
    ar: 'معاينة / اختبار (المرحلة 3)',
  },
} as const;

export const AdminSettings: React.FC<AdminSettingsProps> = ({ lang }) => {
  const [isLoading, setIsLoading] = useState(() => Boolean(supabase));
  const [isSaving, setIsSaving] = useState(false);
  const [isAcceptingOrders, setIsAcceptingOrders] = useState(true);
  const [deliveryFee, setDeliveryFee] = useState('0');
  const [printerWidth, setPrinterWidth] = useState<PrinterWidth>('80mm');
  const [printKitchenCopy, setPrintKitchenCopy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSavedToast, setShowSavedToast] = useState(false);

  const isElectronConnected =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { graciasPOS?: unknown }).graciasPOS);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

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

      {/* Read-only Electron Thermal Printer Status Card */}
      <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F7F7F5] text-[#111111]">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-extrabold text-[#111111]">
                {SETTINGS_COPY.electronCardTitle[lang]}
              </h3>
              <p className="mt-1 inline-flex items-center gap-2 text-xs font-medium text-[#666663]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isElectronConnected ? 'bg-[#16A34A]' : 'bg-[#D92323]'
                  }`}
                />
                {isElectronConnected
                  ? SETTINGS_COPY.electronConnected[lang]
                  : SETTINGS_COPY.electronWebPreview[lang]}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled
            className="rounded-full border border-[#EBEBE8] bg-[#F7F7F5] px-4 py-2 text-xs font-bold text-[#666663] opacity-75 cursor-not-allowed"
          >
            {SETTINGS_COPY.testPrintBtn[lang]}
          </button>
        </div>
      </section>
    </div>
  );
};
