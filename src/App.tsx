import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  RESTAURANT_INFO,
  UI_COPY,
  type Language,
  type MenuItem,
  type SupplementOption,
} from './data/menuData';
import { useMenuData } from './hooks/useMenuData';
import { submitCustomerOrder } from './services/orderService';
import type {
  FulfillmentMode,
  OrderLineItem,
  OrderRecord,
} from './types/order';
import { Header } from './components/Header';
import { HeroTour } from './components/HeroTour';
import { CategoryNav } from './components/CategoryNav';
import { BestSellersStrip } from './components/BestSellersStrip';
import { MenuCard } from './components/MenuCard';
import type { OrderDrawerTab } from './components/OrderDrawer';
import { isDemoCustomerRoute } from './lib/demoMode';

const ItemModal = lazy(() =>
  import('./components/ItemModal').then((m) => ({ default: m.ItemModal }))
);
const OrderDrawer = lazy(() =>
  import('./components/OrderDrawer').then((m) => ({ default: m.OrderDrawer }))
);
const OrderReceiptModal = lazy(() =>
  import('./components/OrderReceiptModal').then((m) => ({
    default: m.OrderReceiptModal,
  }))
);

const ORDER_HISTORY_STORAGE_KEY = 'gracias_order_history';
const DEMO_ORDER_HISTORY_STORAGE_KEY = 'gracias_demo_order_history';
const DEMO_ORDER_COUNTER_KEY = 'gracias_demo_order_counter';

function loadOrderHistory(storageKey: string): OrderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OrderRecord[]) : [];
  } catch {
    return [];
  }
}

function nextDemoOrderNumber(): string {
  try {
    const current = Number(
      window.localStorage.getItem(DEMO_ORDER_COUNTER_KEY) ?? '0'
    );
    const next = Number.isFinite(current) && current >= 0 ? current + 1 : 1;
    window.localStorage.setItem(DEMO_ORDER_COUNTER_KEY, String(next));
    return `#DEMO-${String(next).padStart(3, '0')}`;
  } catch {
    return `#DEMO-${String(Math.floor(100 + Math.random() * 900))}`;
  }
}

