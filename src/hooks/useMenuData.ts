import { useEffect, useMemo, useState } from 'react';
import {
  BEST_SELLER_STRIP_IDS,
  CATEGORIES,
  COMMON_SUPPLEMENTS,
  MENU_ITEMS,
  isDrinkOrDessertCategory,
  type MenuCategory,
  type MenuItem,
  type SupplementOption,
} from '../data/menuData';
import {
  isSupabaseConfigured,
  supabase,
  type CategoryRow,
  type MenuItemRow,
  type StoreSettingsRow,
} from '../lib/supabase';
import {
  loadOfflineMenuCache,
  saveOfflineMenuCache,
  updateOfflineStoreSettingsCache,
} from '../lib/offlinePOS';
import type {
  AdminCategory,
  AdminMenuItem,
  AdminStoreSettings,
} from '../types/admin';

const SAVORY_CATEGORIES = new Set(['tacos', 'burgers', 'sandwiches', 'poutines']);

interface UseMenuDataResult {
  categories: MenuCategory[];
  items: MenuItem[];
  bestSellerIds: string[];
  insideExtras: SupplementOption[];
  sideItems: MenuItem[];
  deliveryFee: number;
  isAcceptingOrders: boolean;
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  source: 'supabase' | 'fallback';
}

function mapCategoryRow(row: CategoryRow): MenuCategory {
  return {
    id: row.id,
    name: { fr: row.name_fr, ar: row.name_ar },
    subtitle: { fr: row.subtitle_fr ?? '', ar: row.subtitle_ar ?? '' },
  };
}

function mapMenuItemRow(
  row: MenuItemRow,
  categorySlugById: Map<string, string>,
  noSupCategoryIds: Set<string>,
  supplementsById: Map<string, SupplementOption>,
  allSupplements: SupplementOption[]
): MenuItem {
  const hideSupplements = Boolean(
    row.category_id && noSupCategoryIds.has(row.category_id)
  );
  let resolvedSupplements: SupplementOption[] | undefined;

  if (!hideSupplements) {
    if (Array.isArray(row.supplement_ids) && row.supplement_ids.length > 0) {
      resolvedSupplements = row.supplement_ids
        .map((id) => supplementsById.get(id))
        .filter((s): s is SupplementOption => Boolean(s));
    } else if (row.category_id) {
      const slug = categorySlugById.get(row.category_id);
      if (slug && SAVORY_CATEGORIES.has(slug)) {
        resolvedSupplements = allSupplements;
      }
    }
  }

  return {
    id: row.id,
    categoryId: row.category_id ?? '',
    name: { fr: row.name_fr, ar: row.name_ar },
    description: { fr: row.description_fr ?? '', ar: row.description_ar ?? '' },
    price: Number(row.price),
    sizes: Array.isArray(row.sizes) && row.sizes.length > 0 ? row.sizes : undefined,
    // Map image_url directly untouched; null/empty stays '' (never falls back to local menuData)
    image: typeof row.image_url === 'string' ? row.image_url.trim() : '',
    isAvailable: Boolean(row.is_available),
    isSide: Boolean(row.is_side),
    hideSupplements,
    isChefChoice: Boolean(row.is_chef_choice),
    chefNote:
      row.chef_note_fr || row.chef_note_ar
        ? { fr: row.chef_note_fr ?? '', ar: row.chef_note_ar ?? '' }
        : undefined,
    isSpicy: Boolean(row.is_spicy),
    supplements:
      resolvedSupplements && resolvedSupplements.length > 0
        ? resolvedSupplements
        : undefined,
  };
}

