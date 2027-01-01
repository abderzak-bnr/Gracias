import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Check,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { isMainDishCategory } from '../../data/menuData';
import {
  LOCAL_IMAGES_UPDATED_EVENT,
  cacheMenuImagesToDisk,
  resolvePosImageUrl,
} from '../../lib/localImageCache';
import { SUPABASE_TIMEOUT_MS, withTimeout } from '../../lib/localPosStorage';
import { formatOrderItemLine } from '../../lib/orderFormat';
import {
  LOCAL_MENU_EVENT,
  LOCAL_SETTINGS_EVENT,
  POS_STORAGE_HYDRATED_EVENT,
  enqueueOfflineOrder,
  isLocalOnlyMode,
  loadOfflineMenuCache,
  saveOfflineMenuCache,
  toAdminOrderPreview,
} from '../../lib/offlinePOS';
import { syncOfflineOrdersQueue } from '../../lib/offlineSync';
import { supabase } from '../../lib/supabase';
import { printOrderTickets } from '../../lib/thermalPrinter';
import type {
  AdminCategory,
  AdminLanguage,
  AdminMenuItem,
  AdminOrderItem,
  AdminOrderSupplement,
  AdminStoreSettings,
} from '../../types/admin';

interface AdminPOSProps {
  lang: AdminLanguage;
  storeSettings: AdminStoreSettings;
  onOfflineOrderQueued?: () => void;
}

interface PosTicketLine {
  lineKey: string;
  item: AdminMenuItem;
  size: 'M' | 'L' | 'XL' | null;
  qty: number;
  unitPrice: number;
  supplements: AdminOrderSupplement[];
  lineTotal: number;
}

const POS_COPY = {
  searchPlaceholder: {
    fr: 'Rechercher un plat (FR / AR)...',
    ar: 'ابحث عن طبق (عربي / فرنسي)...',
  },
  allCategories: { fr: 'Tous', ar: 'الكل' },
  soldOut: { fr: 'Épuisé', ar: 'نفد اليوم' },
  ticketTitle: { fr: 'Ticket en cours', ar: 'الطلب الحالي' },
  clear: { fr: 'Vider', ar: 'مسح' },
  emptyTicket: {
    fr: 'Sélectionnez des plats à gauche pour commencer.',
    ar: 'اختر الأطباق من القائمة لبدء الطلب.',
  },
  takeaway: { fr: 'Comptoir', ar: 'سفري' },
  dineIn: { fr: 'Sur place', ar: 'في المطعم' },
  delivery: { fr: 'Livraison', ar: 'توصيل' },
  tablePlaceholder: { fr: 'N° de table', ar: 'رقم الطاولة' },
  phonePlaceholder: { fr: 'Téléphone', ar: 'رقم الهاتف' },
  addressPlaceholder: { fr: 'Adresse de livraison', ar: 'عنوان التوصيل' },
  cashReceived: { fr: 'Reçu (DA)', ar: 'المبلغ المستلم (د.ج)' },
  changeDue: { fr: 'À rendre', ar: 'الباقي' },
  deliveryFee: { fr: 'Livraison', ar: 'التوصيل' },
  validatePrint: { fr: 'Valider & Imprimer', ar: 'تأكيد وطباعة' },
  validateNoPrint: { fr: 'Valider sans imprimer', ar: 'تأكيد بدون طباعة' },
  sizeLabel: { fr: 'Taille', ar: 'الحجم' },
  extrasInsideLabel: { fr: 'Extra dedans ?', ar: 'إضافة داخل الوجبة؟' },
  sidesOutsideLabel: { fr: 'Accompagnement ?', ar: 'مرافق خارجي؟' },
  currencyShort: { fr: 'DA', ar: 'دج' },
  addToTicket: { fr: 'Ajouter au ticket', ar: 'إضافة للطلب' },
  cancel: { fr: 'Annuler', ar: 'إلغاء' },
  orderCreated: {
    fr: 'Commande validée :',
    ar: 'تم تأكيد الطلب:',
  },
  submitError: {
    fr: 'Impossible d’enregistrer la commande.',
    ar: 'تعذر حفظ الطلب.',
  },
  printErrorPrefix: {
    fr: 'Commande enregistrée, mais erreur d’impression :',
    ar: 'تم حفظ الطلب، لكن تعذرت الطباعة:',
  },
} as const;