export function App() {
  const {
    categories,
    items: menuItems,
    bestSellerIds,
    insideExtras,
    sideItems,
    deliveryFee,
    isAcceptingOrders,
    isLoading: isMenuLoading,
    hasLoaded: hasMenuLoaded,
    error: menuError,
  } = useMenuData();
  const [lang, setLang] = useState<Language>('fr');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState(
    () => categories[0]?.id ?? 'tacos'
  );
  const [modalSelection, setModalSelection] = useState<{
    item: MenuItem;
    initialSize?: 'M' | 'L' | 'XL';
  } | null>(null);
  const isDemoMode = useMemo(() => isDemoCustomerRoute(), []);
  const historyStorageKey = isDemoMode
    ? DEMO_ORDER_HISTORY_STORAGE_KEY
    : ORDER_HISTORY_STORAGE_KEY;

  const [orderItems, setOrderItems] = useState<OrderLineItem[]>([]);
  const [orderHistory, setOrderHistory] = useState<OrderRecord[]>(() =>
    loadOrderHistory(historyStorageKey)
  );
  const [isOrderOpen, setIsOrderOpen] = useState(false);
  const [orderTab, setOrderTab] = useState<OrderDrawerTab>('current');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderSubmitError, setOrderSubmitError] = useState<string | null>(null);
  const [receiptModal, setReceiptModal] = useState<{
    order: OrderRecord;
    replayAnimation: boolean;
  } | null>(null);

  const tableNumberFromUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('table')?.trim() ?? '';
  }, []);

  const lockedOrderMode = useMemo<'dine-in' | 'delivery' | undefined>(() => {
    if (tableNumberFromUrl) return 'dine-in';
    if (typeof window === 'undefined') return undefined;
    const modeParam = new URLSearchParams(window.location.search)
      .get('mode')
      ?.trim()
      .toLowerCase();
    return modeParam === 'delivery' ? 'delivery' : undefined;
  }, [tableNumberFromUrl]);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const isScrollingByClick = useRef(false);

  // Sync HTML dir & lang attributes for seamless FR (LTR) <-> AR (RTL)
  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  // Filter items by search query across both FR and AR fields
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter(
      (item) =>
        item.name.fr.toLowerCase().includes(q) ||
        item.name.ar.toLowerCase().includes(q) ||
        item.description.fr.toLowerCase().includes(q) ||
        item.description.ar.toLowerCase().includes(q)
    );
  }, [searchQuery, menuItems]);

  // Group filtered items by category
  const visibleCategories = useMemo(() => {
    return categories
      .map((category) => ({
        ...category,
        items: filteredItems.filter((item) => item.categoryId === category.id),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, filteredItems]);

  // Scroll-Spy via IntersectionObserver
  useEffect(() => {
    if (visibleCategories.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (isScrollingByClick.current) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible.length > 0) {
          const id = visible[0].target.getAttribute('data-category-id');
          if (id) setActiveCategoryId(id);
        }
      },
      {
        rootMargin: '-140px 0px -55% 0px',
        threshold: 0.05,
      }
    );

    visibleCategories.forEach((cat) => {
      const el = sectionRefs.current[cat.id];
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [visibleCategories]);

  const handleSelectCategory = useCallback((categoryId: string) => {
    setActiveCategoryId(categoryId);
    const el = sectionRefs.current[categoryId];
    if (!el) return;

    isScrollingByClick.current = true;
    const headerOffset = 132;
    const top =
      el.getBoundingClientRect().top + window.scrollY - headerOffset;

    window.scrollTo({ top, behavior: 'smooth' });
    setTimeout(() => {
      isScrollingByClick.current = false;
    }, 650);
  }, []);

  const handleAddToOrder = useCallback(
    (
      item: MenuItem,
      quantity: number,
      selectedSupplements: SupplementOption[],
      note: string,
      selectedSize?: 'M' | 'L' | 'XL',
      selectedSides?: MenuItem[]
    ) => {
      const addSingleLine = (
        targetItem: MenuItem,
        qty: number,
        sups: SupplementOption[],
        lineNote: string,
        size?: 'M' | 'L' | 'XL'
      ) => {
        const resolvedSize = size ?? targetItem.sizes?.[0]?.label;
        const basePrice =
          targetItem.sizes?.find((s) => s.label === resolvedSize)?.price ??
          targetItem.price;
        const supplementsSum = sups.reduce((sum, s) => sum + s.price, 0);
        const unitTotal = basePrice + supplementsSum;
        const supKey = sups
          .map((s) => s.id)
          .sort()
          .join(',');
        const lineId = `${targetItem.id}::${resolvedSize ?? ''}::${supKey}::${lineNote}`;

        setOrderItems((prev) => {
          const existing = prev.find((line) => line.lineId === lineId);
          if (existing) {
            return prev.map((line) =>
              line.lineId === lineId
                ? { ...line, quantity: line.quantity + qty }
                : line
            );
          }
          return [
            ...prev,
            {
              lineId,
              item: targetItem,
              quantity: qty,
              selectedSize: resolvedSize,
              selectedSupplements: sups,
              note: lineNote,
              unitTotal,
            },
          ];
        });
      };

      // 1. Add main dish with its inside extras ONLY
      addSingleLine(item, quantity, selectedSupplements, note, selectedSize);

      // 2. Add each selected side item as its OWN separate cart line
      if (selectedSides && selectedSides.length > 0) {
        for (const side of selectedSides) {
          addSingleLine(side, 1, [], '', side.sizes?.[0]?.label);
        }
      }
    },
    []
  );

  const handleQuickAdd = useCallback(
    (item: MenuItem, selectedSize?: 'M' | 'L' | 'XL') => {
      handleAddToOrder(item, 1, [], '', selectedSize);
    },
    [handleAddToOrder]
  );

  const handleQuickRemove = useCallback(
    (item: MenuItem, selectedSize?: 'M' | 'L' | 'XL') => {
      const resolvedSize = selectedSize ?? item.sizes?.[0]?.label;
      setOrderItems((prev) => {
        const plainLineId = `${item.id}::${resolvedSize ?? ''}::::`;
        const targetIndex = prev.findIndex(
          (line) => line.lineId === plainLineId
        );
        const fallbackIndex =
          targetIndex !== -1
            ? targetIndex
            : prev.findLastIndex(
                (line) =>
                  line.item.id === item.id &&
                  line.selectedSize === resolvedSize
              );

        if (fallbackIndex === -1) return prev;

        return prev
          .map((line, idx) =>
            idx === fallbackIndex
              ? { ...line, quantity: line.quantity - 1 }
              : line
          )
          .filter((line) => line.quantity > 0);
      });
    },
    []
  );

  const handleUpdateQuantity = useCallback((lineId: string, delta: number) => {
    setOrderItems((prev) =>
      prev
        .map((line) =>
          line.lineId === lineId
            ? { ...line, quantity: line.quantity + delta }
            : line
        )
        .filter((line) => line.quantity > 0)
    );
  }, []);

  const handleClearOrder = useCallback(() => {
    setOrderItems([]);
  }, []);

  const handleCheckout = useCallback(
    async (payload: {
      fulfillment: FulfillmentMode;
      tableNumber?: string;
      phone?: string;
      address?: string;
      deliveryFee: number;
    }) => {
      if (orderItems.length === 0 || isSubmittingOrder) return;

      setIsSubmittingOrder(true);
      setOrderSubmitError(null);

      const subtotal = orderItems.reduce(
        (sum, line) => sum + line.unitTotal * line.quantity,
        0
      );
      const total = subtotal + payload.deliveryFee;

      try {
        const result = isDemoMode
          ? await new Promise<{
              orderNumber: string;
              createdAt: string;
              subtotal: number;
              deliveryFee: number;
              total: number;
            }>((resolve) => {
              setTimeout(() => {
                resolve({
                  orderNumber: nextDemoOrderNumber(),
                  createdAt: new Date().toISOString(),
                  subtotal,
                  deliveryFee: payload.deliveryFee,
                  total,
                });
              }, 300);
            })
          : await submitCustomerOrder({
              fulfillment: payload.fulfillment,
              tableNumber: payload.tableNumber,
              phone: payload.phone,
              address: payload.address,
              items: orderItems,
              subtotal,
              deliveryFee: payload.deliveryFee,
              total,
            });

        const formattedTime = new Date(result.createdAt).toLocaleString(
          lang === 'ar' ? 'ar-DZ' : 'fr-FR',
          {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }
        );

        const authoritativeSubtotal =
          typeof result.subtotal === 'number' && Number.isFinite(result.subtotal)
            ? result.subtotal
            : subtotal;
        const authoritativeDeliveryFee =
          typeof result.deliveryFee === 'number' &&
          Number.isFinite(result.deliveryFee)
            ? result.deliveryFee
            : payload.deliveryFee;
        const authoritativeTotal =
          typeof result.total === 'number' && Number.isFinite(result.total)
            ? result.total
            : total;

        const newOrder: OrderRecord = {
          id: result.orderNumber,
          timestamp: formattedTime,
          items: orderItems,
          subtotal: authoritativeSubtotal,
          deliveryFee: authoritativeDeliveryFee,
          total: authoritativeTotal,
          fulfillment: payload.fulfillment,
          tableNumber: payload.tableNumber || undefined,
          phone: payload.phone || undefined,
          address: payload.address || undefined,
        };

        setOrderHistory((prev) => {
          const nextHistory = [newOrder, ...prev];
          try {
            window.localStorage.setItem(
              historyStorageKey,
              JSON.stringify(nextHistory)
            );
          } catch {
            // Ignore storage quota errors
          }
          return nextHistory;
        });

        setOrderItems([]);
        setIsOrderOpen(false);
        setReceiptModal({ order: newOrder, replayAnimation: true });
      } catch {
        setOrderSubmitError(
          lang === 'ar'
            ? 'تعذر إرسال الطلب. تحقق من الاتصال وحاول مجدداً.'
            : 'Impossible d’envoyer la commande. Vérifiez votre connexion.'
        );
      } finally {
        setIsSubmittingOrder(false);
      }
    },
    [orderItems, isSubmittingOrder, lang, isDemoMode, historyStorageKey]
  );

  const handleViewReceipt = useCallback((order: OrderRecord) => {
    setIsOrderOpen(false);
    setReceiptModal({ order, replayAnimation: false });
  }, []);

  const handleReorder = useCallback((order: OrderRecord) => {
    setOrderItems(order.items);
    setOrderTab('current');
  }, []);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] pb-28">
      {isDemoMode && (
        <div className="bg-[#111111] px-3 py-2 text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 text-[11px] font-semibold sm:px-3">
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#D92323]" />
              <span>
                {lang === 'ar'
                  ? 'وضع تجريبي (Demo) — الطلبات وهمية ولا تُرسل للمطعم'
                  : 'Mode Démo — Commandes simulées (non envoyées au restaurant)'}
              </span>
            </span>
            <a
              href="/demo/admin"
              className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white transition-colors hover:bg-white/25"
            >
              {lang === 'ar' ? 'تجربة لوحة التحكم ←' : 'Voir Dashboard Démo →'}
            </a>
          </div>
        </div>
      )}
      <Header
        lang={lang}
        onToggleLang={setLang}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        isSearchOpen={isSearchOpen}
        onToggleSearch={() => {
          setIsSearchOpen((prev) => {
            if (prev) setSearchQuery('');
            return !prev;
          });
        }}
        isAcceptingOrders={isAcceptingOrders}
        tableNumber={tableNumberFromUrl}
        isDeliveryMode={lockedOrderMode === 'delivery'}
        hasOrderHistory={orderHistory.length > 0}
        onOpenHistory={() => {
          setOrderTab('history');
          setIsOrderOpen(true);
        }}
      />

      <HeroTour lang={lang} />

      {isMenuLoading || !hasMenuLoaded ? (
        <>
          {/* Skeleton Category Pills */}
          <div className="sticky top-16 z-30 border-b border-[#EBEBE8] bg-[#FAFAFA]/95 backdrop-blur-md">
            <div className="no-scrollbar mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-3 sm:px-6">
              {[84, 92, 108, 96, 88].map((w, idx) => (
                <div
                  key={idx}
                  style={{ width: `${w}px` }}
                  className="h-9 shrink-0 animate-pulse rounded-full border border-[#EBEBE8] bg-white"
                />
              ))}
            </div>
          </div>

          {/* Skeleton Best Sellers Strip */}
          <section className="mx-auto max-w-6xl pt-5 pb-1">
            <div className="mb-3 flex items-center gap-2 px-4 sm:px-6">
              <span className="h-2 w-2 rounded-full bg-[#D92323]/40" />
              <div className="h-4 w-32 animate-pulse rounded-full bg-[#EBEBE8]" />
            </div>
            <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-2 sm:px-6">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="w-[155px] shrink-0 rounded-2xl border border-[#EBEBE8] bg-white p-2.5"
                >
                  <div className="h-24 w-full animate-pulse rounded-xl bg-[#F7F7F5]" />
                  <div className="mt-2.5 h-4 w-24 animate-pulse rounded-full bg-[#F7F7F5]" />
                  <div className="mt-2 flex items-center justify-between">
                    <div className="h-6 w-14 animate-pulse rounded-full bg-[#EBEBE8]" />
                    <div className="h-8 w-8 animate-pulse rounded-full bg-[#F7F7F5]" />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Skeleton 2-Column Square Menu Grid */}
          <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
            <div className="mb-4 flex items-baseline justify-between border-b border-[#EBEBE8] pb-2.5">
              <div className="h-6 w-28 animate-pulse rounded-full bg-[#EBEBE8]" />
              <div className="h-5 w-7 animate-pulse rounded-full bg-white" />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#EBEBE8] bg-white p-2.5"
                >
                  <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-[#F7F7F5]" />
                  <div className="mt-2.5 h-4 w-3/4 animate-pulse rounded-full bg-[#F7F7F5]" />
                  <div className="mt-3 flex items-center justify-between">
                    <div className="h-6 w-14 animate-pulse rounded-full bg-[#EBEBE8]" />
                    <div className="h-8 w-8 animate-pulse rounded-full bg-[#F7F7F5]" />
                  </div>
                </div>
              ))}
            </div>
          </main>
        </>
      ) : (
        <>
          {visibleCategories.length > 0 && (
            <CategoryNav
              categories={visibleCategories}
              items={menuItems}
              activeCategoryId={
                visibleCategories.some((c) => c.id === activeCategoryId)
                  ? activeCategoryId
                  : visibleCategories[0].id
              }
              lang={lang}
              onSelectCategory={handleSelectCategory}
            />
          )}

          {!searchQuery.trim() && (
            <BestSellersStrip
              lang={lang}
              items={menuItems}
              bestSellerIds={bestSellerIds}
              orderItems={orderItems}
              onSelect={(item) => {
                if (
                  item.hideSupplements &&
                  (!item.sizes || item.sizes.length === 0)
                ) {
                  handleQuickAdd(item);
                  return;
                }
                setModalSelection({ item });
              }}
              onQuickAdd={(item) => handleQuickAdd(item)}
              onQuickRemove={(item) => handleQuickRemove(item)}
            />
          )}

          {/* Menu Sections */}
          <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
            {!isMenuLoading &&
            hasMenuLoaded &&
            !menuError &&
            filteredItems.length === 0 ? (
              <div className="rounded-3xl border border-[#EBEBE8] bg-white px-6 py-14 text-center">
                <p className="text-sm font-medium text-[#666663]">
                  {UI_COPY.noResults[lang]}
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-4 rounded-full bg-[#D92323] px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#B91C1C]"
                >
                  {UI_COPY.resetSearch[lang]}
                </button>
              </div>
            ) : (
              <div className="space-y-10">
                {visibleCategories.map((category, catIdx) => (
                  <section
                    key={category.id}
                    data-category-id={category.id}
                    ref={(el) => {
                      sectionRefs.current[category.id] = el;
                    }}
                    className="scroll-mt-36"
                  >
                    <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-[#EBEBE8] pb-2.5">
                      <div>
                        <h2 className="font-display text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl">
                          {category.name[lang]}
                        </h2>
                        <p className="mt-0.5 text-xs text-[#666663] sm:text-sm">
                          {category.subtitle[lang]}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-[#EBEBE8] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#666663]">
                        {category.items.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                      {category.items.map((item, itemIdx) => (
                        <MenuCard
                          key={item.id}
                          item={item}
                          lang={lang}
                          orderItems={orderItems}
                          isAboveFold={catIdx === 0 && itemIdx < 4}
                          onSelect={(selected, initialSize) => {
                            if (
                              selected.hideSupplements &&
                              (!selected.sizes || selected.sizes.length === 0)
                            ) {
                              handleQuickAdd(selected, initialSize);
                              return;
                            }
                            setModalSelection({ item: selected, initialSize });
                          }}
                          onQuickAdd={handleQuickAdd}
                          onQuickRemove={handleQuickRemove}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </main>
        </>
      )}

      {/* Minimalist Footer */}
      <footer className="mx-auto mt-14 max-w-6xl border-t border-[#EBEBE8] px-4 py-6 text-center text-xs text-[#666663] sm:px-6">
        <p className="font-display font-bold text-[#111111]">
          {RESTAURANT_INFO.name}
        </p>
        <p className="mt-1">
          {RESTAURANT_INFO.address[lang]} ·{' '}
          <a
            href={`tel:${RESTAURANT_INFO.phone}`}
            dir="ltr"
            className="font-semibold text-[#111111] hover:underline"
          >
            {RESTAURANT_INFO.phoneDisplay}
          </a>
        </p>
      </footer>

      {/* Modals & Drawers (Code-Split via React.lazy) */}
      <Suspense fallback={null}>
        {modalSelection && (
          <ItemModal
            item={
              menuItems.find((i) => i.id === modalSelection.item.id) ??
              modalSelection.item
            }
            initialSize={modalSelection.initialSize}
            insideExtras={insideExtras}
            sideItems={sideItems}
            lang={lang}
            onClose={() => setModalSelection(null)}
            onAddToOrder={handleAddToOrder}
          />
        )}

        {(orderItems.length > 0 || isOrderOpen) && (
          <OrderDrawer
            items={orderItems}
            orderHistory={orderHistory}
            lang={lang}
            isOpen={isOrderOpen}
            activeTab={orderTab}
            deliveryFee={deliveryFee}
            lockedMode={lockedOrderMode}
            isAcceptingOrders={isDemoMode ? true : isAcceptingOrders}
            isSubmitting={isSubmittingOrder}
            submitError={orderSubmitError}
            onTabChange={setOrderTab}
            onOpen={() => {
              setOrderSubmitError(null);
              setOrderTab('current');
              setIsOrderOpen(true);
            }}
            onClose={() => {
              setOrderSubmitError(null);
              setIsOrderOpen(false);
            }}
            onUpdateQuantity={handleUpdateQuantity}
            onClear={handleClearOrder}
            onCheckout={handleCheckout}
            onViewReceipt={handleViewReceipt}
            onReorder={handleReorder}
          />
        )}

        {receiptModal && (
          <OrderReceiptModal
            order={receiptModal.order}
            lang={lang}
            isOpen={Boolean(receiptModal)}
            onClose={() => setReceiptModal(null)}
            replayAnimation={receiptModal.replayAnimation}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