export function useMenuData(): UseMenuDataResult {
  const [categoryRows, setCategoryRows] = useState<CategoryRow[]>([]);
  const [itemRows, setItemRows] = useState<MenuItemRow[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettingsRow | null>(null);
  const [useFallback, setUseFallback] = useState<boolean>(!isSupabaseConfigured);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);
  const [hasLoaded, setHasLoaded] = useState<boolean>(!isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return;
    }

    let isMounted = true;
    const client = supabase;

    function applyOfflineCacheFallback(): boolean {
      const cached = loadOfflineMenuCache();
      if (!cached || cached.menuItems.length === 0) return false;
      setCategoryRows(
        cached.categories.map((c) => ({
          id: c.id,
          slug: c.slug,
          name_fr: c.name_fr,
          name_ar: c.name_ar,
          sort_order: c.sort_order,
        }))
      );
      setItemRows(
        cached.menuItems.map((m) => ({
          id: m.id,
          category_id: m.category_id,
          name_fr: m.name_fr,
          name_ar: m.name_ar,
          description_fr: '',
          description_ar: '',
          price: Number(m.price),
          sizes: m.sizes,
          image_url: m.image_url,
          is_best_seller: m.is_best_seller,
          best_seller_order: m.best_seller_order,
          is_chef_choice: m.is_chef_choice,
          is_spicy: false,
          is_supplement: m.is_supplement,
          is_side: Boolean(m.is_side),
          chef_note_fr: null,
          chef_note_ar: null,
          supplement_ids: null,
          sort_order: m.sort_order,
          is_available: m.is_available,
        }))
      );
      setStoreSettings({
        id: cached.storeSettings.id,
        delivery_fee: cached.storeSettings.delivery_fee,
        is_accepting_orders: cached.storeSettings.is_accepting_orders,
        printer_width: cached.storeSettings.printer_width,
        print_kitchen_copy: cached.storeSettings.print_kitchen_copy,
        stats_reset_at: cached.storeSettings.stats_reset_at ?? null,
      });
      setUseFallback(false);
      setError(null);
      setIsLoading(false);
      setHasLoaded(true);
      return true;
    }

    async function fetchInitialMenu() {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (applyOfflineCacheFallback()) return;
      }

      try {
        const [catRes, itemRes, settingsRes] = await Promise.all([
          client
            .from('categories')
            .select('*')
            .order('sort_order', { ascending: true }),
          client
            .from('menu_items')
            .select('*')
            .order('sort_order', { ascending: true }),
          client.from('store_settings').select('*').limit(1).maybeSingle(),
        ]);

        if (!isMounted) return;

        if (
          catRes.error ||
          itemRes.error ||
          !catRes.data ||
          !itemRes.data ||
          (catRes.data.length === 0 && itemRes.data.length === 0)
        ) {
          if (applyOfflineCacheFallback()) return;
          setUseFallback(true);
          setError(null);
          setIsLoading(false);
          setHasLoaded(true);
          return;
        }

        // Commit categories, items, and loading flags together so no intermediate empty state renders
        setCategoryRows(catRes.data);
        setItemRows(itemRes.data);
        const liveSettings: StoreSettingsRow | null =
          !settingsRes.error && settingsRes.data
            ? (settingsRes.data as StoreSettingsRow)
            : null;
        if (liveSettings) {
          setStoreSettings(liveSettings);
        }

        // Persist offline snapshot for POS / Admin continuity during outages
        saveOfflineMenuCache({
          categories: (catRes.data as CategoryRow[]).map(
            (c): AdminCategory => ({
              id: c.id,
              slug: c.slug,
              name_fr: c.name_fr,
              name_ar: c.name_ar,
              sort_order: c.sort_order,
            })
          ),
          menuItems: (itemRes.data as MenuItemRow[]).map(
            (m): AdminMenuItem => ({
              id: m.id,
              category_id: m.category_id,
              name_fr: m.name_fr,
              name_ar: m.name_ar,
              price: Number(m.price),
              sizes: m.sizes,
              image_url: m.image_url,
              is_available: Boolean(m.is_available),
              is_best_seller: Boolean(m.is_best_seller),
              best_seller_order: m.best_seller_order ?? null,
              is_chef_choice: Boolean(m.is_chef_choice),
              is_supplement: Boolean(m.is_supplement),
              is_side: Boolean(m.is_side),
              sort_order: m.sort_order,
            })
          ),
          ...(liveSettings
            ? {
                storeSettings: {
                  id: liveSettings.id,
                  delivery_fee: Number(liveSettings.delivery_fee ?? 0),
                  is_accepting_orders: Boolean(liveSettings.is_accepting_orders),
                  printer_width:
                    liveSettings.printer_width === '58mm' ? '58mm' : '80mm',
                  print_kitchen_copy: Boolean(liveSettings.print_kitchen_copy),
                  stats_reset_at: liveSettings.stats_reset_at ?? null,
                } satisfies AdminStoreSettings,
              }
            : {}),
        });

        setUseFallback(false);
        setError(null);
        setIsLoading(false);
        setHasLoaded(true);
      } catch {
        if (!isMounted) return;
        if (applyOfflineCacheFallback()) return;
        setUseFallback(true);
        setError(null);
        setIsLoading(false);
        setHasLoaded(true);
      }
    }

    fetchInitialMenu();

    const channel = client
      .channel('gracias-menu-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'categories' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const next = payload.new as CategoryRow;
            setCategoryRows((prev) =>
              [...prev.filter((c) => c.id !== next.id), next].sort(
                (a, b) => a.sort_order - b.sort_order
              )
            );
          } else if (payload.eventType === 'UPDATE') {
            const next = payload.new as CategoryRow;
            setCategoryRows((prev) =>
              prev
                .map((c) => (c.id === next.id ? next : c))
                .sort((a, b) => a.sort_order - b.sort_order)
            );
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as Partial<CategoryRow>).id;
            if (oldId) {
              setCategoryRows((prev) => prev.filter((c) => c.id !== oldId));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const next = payload.new as MenuItemRow;
            setItemRows((prev) =>
              [...prev.filter((i) => i.id !== next.id), next].sort(
                (a, b) => a.sort_order - b.sort_order
              )
            );
          } else if (payload.eventType === 'UPDATE') {
            const next = payload.new as MenuItemRow;
            setItemRows((prev) =>
              prev
                .map((i) => (i.id === next.id ? next : i))
                .sort((a, b) => a.sort_order - b.sort_order)
            );
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as Partial<MenuItemRow>).id;
            if (oldId) {
              setItemRows((prev) => prev.filter((i) => i.id !== oldId));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_settings' },
        (payload) => {
          if (
            payload.eventType === 'INSERT' ||
            payload.eventType === 'UPDATE'
          ) {
            const next = payload.new as StoreSettingsRow;
            setStoreSettings(next);
            updateOfflineStoreSettingsCache({
              id: next.id,
              delivery_fee: Number(next.delivery_fee ?? 0),
              is_accepting_orders: Boolean(next.is_accepting_orders),
              printer_width: next.printer_width === '58mm' ? '58mm' : '80mm',
              print_kitchen_copy: Boolean(next.print_kitchen_copy),
              stats_reset_at: next.stats_reset_at ?? null,
            });
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      client.removeChannel(channel);
    };
  }, []);

  return useMemo(() => {
    if (useFallback) {
      return {
        categories: CATEGORIES,
        items: MENU_ITEMS.map((item) => ({
          ...item,
          hideSupplements: isDrinkOrDessertCategory(item.categoryId),
        })),
        bestSellerIds: [...BEST_SELLER_STRIP_IDS],
        insideExtras: Object.values(COMMON_SUPPLEMENTS),
        sideItems: [],
        deliveryFee: 0,
        isAcceptingOrders: true,
        isLoading: false,
        hasLoaded: true,
        error: null,
        source: 'fallback',
      };
    }

    if (isLoading || !hasLoaded) {
      return {
        categories: [],
        items: [],
        bestSellerIds: [],
        insideExtras: [],
        sideItems: [],
        deliveryFee: 0,
        isAcceptingOrders: true,
        isLoading: true,
        hasLoaded: false,
        error: null,
        source: 'supabase',
      };
    }

    const supplementsById = new Map<string, SupplementOption>();
    const insideExtras: SupplementOption[] = [];

    for (const row of itemRows) {
      if (row.is_supplement && !row.is_side) {
        const sup: SupplementOption = {
          id: row.id,
          name: { fr: row.name_fr, ar: row.name_ar },
          price: Number(row.price),
          image: typeof row.image_url === 'string' ? row.image_url.trim() : '',
          sortOrder: Number(row.sort_order ?? 0),
          isAvailable: Boolean(row.is_available),
        };
        supplementsById.set(row.id, sup);
        insideExtras.push(sup);
      }
    }

    insideExtras.sort(
      (a, b) =>
        Number(b.isAvailable !== false) - Number(a.isAvailable !== false) ||
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );

    const categorySlugById = new Map<string, string>();
    const noSupCategoryIds = new Set<string>();
    for (const cat of categoryRows) {
      categorySlugById.set(cat.id, cat.slug);
      if (
        isDrinkOrDessertCategory(cat.slug) ||
        isDrinkOrDessertCategory(cat.name_fr) ||
        isDrinkOrDessertCategory(cat.name_ar)
      ) {
        noSupCategoryIds.add(cat.id);
      }
    }

    // Keep all categories; App filters out any category with 0 non-internal items
    const liveCategories = categoryRows.map(mapCategoryRow);
    const liveItems = itemRows
      .filter((row) => !row.is_supplement)
      .map((row) =>
        mapMenuItemRow(
          row,
          categorySlugById,
          noSupCategoryIds,
          supplementsById,
          insideExtras
        )
      )
      .sort(
        (a, b) =>
          Number(b.isAvailable !== false) - Number(a.isAvailable !== false)
      );

    const sideItems = itemRows
      .filter((row) => !row.is_supplement && Boolean(row.is_side))
      .map((row) =>
        mapMenuItemRow(
          row,
          categorySlugById,
          noSupCategoryIds,
          supplementsById,
          insideExtras
        )
      )
      .sort(
        (a, b) =>
          Number(b.isAvailable !== false) - Number(a.isAvailable !== false) ||
          0
      );

    const liveBestSellerIds = itemRows
      .filter((row) => !row.is_supplement && row.is_best_seller)
      .sort(
        (a, b) =>
          Number(b.is_available) - Number(a.is_available) ||
          (a.best_seller_order ?? a.sort_order) -
            (b.best_seller_order ?? b.sort_order)
      )
      .map((row) => row.id);

    return {
      categories: liveCategories,
      items: liveItems,
      bestSellerIds: liveBestSellerIds,
      insideExtras,
      sideItems,
      deliveryFee: storeSettings ? Number(storeSettings.delivery_fee) : 0,
      isAcceptingOrders: storeSettings ? storeSettings.is_accepting_orders : true,
      isLoading,
      hasLoaded,
      error,
      source: 'supabase',
    };
  }, [
    useFallback,
    categoryRows,
    itemRows,
    storeSettings,
    isLoading,
    hasLoaded,
    error,
  ]);
}