export const AdminPOS: React.FC<AdminPOSProps> = ({
  lang,
  storeSettings,
  onOfflineOrderQueued,
}) => {
  const [categories, setCategories] = useState<AdminCategory[]>(
    () => loadOfflineMenuCache()?.categories ?? []
  );
  const [items, setItems] = useState<AdminMenuItem[]>(
    () => loadOfflineMenuCache()?.menuItems ?? []
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!supabase || isLocalOnlyMode()) return false;
    const cached = loadOfflineMenuCache();
    return !(cached && cached.menuItems.length > 0);
  });
  const [localOnly, setLocalOnly] = useState<boolean>(() => isLocalOnlyMode());
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>(
    {}
  );
  const [loadedImageIds, setLoadedImageIds] = useState<Record<string, string>>(
    {}
  );
  const [, setImageCacheRev] = useState(0);
  const [offlineSavedOrderNum, setOfflineSavedOrderNum] = useState<
    string | null
  >(null);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [ticket, setTicket] = useState<PosTicketLine[]>([]);
  const [orderType, setOrderType] = useState<'takeaway' | 'dine_in' | 'delivery'>('takeaway');
  const [tableNumber, setTableNumber] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [cashReceived, setCashReceived] = useState('');

  const [selectedSizeByItemId, setSelectedSizeByItemId] = useState<
    Record<string, 'M' | 'L' | 'XL'>
  >({});

  const [customizeItem, setCustomizeItem] = useState<AdminMenuItem | null>(null);
  const [modalSize, setModalSize] = useState<'M' | 'L' | 'XL' | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [modalSupIds, setModalSupIds] = useState<string[]>([]);
  const [modalSideIds, setModalSideIds] = useState<string[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [printErrorMsg, setPrintErrorMsg] = useState<string | null>(null);
  const [successOrderNum, setSuccessOrderNum] = useState<string | null>(null);

  // Sync with local disk hydration and AdminMenu local edits
  useEffect(() => {
    const syncLocalMenu = () => {
      const cached = loadOfflineMenuCache();
      if (cached) {
        setCategories(cached.categories);
        setItems(cached.menuItems);
      }
      setIsLoading(false);
    };
    const syncLocalSettings = () => {
      setLocalOnly(isLocalOnlyMode());
    };
    const syncLocalImages = () => {
      setBrokenImageIds({});
      setImageCacheRev((r) => r + 1);
    };
    window.addEventListener(LOCAL_MENU_EVENT, syncLocalMenu);
    window.addEventListener(POS_STORAGE_HYDRATED_EVENT, syncLocalMenu);
    window.addEventListener(LOCAL_SETTINGS_EVENT, syncLocalSettings);
    window.addEventListener(LOCAL_IMAGES_UPDATED_EVENT, syncLocalImages);
    return () => {
      window.removeEventListener(LOCAL_MENU_EVENT, syncLocalMenu);
      window.removeEventListener(POS_STORAGE_HYDRATED_EVENT, syncLocalMenu);
      window.removeEventListener(LOCAL_SETTINGS_EVENT, syncLocalSettings);
      window.removeEventListener(LOCAL_IMAGES_UPDATED_EVENT, syncLocalImages);
    };
  }, []);

  useEffect(() => {
    if (!supabase || localOnly) {
      return;
    }
    const client = supabase;
    let isMounted = true;

    async function loadMenu() {
      if (
        isLocalOnlyMode() ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        if (isMounted) setIsLoading(false);
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), SUPABASE_TIMEOUT_MS);

      try {
        const [catRes, itemRes] = await withTimeout(
          Promise.all([
            client
              .from('categories')
              .select('*')
              .order('sort_order', { ascending: true })
              .abortSignal(controller.signal),
            client
              .from('menu_items')
              .select('*')
              .order('sort_order', { ascending: true })
              .abortSignal(controller.signal),
          ]),
          SUPABASE_TIMEOUT_MS
        );

        if (!isMounted) return;
        const nextCats =
          !catRes.error && catRes.data
            ? (catRes.data as AdminCategory[])
            : null;
        const nextItems =
          !itemRes.error && itemRes.data
            ? (itemRes.data as AdminMenuItem[])
            : null;

        if (nextCats) setCategories(nextCats);
        if (nextItems) setItems(nextItems);

        if (nextCats && nextItems) {
          saveOfflineMenuCache({
            categories: nextCats,
            menuItems: nextItems,
          });
          void cacheMenuImagesToDisk(nextItems.map((i) => i.image_url));
        }
      } catch {
        // Keep cached categories/items when offline or unreachable
      } finally {
        clearTimeout(timer);
        if (isMounted) setIsLoading(false);
      }
    }

    loadMenu();

    const channel = client
      .channel('gracias-pos-menu')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        (payload) => {
          if (isLocalOnlyMode()) return;
          if (payload.eventType === 'INSERT') {
            const next = payload.new as AdminMenuItem;
            setItems((prev) => {
              const updated = [...prev.filter((i) => i.id !== next.id), next].sort(
                (a, b) => a.sort_order - b.sort_order
              );
              saveOfflineMenuCache({ menuItems: updated });
              return updated;
            });
          } else if (payload.eventType === 'UPDATE') {
            const next = payload.new as AdminMenuItem;
            setItems((prev) => {
              const updated = prev
                .map((i) => (i.id === next.id ? next : i))
                .sort((a, b) => a.sort_order - b.sort_order);
              saveOfflineMenuCache({ menuItems: updated });
              return updated;
            });
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as Partial<AdminMenuItem>).id;
            if (oldId) {
              setItems((prev) => {
                const updated = prev.filter((i) => i.id !== oldId);
                saveOfflineMenuCache({ menuItems: updated });
                return updated;
              });
            }
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      client.removeChannel(channel);
    };
  }, [localOnly]);

  const visibleCategories = useMemo(
    () =>
      categories.filter((c) =>
        items.some((i) => !i.is_supplement && i.category_id === c.id)
      ),
    [categories, items]
  );

  const insideExtras = useMemo(
    () =>
      items
        .filter((i) => i.is_supplement && !i.is_side)
        .sort((a, b) => {
          if (a.is_available !== b.is_available) return a.is_available ? -1 : 1;
          return (a.sort_order ?? 0) - (b.sort_order ?? 0);
        }),
    [items]
  );

  const outsideSides = useMemo(
    () =>
      items
        .filter((i) => !i.is_supplement && Boolean(i.is_side))
        .sort((a, b) => {
          if (a.is_available !== b.is_available) return a.is_available ? -1 : 1;
          return (a.sort_order ?? 0) - (b.sort_order ?? 0);
        }),
    [items]
  );

  const filteredFoodItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (item.is_supplement) return false;
      if (activeCategoryId !== 'all' && item.category_id !== activeCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        item.name_fr.toLowerCase().includes(q) ||
        item.name_ar.toLowerCase().includes(q)
      );
    });
  }, [items, activeCategoryId, searchQuery]);

  const getDefaultSizeForItem = (
    item: AdminMenuItem
  ): 'M' | 'L' | 'XL' | null => {
    if (!item.sizes || item.sizes.length === 0) return null;
    const mSize = item.sizes.find((s) => s.label.toUpperCase() === 'M');
    return (mSize ?? item.sizes[0]).label;
  };

  const getActiveSize = (item: AdminMenuItem): 'M' | 'L' | 'XL' | null => {
    if (!item.sizes || item.sizes.length === 0) return null;
    const chosen = selectedSizeByItemId[item.id];
    if (chosen && item.sizes.some((s) => s.label === chosen)) {
      return chosen;
    }
    return getDefaultSizeForItem(item);
  };

  const addLineToTicket = (
    item: AdminMenuItem,
    size: 'M' | 'L' | 'XL' | null,
    supplements: AdminOrderSupplement[],
    qtyToAdd = 1
  ) => {
    const basePrice =
      item.sizes?.find((s) => s.label === size)?.price ?? Number(item.price);
    const supSum = supplements.reduce((sum, s) => sum + s.price, 0);
    const unitPrice = basePrice;
    const unitTotal = basePrice + supSum;
    const supKey = supplements
      .map((s) => s.id)
      .sort()
      .join(',');
    const lineKey = `${item.id}::${size ?? ''}::${supKey}`;

    setTicket((prev) => {
      const existing = prev.find((l) => l.lineKey === lineKey);
      if (existing) {
        return prev.map((l) =>
          l.lineKey === lineKey
            ? {
                ...l,
                qty: l.qty + qtyToAdd,
                lineTotal: (l.qty + qtyToAdd) * unitTotal,
              }
            : l
        );
      }
      return [
        ...prev,
        {
          lineKey,
          item,
          size,
          qty: qtyToAdd,
          unitPrice,
          supplements,
          lineTotal: qtyToAdd * unitTotal,
        },
      ];
    });
  };

  const handleCardClick = (item: AdminMenuItem) => {
    if (!item.is_available) return;
    openCustomizeModal(item);
  };

  const handleQuickAddClick = (item: AdminMenuItem) => {
    if (!item.is_available) return;
    addLineToTicket(item, getActiveSize(item), [], 1);
  };

  const openCustomizeModal = (item: AdminMenuItem) => {
    if (!item.is_available) return;
    setModalSize(getActiveSize(item));
    setModalQty(1);
    setModalSupIds([]);
    setModalSideIds([]);
    setCustomizeItem(item);
  };

  const handleConfirmCustomize = () => {
    if (!customizeItem) return;
    const chosenExtras: AdminOrderSupplement[] = insideExtras
      .filter((e) => e.is_available && modalSupIds.includes(e.id))
      .map((e) => ({
        id: e.id,
        name_fr: e.name_fr,
        name_ar: e.name_ar,
        price: Number(e.price),
      }));

    addLineToTicket(customizeItem, modalSize, chosenExtras, modalQty);

    if (!customizeItem.is_side) {
      const chosenSides = outsideSides.filter(
        (s) => s.is_available && modalSideIds.includes(s.id)
      );
      chosenSides.forEach((side) => {
        addLineToTicket(side, getDefaultSizeForItem(side), [], 1);
      });
    }

    setCustomizeItem(null);
  };

  const updateLineQty = (lineKey: string, delta: number) => {
    setTicket((prev) =>
      prev
        .map((l) => {
          if (l.lineKey !== lineKey) return l;
          const nextQty = l.qty + delta;
          const unitTotal = l.lineTotal / l.qty;
          return {
            ...l,
            qty: nextQty,
            lineTotal: nextQty * unitTotal,
          };
        })
        .filter((l) => l.qty > 0)
    );
  };

  const effectiveSettings = useMemo<AdminStoreSettings>(() => {
    const cached = loadOfflineMenuCache()?.storeSettings;
    return storeSettings ?? cached ?? {
      id: 1,
      delivery_fee: 0,
      is_accepting_orders: true,
      printer_width: '80mm',
      print_kitchen_copy: false,
    };
  }, [storeSettings]);

  const subtotal = ticket.reduce((sum, l) => sum + l.lineTotal, 0);
  const deliveryFee =
    orderType === 'delivery' ? Number(effectiveSettings.delivery_fee || 0) : 0;
  const total = subtotal + deliveryFee;

  const parsedCash = Number(cashReceived);
  const changeDue =
    cashReceived.trim() !== '' && Number.isFinite(parsedCash)
      ? parsedCash - total
      : null;

  const handleSubmitOrder = async (shouldPrint: boolean) => {
    if (ticket.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMsg(null);
    setPrintErrorMsg(null);
    setSuccessOrderNum(null);
    setOfflineSavedOrderNum(null);

    const clientTxId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    const snapshotItems: AdminOrderItem[] = ticket.map((l) => ({
      item_id: l.item.id,
      name_fr: l.item.name_fr,
      name_ar: l.item.name_ar,
      size: l.size,
      qty: l.qty,
      unit_price: l.unitPrice,
      supplements: l.supplements,
      line_total: l.lineTotal,
    }));

    const resolvedTable =
      orderType === 'dine_in' ? tableNumber.trim() || null : null;
    const resolvedPhone =
      orderType === 'delivery' ? customerPhone.trim() || null : null;
    const resolvedAddress =
      orderType === 'delivery' ? deliveryAddress.trim() || null : null;

    try {
      const localOnlyNow = isLocalOnlyMode();
      const hasCloud = Boolean(supabase) && !localOnlyNow;
      const isCurrentlyOnline =
        typeof navigator === 'undefined' ? true : navigator.onLine;

      // Local-first: persist to orders.json + counters.json (+ sync-queue.json if cloud enabled) immediately
      const localOrder = enqueueOfflineOrder(
        {
          client_tx_id: clientTxId,
          order_type: orderType,
          table_number: resolvedTable,
          customer_phone: resolvedPhone,
          delivery_address: resolvedAddress,
          items: snapshotItems,
          subtotal,
          delivery_fee: deliveryFee,
          total,
        },
        { queueForCloudSync: hasCloud }
      );

      onOfflineOrderQueued?.();

      // Print immediately without waiting on network / Supabase
      if (shouldPrint) {
        try {
          await printOrderTickets(
            toAdminOrderPreview(localOrder),
            effectiveSettings
          );
        } catch (printErr) {
          const reason =
            printErr instanceof Error
              ? printErr.message
              : 'Erreur d’impression';
          setPrintErrorMsg(
            `${localOrder.offline_order_number} · ${POS_COPY.printErrorPrefix[lang]} ${reason}`
          );
        }
      }

      setTicket([]);
      setTableNumber('');
      setCashReceived('');

      if (!hasCloud || isCurrentlyOnline) {
        setSuccessOrderNum(localOrder.offline_order_number);
        setTimeout(() => setSuccessOrderNum(null), 4000);
      } else {
        setOfflineSavedOrderNum(localOrder.offline_order_number);
        setTimeout(() => setOfflineSavedOrderNum(null), 5000);
      }

      // Push to Supabase completely in the background with strict 3s timeout
      if (hasCloud && isCurrentlyOnline) {
        void syncOfflineOrdersQueue({ force: true }).then(() => {
          onOfflineOrderQueued?.();
        });
      }
    } catch {
      setErrorMsg(POS_COPY.submitError[lang]);
    } finally {
      setIsSubmitting(false);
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
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      {/* Left/Main Zone (~65%): Search + Categories + Touch Grid */}
      <div className="min-w-0 flex-1 space-y-4 lg:w-[65%]">
        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#666663]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={POS_COPY.searchPlaceholder[lang]}
            className="w-full rounded-2xl border border-[#EBEBE8] bg-white py-2.5 ps-10 pe-4 text-sm text-[#111111] placeholder:text-[#666663] focus:border-[#111111] focus:outline-none"
          />
        </div>

        {/* Category Pills */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveCategoryId('all')}
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              activeCategoryId === 'all'
                ? 'bg-[#111111] text-white'
                : 'border border-[#EBEBE8] bg-white text-[#111111]'
            }`}
          >
            {POS_COPY.allCategories[lang]}
          </button>
          {visibleCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategoryId(cat.id)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                activeCategoryId === cat.id
                  ? 'bg-[#111111] text-white'
                  : 'border border-[#EBEBE8] bg-white text-[#111111]'
              }`}
            >
              {lang === 'ar' ? cat.name_ar : cat.name_fr}
            </button>
          ))}
        </div>

        {/* Touch-Friendly Food Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {filteredFoodItems.map((item, idx) => {
            const isAboveFold = idx < 6;
            const qtyInTicket = ticket
              .filter((l) => l.item.id === item.id)
              .reduce((sum, l) => sum + l.qty, 0);
            const hasSizes = Boolean(item.sizes && item.sizes.length > 0);
            const activeSize = getActiveSize(item);
            const displayPrice = hasSizes
              ? (item.sizes!.find((s) => s.label === activeSize)?.price ??
                item.sizes![0].price)
              : Number(item.price);

            return (
              <div
                key={item.id}
                onClick={() => handleCardClick(item)}
                className={`relative flex flex-col justify-between rounded-2xl border bg-white p-2.5 transition-all ${
                  !item.is_available
                    ? 'cursor-not-allowed border-[#EBEBE8] opacity-45'
                    : qtyInTicket > 0
                      ? 'cursor-pointer border-[#111111] shadow-sm'
                      : 'cursor-pointer border-[#EBEBE8] hover:border-[#111111]/30'
                }`}
              >
                {qtyInTicket > 0 && (
                  <span className="absolute top-2 end-2 z-10 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#D92323] px-1 text-[11px] font-extrabold text-white ring-2 ring-white">
                    {qtyInTicket}
                  </span>
                )}

                <div>
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#F7F7F5]">
                    {(() => {
                      const resolvedSrc = resolvePosImageUrl(item.image_url);
                      return resolvedSrc && !brokenImageIds[item.id] ? (
                        <>
                          {loadedImageIds[item.id] !== resolvedSrc && (
                            <div className="absolute inset-0 animate-pulse bg-[#F7F7F5]" />
                          )}
                          <img
                            src={resolvedSrc}
                            alt={lang === 'ar' ? item.name_ar : item.name_fr}
                            loading={isAboveFold ? 'eager' : 'lazy'}
                            fetchPriority={isAboveFold ? 'high' : undefined}
                            decoding="async"
                            onLoad={() =>
                              setLoadedImageIds((prev) => ({
                                ...prev,
                                [item.id]: resolvedSrc,
                              }))
                            }
                            onError={() =>
                              setBrokenImageIds((prev) => ({
                                ...prev,
                                [item.id]: true,
                              }))
                            }
                            className={`h-full w-full object-cover transition-opacity duration-300 ${
                              loadedImageIds[item.id] === resolvedSrc
                                ? 'opacity-100'
                                : 'opacity-0'
                            }`}
                          />
                        </>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#999994]">
                          <Utensils className="h-5 w-5" />
                        </div>
                      );
                    })()}
                    {!item.is_available && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-xs font-extrabold uppercase text-white">
                        {POS_COPY.soldOut[lang]}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 truncate font-display text-xs font-bold text-[#111111] sm:text-sm">
                    {lang === 'ar' ? item.name_ar : item.name_fr}
                  </p>

                  {hasSizes && (
                    <div className="mt-2 flex items-center gap-1">
                      {item.sizes!.map((s) => {
                        const isSelected = activeSize === s.label;
                        return (
                          <button
                            key={s.label}
                            type="button"
                            disabled={!item.is_available}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!item.is_available) return;
                              setSelectedSizeByItemId((prev) => ({
                                ...prev,
                                [item.id]: s.label,
                              }));
                            }}
                            className={`h-[30px] flex-1 rounded-lg border text-[11px] font-extrabold transition-colors ${
                              isSelected
                                ? 'border-[#111111] bg-[#111111] text-white'
                                : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]/40'
                            } disabled:cursor-not-allowed`}
                          >
                            {s.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="mt-2 flex items-center justify-between gap-1">
                  <span className="rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {displayPrice} DA
                  </span>

                  {item.is_available && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickAddClick(item);
                      }}
                      aria-label={`Add ${lang === 'ar' ? item.name_ar : item.name_fr}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white active:scale-90"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right/Ticket Zone (~35%, sticky) */}
      <aside className="w-full shrink-0 rounded-3xl border border-[#EBEBE8] bg-white p-4 shadow-[0_4px_20px_rgba(17,17,17,0.05)] lg:sticky lg:top-20 lg:w-[360px] xl:w-[390px]">
        <div className="flex items-center justify-between border-b border-[#EBEBE8] pb-3">
          <h2 className="font-display text-base font-extrabold text-[#111111]">
            {POS_COPY.ticketTitle[lang]}
          </h2>
          {ticket.length > 0 && (
            <button
              type="button"
              onClick={() => setTicket([])}
              className="inline-flex items-center gap-1 rounded-full border border-[#EBEBE8] px-2.5 py-1 text-[11px] font-bold text-[#666663] hover:text-[#D92323]"
            >
              <Trash2 className="h-3 w-3" />
              {POS_COPY.clear[lang]}
            </button>
          )}
        </div>

        {/* 3-Way Fulfillment Selector */}
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-[#F7F7F5] p-1">
          {(
            [
              { id: 'takeaway', label: POS_COPY.takeaway[lang], icon: ShoppingBag },
              { id: 'dine_in', label: POS_COPY.dineIn[lang], icon: Utensils },
              { id: 'delivery', label: POS_COPY.delivery[lang], icon: Bike },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setOrderType(id)}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-bold transition-colors ${
                orderType === id
                  ? 'bg-[#111111] text-white shadow-xs'
                  : 'text-[#555555] hover:text-[#111111]'
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Conditional Fulfillment Inputs */}
        {orderType === 'dine_in' && (
          <input
            type="text"
            inputMode="numeric"
            maxLength={20}
            value={tableNumber}
            onChange={(e) => setTableNumber(e.target.value)}
            placeholder={POS_COPY.tablePlaceholder[lang]}
            className="mt-2.5 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
          />
        )}

        {orderType === 'delivery' && (
          <div className="mt-2.5 space-y-2">
            <input
              type="tel"
              dir="ltr"
              maxLength={20}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder={POS_COPY.phonePlaceholder[lang]}
              className="w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
            <input
              type="text"
              maxLength={250}
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder={POS_COPY.addressPlaceholder[lang]}
              className="w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>
        )}

        {/* Ticket Items */}
        <div className="mt-3 max-h-[260px] space-y-2 overflow-y-auto border-t border-b border-[#EBEBE8] py-3">
          {ticket.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#666663]">
              {POS_COPY.emptyTicket[lang]}
            </p>
          ) : (
            ticket.map((line) => (
              <div
                key={line.lineKey}
                className="flex items-start justify-between gap-2 rounded-xl bg-[#F7F7F5]/80 p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    className="text-xs font-bold text-[#111111]"
                  >
                    {formatOrderItemLine({
                      nameFr: line.item.name_fr,
                      nameAr: line.item.name_ar,
                      size: line.size,
                      supplements: line.supplements,
                      lang,
                    })}
                  </p>
                  <p className="mt-1 font-mono text-[11px] font-extrabold text-[#111111]">
                    {line.lineTotal} DA
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-full border border-[#EBEBE8] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => updateLineQty(line.lineKey, -1)}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="min-w-[16px] text-center text-xs font-extrabold tabular-nums">
                    {line.qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateLineQty(line.lineKey, 1)}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cash Change Calculator */}
        {ticket.length > 0 && (
          <div className="mt-3 rounded-2xl bg-[#F7F7F5] p-3">
            <div className="flex items-center justify-between gap-2">
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                value={cashReceived}
                onChange={(e) => setCashReceived(e.target.value)}
                placeholder={POS_COPY.cashReceived[lang]}
                className="w-28 rounded-lg border border-[#EBEBE8] bg-white px-2.5 py-1.5 text-xs font-bold text-[#111111] focus:border-[#111111] focus:outline-none"
              />
              <div className="flex items-center gap-1">
                {[500, 1000, 2000].map((bill) => (
                  <button
                    key={bill}
                    type="button"
                    onClick={() => setCashReceived(String(bill))}
                    className="rounded-lg border border-[#EBEBE8] bg-white px-2 py-1 text-[10px] font-extrabold text-[#111111] hover:border-[#111111]"
                  >
                    {bill}
                  </button>
                ))}
              </div>
            </div>

            {changeDue !== null && (
              <div className="mt-2 flex items-center justify-between text-xs font-extrabold">
                <span className="text-[#666663]">
                  {POS_COPY.changeDue[lang]}
                </span>
                <span
                  className={
                    changeDue < 0 ? 'text-[#D92323]' : 'text-[#111111]'
                  }
                >
                  {changeDue} DA
                </span>
              </div>
            )}
          </div>
        )}

        {/* Delivery Fee & Submit */}
        <div className="mt-3 space-y-2">
          {deliveryFee > 0 && (
            <div className="flex items-center justify-between text-xs text-[#666663]">
              <span>{POS_COPY.deliveryFee[lang]}</span>
              <span className="font-bold text-[#111111]">
                {deliveryFee} DA
              </span>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-xl bg-[#D92323]/5 px-3 py-2 text-xs font-semibold text-[#D92323]">
              {errorMsg}
            </p>
          )}

          {printErrorMsg && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-[#D92323]/30 bg-[#D92323]/5 px-3 py-2 text-xs font-bold text-[#D92323]">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{printErrorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setPrintErrorMsg(null)}
                aria-label={POS_COPY.cancel[lang]}
                className="shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {successOrderNum && (
            <div className="flex items-center gap-2 rounded-xl border border-[#16A34A]/25 bg-[#F7F7F5] px-3 py-2 text-xs font-bold text-[#111111]">
              <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
              <span>
                {POS_COPY.orderCreated[lang]} {successOrderNum}
              </span>
            </div>
          )}

          {offlineSavedOrderNum && (
            <div className="flex items-start gap-2 rounded-xl border border-[#D92323]/25 bg-[#D92323]/5 px-3 py-2 text-xs font-bold text-[#111111]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D92323]" />
              <span>
                {lang === 'fr'
                  ? `Commande ${offlineSavedOrderNum} enregistrée hors ligne — synchronisation auto dès retour d'internet`
                  : `تم حفظ الطلب ${offlineSavedOrderNum} بدون إنترنت — ستُزامَن تلقائياً عند عودة الاتصال`}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={ticket.length === 0 || isSubmitting}
              onClick={() => void handleSubmitOrder(true)}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#111111] py-3 text-xs font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Printer className="h-4 w-4" />
              )}
              <span>
                {POS_COPY.validatePrint[lang]} — {total} DA
              </span>
            </button>

            <button
              type="button"
              disabled={ticket.length === 0 || isSubmitting}
              onClick={() => void handleSubmitOrder(false)}
              title={POS_COPY.validateNoPrint[lang]}
              aria-label={POS_COPY.validateNoPrint[lang]}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#EBEBE8] bg-[#F7F7F5] text-[#111111] transition-colors hover:border-[#111111] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Size & Visual Add-Ons Customize Modal */}
      {customizeItem && (() => {
        const matchedCategory = customizeItem.category_id
          ? categories.find((c) => c.id === customizeItem.category_id)
          : undefined;
        const hideUpsellsForItem = Boolean(
          customizeItem.is_side ||
            !matchedCategory ||
            !isMainDishCategory(
              matchedCategory.slug,
              matchedCategory.name_fr,
              matchedCategory.name_ar
            )
        );
        const selectedSizePrice =
          customizeItem.sizes?.find((s) => s.label === modalSize)?.price ??
          Number(customizeItem.price);
        const extrasTotal = hideUpsellsForItem
          ? 0
          : insideExtras
              .filter((e) => e.is_available && modalSupIds.includes(e.id))
              .reduce((sum, e) => sum + Number(e.price), 0);
        const sidesTotal = !hideUpsellsForItem
          ? outsideSides
              .filter((s) => s.is_available && modalSideIds.includes(s.id))
              .reduce((sum, s) => sum + Number(s.price), 0)
          : 0;
        const modalGrandTotal =
          (selectedSizePrice + extrasTotal) * modalQty + sidesTotal;

        const renderAddOnTile = (
          addon: AdminMenuItem,
          isSelected: boolean,
          onToggle: () => void
        ) => {
          const disabled = !addon.is_available;
          return (
            <button
              key={addon.id}
              type="button"
              disabled={disabled}
              onClick={onToggle}
              className={`relative flex flex-col rounded-xl border p-1.5 text-center transition-all ${
                disabled
                  ? 'cursor-not-allowed border-[#EBEBE8] bg-white opacity-50'
                  : isSelected
                    ? 'border-[#111111] bg-white ring-1 ring-[#111111]'
                    : 'border-[#EBEBE8] bg-white hover:border-[#111111]/40'
              }`}
            >
              {isSelected && !disabled && (
                <span className="absolute top-1.5 end-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-[#111111] text-white shadow-xs">
                  <Check className="h-3 w-3" />
                </span>
              )}

              <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#F7F7F5]">
                {(() => {
                  const resolvedAddonSrc = resolvePosImageUrl(addon.image_url);
                  return resolvedAddonSrc && !brokenImageIds[addon.id] ? (
                    <>
                      {loadedImageIds[addon.id] !== resolvedAddonSrc && (
                        <div className="absolute inset-0 animate-pulse bg-[#F7F7F5]" />
                      )}
                      <img
                        src={resolvedAddonSrc}
                        alt={lang === 'ar' ? addon.name_ar : addon.name_fr}
                        loading="lazy"
                        decoding="async"
                        onLoad={() =>
                          setLoadedImageIds((prev) => ({
                            ...prev,
                            [addon.id]: resolvedAddonSrc,
                          }))
                        }
                        onError={() =>
                          setBrokenImageIds((prev) => ({
                            ...prev,
                            [addon.id]: true,
                          }))
                        }
                        className={`h-full w-full object-cover object-center transition-opacity duration-300 ${
                          loadedImageIds[addon.id] === resolvedAddonSrc
                            ? disabled
                              ? 'opacity-100 grayscale'
                              : 'opacity-100'
                            : 'opacity-0'
                        }`}
                      />
                    </>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#999994]">
                      <Utensils className="h-5 w-5" />
                    </div>
                  );
                })()}

                {disabled && (
                  <span className="absolute inset-x-1 bottom-1 rounded-full bg-[#111111]/90 py-0.5 text-[9px] font-bold text-white">
                    {POS_COPY.soldOut[lang]}
                  </span>
                )}
              </div>

              <p className="mt-1.5 truncate text-[11px] font-semibold text-[#111111]">
                {lang === 'ar' ? addon.name_ar : addon.name_fr}
              </p>
              <p className="mt-0.5 text-[10px] font-bold text-[#666663]">
                <span dir="ltr">+{addon.price}</span> {POS_COPY.currencyShort[lang]}
              </p>
            </button>
          );
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/55 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            onClick={() => setCustomizeItem(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[#EBEBE8] bg-white shadow-2xl"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-[#EBEBE8] px-5 py-4">
                <h3 className="font-display text-base font-extrabold text-[#111111]">
                  {lang === 'ar' ? customizeItem.name_ar : customizeItem.name_fr}
                </h3>
                <button
                  type="button"
                  onClick={() => setCustomizeItem(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F7F5] text-[#111111]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
                {customizeItem.sizes && customizeItem.sizes.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">
                      {POS_COPY.sizeLabel[lang]}
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {customizeItem.sizes.map((s) => (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => setModalSize(s.label)}
                          className={`rounded-xl border py-2 text-xs font-bold transition-colors ${
                            modalSize === s.label
                              ? 'border-[#111111] bg-[#111111] text-white'
                              : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#111111]'
                          }`}
                        >
                          {s.label} · {s.price} DA
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Section 1: Inside Extras (hidden for Drinks, Desserts & Sides) */}
                {!hideUpsellsForItem && insideExtras.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">
                      {POS_COPY.extrasInsideLabel[lang]}
                    </p>
                    <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                      {insideExtras.map((extra) =>
                        renderAddOnTile(
                          extra,
                          modalSupIds.includes(extra.id),
                          () =>
                            setModalSupIds((prev) =>
                              prev.includes(extra.id)
                                ? prev.filter((id) => id !== extra.id)
                                : [...prev, extra.id]
                            )
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Section 2: Outside Sides (only when customizing a non-side, non-drink/dessert item) */}
                {!hideUpsellsForItem && outsideSides.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">
                      {POS_COPY.sidesOutsideLabel[lang]}
                    </p>
                    <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                      {outsideSides.map((side) =>
                        renderAddOnTile(
                          side,
                          modalSideIds.includes(side.id),
                          () =>
                            setModalSideIds((prev) =>
                              prev.includes(side.id)
                                ? prev.filter((id) => id !== side.id)
                                : [...prev, side.id]
                            )
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Sticky Bottom Bar */}
              <div className="flex items-center gap-3 border-t border-[#EBEBE8] bg-white px-5 py-3.5">
                <div className="flex items-center gap-1 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] p-1">
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111111] shadow-xs"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[22px] text-center text-xs font-extrabold tabular-nums">
                    {modalQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setModalQty((q) => q + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111111] shadow-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmCustomize}
                  className="flex-1 rounded-full bg-[#111111] py-3 text-xs font-bold text-white transition-transform active:scale-[0.98]"
                >
                  {POS_COPY.addToTicket[lang]} — {modalGrandTotal}{' '}
                  {POS_COPY.currencyShort[lang]}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
