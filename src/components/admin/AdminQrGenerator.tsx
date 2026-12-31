import React, { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Check,
  Copy,
  Download,
  Printer,
  QrCode,
  Utensils,
} from 'lucide-react';
import QRCode from 'qrcode';
import type { AdminLanguage } from '../../types/admin';

interface AdminQrGeneratorProps {
  lang: AdminLanguage;
}

interface QrItem {
  id: string;
  kind: 'table' | 'delivery';
  tableNum?: number;
  titleFr: string;
  titleAr: string;
  subtitleFr: string;
  subtitleAr: string;
  url: string;
  fileName: string;
}

const DEFAULT_PUBLIC_URL = 'https://gracias-virid.vercel.app';

function getInitialBaseUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_PUBLIC_URL;
  const { protocol, host, origin } = window.location;
  if (
    protocol === 'gracias:' ||
    protocol === 'file:' ||
    host.includes('localhost') ||
    host.includes('127.0.0.1')
  ) {
    return DEFAULT_PUBLIC_URL;
  }
  return origin;
}

const QR_COPY = {
  sectionTitle: {
    fr: 'Codes QR Tables & Livraison',
    ar: 'رموز QR للطاولات والتوصيل',
  },
  sectionHint: {
    fr: 'Chaque table dirige automatiquement la commande vers son numéro. Le QR Livraison ouvre directement le formulaire de livraison.',
    ar: 'كل طاولة توجه الطلب تلقائياً لرقمها. رمز التوصيل يفتح نموذج التوصيل مباشرة.',
  },
  baseUrlLabel: {
    fr: 'Lien du menu public',
    ar: 'رابط المنيو العام',
  },
  tableCountLabel: {
    fr: 'Nombre de tables',
    ar: 'عدد الطاولات',
  },
  printAll: {
    fr: 'Imprimer tout (A4)',
    ar: 'طباعة الكل (A4)',
  },
  downloadPng: {
    fr: 'PNG',
    ar: 'تحميل',
  },
  copyLink: {
    fr: 'Copier',
    ar: 'نسخ',
  },
  copied: {
    fr: 'Copié',
    ar: 'تم النسخ',
  },
  deliveryBadge: {
    fr: 'Livraison',
    ar: 'توصيل',
  },
} as const;

export const AdminQrGenerator: React.FC<AdminQrGeneratorProps> = ({ lang }) => {
  const [baseUrl, setBaseUrl] = useState<string>(getInitialBaseUrl);
  const [tableCount, setTableCount] = useState<number>(6);
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const normalizedBaseUrl = useMemo(() => {
    const trimmed = baseUrl.trim().replace(/\/+$/, '');
    return trimmed || DEFAULT_PUBLIC_URL;
  }, [baseUrl]);

  const qrItems = useMemo<QrItem[]>(() => {
    const safeCount = Math.min(30, Math.max(1, tableCount || 6));
    const list: QrItem[] = [];
    for (let i = 1; i <= safeCount; i++) {
      const padded = String(i).padStart(2, '0');
      list.push({
        id: `table-${i}`,
        kind: 'table',
        tableNum: i,
        titleFr: `Table ${padded}`,
        titleAr: `طاولة ${padded}`,
        subtitleFr: 'Scannez pour commander à table',
        subtitleAr: 'امسح للطلب من الطاولة',
        url: `${normalizedBaseUrl}/?table=${i}`,
        fileName: `gracias-table-${padded}.png`,
      });
    }
    list.push({
      id: 'delivery',
      kind: 'delivery',
      titleFr: 'Livraison',
      titleAr: 'توصيل للمنزل',
      subtitleFr: 'Scannez pour commander en livraison',
      subtitleAr: 'امسح لطلب التوصيل',
      url: `${normalizedBaseUrl}/?mode=delivery`,
      fileName: 'gracias-livraison.png',
    });
    return list;
  }, [normalizedBaseUrl, tableCount]);

  useEffect(() => {
    let active = true;
    async function generateAll() {
      const entries = await Promise.all(
        qrItems.map(async (item) => {
          try {
            const dataUrl = await QRCode.toDataURL(item.url, {
              width: 320,
              margin: 2,
              errorCorrectionLevel: 'M',
              color: {
                dark: '#111111',
                light: '#FFFFFF',
              },
            });
            return [item.id, dataUrl] as const;
          } catch {
            return [item.id, ''] as const;
          }
        })
      );
      if (!active) return;
      const map: Record<string, string> = {};
      for (const [id, dataUrl] of entries) {
        if (dataUrl) map[id] = dataUrl;
      }
      setQrDataUrls(map);
    }
    void generateAll();
    return () => {
      active = false;
    };
  }, [qrItems]);

  const handleDownloadCard = async (item: QrItem) => {
    const qrSrc = qrDataUrls[item.id];
    if (!qrSrc) return;

    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 580;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // White card background + subtle border
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#EBEBE8';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

    // Top brand header
    ctx.fillStyle = item.kind === 'delivery' ? '#D92323' : '#111111';
    ctx.font = '800 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GRACIAS', canvas.width / 2, 66);

    // Draw QR image
    const img = new Image();
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = qrSrc;
    });
    ctx.drawImage(img, 80, 96, 320, 320);

    // Pill label
    const labelText =
      lang === 'ar' ? item.titleAr : item.titleFr.toUpperCase();
    ctx.fillStyle = item.kind === 'delivery' ? '#D92323' : '#111111';
    ctx.beginPath();
    ctx.roundRect(110, 442, 260, 52, 26);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px Arial, sans-serif';
    ctx.fillText(labelText, canvas.width / 2, 476);

    // Subtitle
    ctx.fillStyle = '#666666';
    ctx.font = '600 16px Arial, sans-serif';
    ctx.fillText(
      lang === 'ar' ? item.subtitleAr : item.subtitleFr,
      canvas.width / 2,
      532
    );

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = item.fileName;
    a.click();
  };

  const handleCopyLink = async (item: QrItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handlePrintAllA4 = () => {
    if (typeof document === 'undefined') return;
    const existing = document.getElementById('gracias-qr-print-root');
    if (existing) existing.remove();

    const root = document.createElement('div');
    root.id = 'gracias-qr-print-root';
    root.innerHTML = qrItems
      .map((item) => {
        const src = qrDataUrls[item.id] ?? '';
        const label = lang === 'ar' ? item.titleAr : item.titleFr;
        const sub = lang === 'ar' ? item.subtitleAr : item.subtitleFr;
        const accent = item.kind === 'delivery' ? '#D92323' : '#111111';
        return `
          <div class="qr-print-card">
            <div class="qr-print-brand" style="color:${accent}">GRACIAS</div>
            ${src ? `<img src="${src}" alt="${label}" />` : ''}
            <div class="qr-print-pill" style="background:${accent}">${label}</div>
            <div class="qr-print-sub">${sub}</div>
          </div>
        `;
      })
      .join('');
    document.body.appendChild(root);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener('afterprint', cleanup);
      root.remove();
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
        }, 120);
      });
    });
  };

  return (
    <section className="rounded-2xl border border-[#EBEBE8] bg-white p-5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F7F7F5] text-[#111111]">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-extrabold text-[#111111]">
              {QR_COPY.sectionTitle[lang]}
            </h3>
            <p className="mt-0.5 text-xs text-[#666663]">
              {QR_COPY.sectionHint[lang]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrintAllA4}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#111111] px-4 py-2 text-xs font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98]"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>{QR_COPY.printAll[lang]}</span>
        </button>
      </div>

      {/* Config Row: Public Menu URL + Table Count */}
      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#EBEBE8] pt-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label
            htmlFor="qr-base-url"
            className="block text-[11px] font-bold uppercase tracking-wider text-[#111111]"
          >
            {QR_COPY.baseUrlLabel[lang]}
          </label>
          <input
            id="qr-base-url"
            type="url"
            dir="ltr"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs font-bold text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="qr-table-count"
            className="block text-[11px] font-bold uppercase tracking-wider text-[#111111]"
          >
            {QR_COPY.tableCountLabel[lang]}
          </label>
          <input
            id="qr-table-count"
            type="number"
            min={1}
            max={30}
            dir="ltr"
            value={tableCount}
            onChange={(e) =>
              setTableCount(
                Math.min(30, Math.max(1, Number(e.target.value) || 1))
              )
            }
            className="mt-1 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs font-bold text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* QR Cards Grid (Tables 1..N + Delivery) */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {qrItems.map((item) => {
          const isDelivery = item.kind === 'delivery';
          const isCopied = copiedId === item.id;

          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between rounded-2xl border p-3 text-center ${
                isDelivery
                  ? 'border-[#D92323]/30 bg-[#FEF2F2]/40'
                  : 'border-[#EBEBE8] bg-[#F7F7F5]/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-center gap-1.5">
                  {isDelivery ? (
                    <Bike className="h-3.5 w-3.5 text-[#D92323]" />
                  ) : (
                    <Utensils className="h-3.5 w-3.5 text-[#111111]" />
                  )}
                  <span
                    className={`font-display text-xs font-extrabold ${
                      isDelivery ? 'text-[#D92323]' : 'text-[#111111]'
                    }`}
                  >
                    {lang === 'ar' ? item.titleAr : item.titleFr}
                  </span>
                </div>

                <div className="mx-auto mt-2.5 aspect-square w-full max-w-[148px] overflow-hidden rounded-xl border border-[#EBEBE8] bg-white p-1.5">
                  {qrDataUrls[item.id] ? (
                    <img
                      src={qrDataUrls[item.id]}
                      alt={lang === 'ar' ? item.titleAr : item.titleFr}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="h-full w-full animate-pulse rounded-lg bg-[#F7F7F5]" />
                  )}
                </div>

                <p
                  dir="ltr"
                  className="mt-2 truncate font-mono text-[10px] font-semibold text-[#666663]"
                >
                  {isDelivery ? '/?mode=delivery' : `/?table=${item.tableNum}`}
                </p>
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadCard(item)}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full py-1.5 text-[11px] font-bold text-white transition-colors ${
                    isDelivery
                      ? 'bg-[#D92323] hover:bg-[#B91C1C]'
                      : 'bg-[#111111] hover:bg-[#111111]/90'
                  }`}
                >
                  <Download className="h-3 w-3" />
                  <span>{QR_COPY.downloadPng[lang]}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyLink(item)}
                  className="inline-flex items-center justify-center gap-1 rounded-full border border-[#EBEBE8] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#111111] hover:border-[#111111]"
                >
                  {isCopied ? (
                    <Check className="h-3 w-3 text-[#16A34A]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>
                    {isCopied ? QR_COPY.copied[lang] : QR_COPY.copyLink[lang]}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
