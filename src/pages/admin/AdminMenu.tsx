import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChefHat,
  FolderPlus,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteMenuImageIfOwned,
  uploadMenuImage,
} from '../../lib/imageUpload';
import {
  isSafeCategorySlug,
  mapSafeErrorMessage,
  sanitizeText,
} from '../../lib/security';
import { supabase } from '../../lib/supabase';
import type {
  AdminCategory,
  AdminLanguage,
  AdminMenuItem,
} from '../../types/admin';

interface AdminMenuProps {
  lang: AdminLanguage;
}

type SizeLabel = 'M' | 'L' | 'XL';
interface SizeRow {
  label: SizeLabel;
  price: string;
}

const MENU_COPY = {
  searchPlaceholder: {
    fr: 'Rechercher un plat (FR / AR)...',
    ar: 'ابحث عن طبق (عربي / فرنسي)...',
  },
  all: { fr: 'Tous', ar: 'الكل' },
  addItem: { fr: 'Ajouter un plat', ar: 'إضافة وجبة' },
  manageCategories: { fr: 'Catégories', ar: 'الأقسام' },
  available: { fr: 'Disponible', ar: 'متوفر' },
  unavailable: { fr: 'Épuisé', ar: 'نفد اليوم' },
  bestSeller: { fr: 'Best Seller', ar: 'الأكثر طلباً' },
  chefChoice: { fr: 'Chef', ar: 'الشيف' },
  supplement: { fr: 'Supplément', ar: 'إضافة' },
  itemRoleLabel: { fr: 'Type d’article', ar: 'نوع الصنف' },
  roleMain: { fr: 'Plat principal', ar: 'وجبة رئيسية' },
  roleExtra: { fr: 'Extra dedans', ar: 'إضافة داخل الساندويتش' },
  roleSide: {
    fr: 'Accompagnement (Suppléments)',
    ar: 'مرافق خارجي (بطاطا، ناجتس...)',
  },
  badgeExtra: { fr: 'Extra dedans', ar: 'داخلي' },
  badgeSide: { fr: 'Accompagnement', ar: 'خارجي' },
  sideCategoryHint: {
    fr: 'Catégorie recommandée : Suppléments',
    ar: 'القسم المقترح: الإضافات',
  },
  emptyList: {
    fr: 'Aucun plat dans cette catégorie.',
    ar: 'لا توجد وجبات في هذا القسم.',
  },
  editItemTitle: { fr: 'Modifier le plat', ar: 'تعديل الوجبة' },
  newItemTitle: { fr: 'Nouveau plat', ar: 'وجبة جديدة' },
  uploadHint: {
    fr: 'Glisser-déposer ou cliquer (JPG, PNG, WebP)',
    ar: 'اسحب الصورة أو اضغط للاختيار (JPG, PNG, WebP)',
  },
  changeImage: { fr: 'Changer l’image', ar: 'تغيير الصورة' },
  removeImage: { fr: 'Supprimer l’image', ar: 'حذف الصورة' },
  categoryLabel: { fr: 'Catégorie', ar: 'القسم' },
  nameFrLabel: { fr: 'Nom (FR)', ar: 'الاسم (فرنسي)' },
  nameArLabel: { fr: 'Nom (AR)', ar: 'الاسم (عربي)' },
  pricingModeLabel: { fr: 'Tarification', ar: 'التسعير' },
  singlePriceMode: { fr: 'Prix unique', ar: 'سعر واحد' },
  multiSizeMode: { fr: 'Multi-tailles (M/L/XL)', ar: 'أحجام متعددة (M/L/XL)' },
  priceDaLabel: { fr: 'Prix (DA)', ar: 'السعر (د.ج)' },
  addSize: { fr: 'Ajouter taille', ar: 'إضافة حجم' },
  sortOrderLabel: { fr: 'Ordre d’affichage', ar: 'الترتيب' },
  save: { fr: 'Enregistrer', ar: 'حفظ' },
  saving: { fr: 'Enregistrement...', ar: 'جاري الحفظ...' },
  cancel: { fr: 'Annuler', ar: 'إلغاء' },
  deleteConfirmTitle: { fr: 'Supprimer ce plat ?', ar: 'حذف هذه الوجبة؟' },
  deleteConfirmBody: {
    fr: 'Cette action supprimera définitivement le plat et son image associée.',
    ar: 'سيتم حذف الوجبة وصورتها نهائياً.',
  },
  deleteBtn: { fr: 'Supprimer', ar: 'حذف' },
  categoriesTitle: { fr: 'Gérer les catégories', ar: 'إدارة الأقسام' },
  slugLabel: { fr: 'Slug (ex: burgers)', ar: 'المعرّف (slug)' },
  addCategoryBtn: { fr: 'Ajouter la catégorie', ar: 'إضافة القسم' },
  updateCategoryBtn: { fr: 'Mettre à jour', ar: 'تحديث القسم' },
  categoryHasItems: {
    fr: 'Impossible de supprimer : cette catégorie contient encore des plats.',
    ar: 'لا يمكن الحذف: هذا القسم يحتوي على وجبات.',
  },
  requiredFields: {
    fr: 'Veuillez remplir la catégorie et les noms FR / AR.',
    ar: 'يرجى تحديد القسم وإدخال الاسم بالعربية والفرنسية.',
  },
  offlineRequired: {
    fr: 'Connexion requise pour cette action.',
    ar: 'هذه العملية تتطلب اتصالاً بالإنترنت.',
  },
} as const;

function formatKb(kb: number): string {
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
}

export const AdminMenu: React.FC<AdminMenuProps> = ({ lang }) => {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [items, setItems] = useState<AdminMenuItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(supabase));
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Add/Edit Item Modal State
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminMenuItem | null>(null);
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formNameFr, setFormNameFr] = useState('');
  const [formNameAr, setFormNameAr] = useState('');
  const [formPricingMode, setFormPricingMode] = useState<'single' | 'sizes'>('single');
  const [formPrice, setFormPrice] = useState('0');
  const [formSizes, setFormSizes] = useState<SizeRow[]>([
    { label: 'M', price: '550' },
    { label: 'L', price: '750' },
    { label: 'XL', price: '950' },
  ]);
  const [formImageUrl, setFormImageUrl] = useState<string | null>(null);
  const [formOriginalImageUrl, setFormOriginalImageUrl] = useState<string | null>(null);
  const [uploadStats, setUploadStats] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [formAvailable, setFormAvailable] = useState(true);
  const [formBestSeller, setFormBestSeller] = useState(false);
  const [formChefChoice, setFormChefChoice] = useState(false);
  const [formRole, setFormRole] = useState<'main' | 'extra' | 'side'>('main');
  const [formSortOrder, setFormSortOrder] = useState('1');
  const [itemModalError, setItemModalError] = useState<string | null>(null);
  const [isSavingItem, setIsSavingItem] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Delete Item Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<AdminMenuItem | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);

  // Category Manager Modal
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategory | null>(null);
  const [catSlug, setCatSlug] = useState('');
  const [catNameFr, setCatNameFr] = useState('');
  const [catNameAr, setCatNameAr] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('1');
  const [catError, setCatError] = useState<string | null>(null);
  const [isSavingCat, setIsSavingCat] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let isMounted = true;

    async function loadAll() {
      try {
        const [catRes, itemRes] = await Promise.all([
          client
            .from('categories')
            .select('*')
            .order('sort_order', { ascending: true }),
          client
            .from('menu_items')
            .select('*')
            .order('sort_order', { ascending: true }),
        ]);

        if (!isMounted) return;
        if (catRes.error) {
          setGlobalError(
            mapSafeErrorMessage(
              catRes.error,
              'Impossible de charger les catégories.'
            )
          );
        } else if (catRes.data) {
          setCategories(catRes.data as AdminCategory[]);
        }

        if (itemRes.error) {
          setGlobalError(
            mapSafeErrorMessage(
              itemRes.error,
              'Impossible de charger le menu.'
            )
          );
        } else if (itemRes.data) {
          setItems(itemRes.data as AdminMenuItem[]);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadAll();

    const channel = client
      .channel('gracias-admin-menu')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'categories' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const next = payload.new as AdminCategory;
            setCategories((prev) =>
              [...prev.filter((c) => c.id !== next.id), next].sort(
                (a, b) => a.sort_order - b.sort_order
              )
            );
          } else if (payload.eventType === 'UPDATE') {
            const next = payload.new as AdminCategory;
            setCategories((prev) =>
              prev
                .map((c) => (c.id === next.id ? next : c))
                .sort((a, b) => a.sort_order - b.sort_order)
            );
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as Partial<AdminCategory>).id;
            if (oldId) setCategories((prev) => prev.filter((c) => c.id !== oldId));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const next = payload.new as AdminMenuItem;
            setItems((prev) =>
              [...prev.filter((i) => i.id !== next.id), next].sort(
                (a, b) => a.sort_order - b.sort_order
              )
            );
          } else if (payload.eventType === 'UPDATE') {
            const next = payload.new as AdminMenuItem;
            setItems((prev) =>
              prev
                .map((i) => (i.id === next.id ? next : i))
                .sort((a, b) => a.sort_order - b.sort_order)
            );
          } else if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as Partial<AdminMenuItem>).id;
            if (oldId) setItems((prev) => prev.filter((i) => i.id !== oldId));
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      client.removeChannel(channel);
    };
  }, []);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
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

  const bestSellersSorted = useMemo(
    () =>
      items
        .filter((i) => i.is_best_seller && !i.is_supplement)
        .sort(
          (a, b) =>
            (a.best_seller_order ?? 999) - (b.best_seller_order ?? 999)
        ),
    [items]
  );

  // Instant Availability Toggle
  const toggleAvailability = async (item: AdminMenuItem) => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setGlobalError(MENU_COPY.offlineRequired[lang]);
      return;
    }
    const nextVal = !item.is_available;
    setGlobalError(null);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('menu_items')
      .update({ is_available: nextVal })
      .eq('id', item.id);

    if (error) {
      setGlobalError(
        mapSafeErrorMessage(error, 'Impossible de modifier la disponibilité.')
      );
    } else {
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id ? { ...i, is_available: nextVal } : i
        )
      );
    }
  };

  // Instant Best Seller Toggle
  const toggleBestSeller = async (item: AdminMenuItem) => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setGlobalError(MENU_COPY.offlineRequired[lang]);
      return;
    }
    const nextVal = !item.is_best_seller;
    const nextOrder = nextVal ? bestSellersSorted.length + 1 : 0;
    setGlobalError(null);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('menu_items')
      .update({ is_best_seller: nextVal, best_seller_order: nextOrder })
      .eq('id', item.id);

    if (error) {
      setGlobalError(
        mapSafeErrorMessage(error, 'Impossible de modifier la disponibilité.')
      );
    } else {
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? { ...i, is_best_seller: nextVal, best_seller_order: nextOrder }
            : i
        )
      );
    }
  };

  // Reorder Best Seller Up / Down
  const moveBestSeller = async (item: AdminMenuItem, direction: -1 | 1) => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setGlobalError(MENU_COPY.offlineRequired[lang]);
      return;
    }
    const idx = bestSellersSorted.findIndex((i) => i.id === item.id);
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= bestSellersSorted.length) return;

    const current = bestSellersSorted[idx];
    const target = bestSellersSorted[swapIdx];
    const currentOrder = idx + 1;
    const targetOrder = swapIdx + 1;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const client = supabase as any;
    await Promise.all([
      client
        .from('menu_items')
        .update({ best_seller_order: targetOrder })
        .eq('id', current.id),
      client
        .from('menu_items')
        .update({ best_seller_order: currentOrder })
        .eq('id', target.id),
    ]);

    setItems((prev) =>
      prev.map((i) => {
        if (i.id === current.id) return { ...i, best_seller_order: targetOrder };
        if (i.id === target.id) return { ...i, best_seller_order: currentOrder };
        return i;
      })
    );
  };

  // Open Item Modal (New or Edit)
  const openNewItemModal = () => {
    setEditingItem(null);
    setFormCategoryId(
      activeCategoryId !== 'all'
        ? activeCategoryId
        : (categories[0]?.id ?? '')
    );
    setFormNameFr('');
    setFormNameAr('');
    setFormPricingMode('single');
    setFormPrice('0');
    setFormSizes([
      { label: 'M', price: '550' },
      { label: 'L', price: '750' },
      { label: 'XL', price: '950' },
    ]);
    setFormImageUrl(null);
    setFormOriginalImageUrl(null);
    setUploadStats(null);
    setFormAvailable(true);
    setFormBestSeller(false);
    setFormChefChoice(false);
    setFormRole('main');
    setFormSortOrder(String(items.length + 1));
    setItemModalError(null);
    setIsItemModalOpen(true);
  };

  const openEditItemModal = (item: AdminMenuItem) => {
    setEditingItem(item);
    setFormCategoryId(item.category_id ?? categories[0]?.id ?? '');
    setFormNameFr(item.name_fr);
    setFormNameAr(item.name_ar);
    const hasSizes = Array.isArray(item.sizes) && item.sizes.length > 0;
    setFormPricingMode(hasSizes ? 'sizes' : 'single');
    setFormPrice(String(Math.round(Number(item.price))));
    setFormSizes(
      hasSizes && item.sizes
        ? item.sizes.map((s) => ({ label: s.label, price: String(s.price) }))
        : [
            { label: 'M', price: '550' },
            { label: 'L', price: '750' },
            { label: 'XL', price: '950' },
          ]
    );
    setFormImageUrl(item.image_url);
    setFormOriginalImageUrl(item.image_url);
    setUploadStats(null);
    setFormAvailable(item.is_available);
    setFormBestSeller(item.is_best_seller);
    setFormChefChoice(item.is_chef_choice);
    setFormRole(
      item.is_side ? 'side' : item.is_supplement ? 'extra' : 'main'
    );
    setFormSortOrder(String(item.sort_order ?? 0));
    setItemModalError(null);
    setIsItemModalOpen(true);
  };

  const handleImageFile = async (file: File) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setItemModalError(MENU_COPY.offlineRequired[lang]);
      return;
    }
    setIsUploadingImage(true);
    setItemModalError(null);
    try {
      const previousTempUrl =
        formImageUrl && formImageUrl !== formOriginalImageUrl
          ? formImageUrl
          : null;

      const res = await uploadMenuImage(file);
      setFormImageUrl(res.publicUrl);
      setUploadStats(
        `${formatKb(res.originalSizeKb)} → ${res.compressedSizeKb} KB WebP`
      );

      if (previousTempUrl) {
        await deleteMenuImageIfOwned(previousTempUrl).catch(() => {});
      }
    } catch (err) {
      setItemModalError(
        err instanceof Error ? err.message : 'Erreur upload image.'
      );
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleRemoveImage = () => {
    setFormImageUrl(null);
    setUploadStats(null);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setItemModalError(MENU_COPY.offlineRequired[lang]);
      return;
    }

    if (!formCategoryId || !formNameFr.trim() || !formNameAr.trim()) {
      setItemModalError(MENU_COPY.requiredFields[lang]);
      return;
    }

    const cleanNameFr = sanitizeText(formNameFr, 120);
    const cleanNameAr = sanitizeText(formNameAr, 120);
    if (!cleanNameFr || !cleanNameAr) {
      setItemModalError(MENU_COPY.requiredFields[lang]);
      return;
    }

    const clampPrice = (val: unknown) => {
      const n = Math.round(Number(val) || 0);
      return Math.min(1000000, Math.max(0, Number.isFinite(n) ? n : 0));
    };

    const parsedSizes =
      formPricingMode === 'sizes'
        ? formSizes
            .filter((s) => s.price.trim() !== '')
            .map((s) => ({
              label: s.label,
              price: clampPrice(s.price),
            }))
        : null;

    const computedBasePrice =
      formPricingMode === 'sizes' && parsedSizes && parsedSizes.length > 0
        ? parsedSizes[0].price
        : clampPrice(formPrice);

    setIsSavingItem(true);
    setItemModalError(null);

    const payload = {
      category_id: formCategoryId,
      name_fr: cleanNameFr,
      name_ar: cleanNameAr,
      price: computedBasePrice,
      sizes: parsedSizes && parsedSizes.length > 0 ? parsedSizes : null,
      image_url: formImageUrl,
      is_available: formAvailable,
      is_best_seller: formBestSeller,
      best_seller_order: formBestSeller
        ? (editingItem?.best_seller_order ?? bestSellersSorted.length + 1)
        : 0,
      is_chef_choice: formChefChoice,
      is_supplement: formRole === 'extra',
      is_side: formRole === 'side',
      sort_order: Math.max(0, Math.round(Number(formSortOrder) || 0)),
    };

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const client = supabase as any;

      if (editingItem) {
        const { error } = await client
          .from('menu_items')
          .update(payload)
          .eq('id', editingItem.id);
        if (error) {
          setItemModalError(
            mapSafeErrorMessage(error, 'Erreur lors de la mise à jour.')
          );
          return;
        }
      } else {
        const { error } = await client.from('menu_items').insert(payload);
        if (error) {
          setItemModalError(
            mapSafeErrorMessage(error, 'Erreur lors de la création.')
          );
          return;
        }
      }

      // Clean up old Storage image if replaced or removed
      if (formOriginalImageUrl && formOriginalImageUrl !== formImageUrl) {
        await deleteMenuImageIfOwned(formOriginalImageUrl).catch(() => {});
      }

      setIsItemModalOpen(false);
    } catch (err) {
      setItemModalError(
        mapSafeErrorMessage(err, 'Erreur lors de l’enregistrement.')
      );
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!supabase || !deleteTarget) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setGlobalError(MENU_COPY.offlineRequired[lang]);
      setDeleteTarget(null);
      return;
    }
    setIsDeletingItem(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase as any)
        .from('menu_items')
        .delete()
        .eq('id', deleteTarget.id);

      if (error) {
        setGlobalError(
          mapSafeErrorMessage(error, 'Impossible de supprimer ce plat.')
        );
      } else {
        if (deleteTarget.image_url) {
          await deleteMenuImageIfOwned(deleteTarget.image_url).catch(() => {});
        }
        setItems((prev) => prev.filter((i) => i.id !== deleteTarget.id));
        setDeleteTarget(null);
      }
    } finally {
      setIsDeletingItem(false);
    }
  };

  // Category CRUD
  const openCategoryManager = () => {
    setEditingCategory(null);
    setCatSlug('');
    setCatNameFr('');
    setCatNameAr('');
    setCatSortOrder(String(categories.length + 1));
    setCatError(null);
    setIsCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCatError(MENU_COPY.offlineRequired[lang]);
      return;
    }
    const normalizedSlug = catSlug.trim().toLowerCase().replace(/\s+/g, '-');
    const cleanCatFr = sanitizeText(catNameFr, 80);
    const cleanCatAr = sanitizeText(catNameAr, 80);

    if (!normalizedSlug || !cleanCatFr || !cleanCatAr) return;
    if (!isSafeCategorySlug(normalizedSlug)) {
      setCatError('Slug invalide (lettres minuscules, chiffres et tirets uniquement).');
      return;
    }

    setIsSavingCat(true);
    setCatError(null);

    const payload = {
      slug: normalizedSlug,
      name_fr: cleanCatFr,
      name_ar: cleanCatAr,
      sort_order: Math.max(0, Math.round(Number(catSortOrder) || 0)),
    };

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const client = supabase as any;
      if (editingCategory) {
        const { error } = await client
          .from('categories')
          .update(payload)
          .eq('id', editingCategory.id);
        if (error) {
          setCatError(
            mapSafeErrorMessage(error, 'Impossible de mettre à jour la catégorie.')
          );
          return;
        }
      } else {
        const { error } = await client.from('categories').insert(payload);
        if (error) {
          setCatError(
            mapSafeErrorMessage(error, 'Impossible d’ajouter la catégorie.')
          );
          return;
        }
      }

      setEditingCategory(null);
      setCatSlug('');
      setCatNameFr('');
      setCatNameAr('');
      setCatSortOrder(String(categories.length + 2));
    } finally {
      setIsSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: AdminCategory) => {
    if (!supabase) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCatError(MENU_COPY.offlineRequired[lang]);
      return;
    }
    const hasItems = items.some((i) => i.category_id === cat.id);
    if (hasItems) {
      setCatError(MENU_COPY.categoryHasItems[lang]);
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('categories')
      .delete()
      .eq('id', cat.id);

    if (error) {
      setCatError(
        mapSafeErrorMessage(error, 'Impossible de supprimer la catégorie.')
      );
    } else {
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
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
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#666663]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={MENU_COPY.searchPlaceholder[lang]}
            className="w-full rounded-full border border-[#EBEBE8] bg-white py-2 ps-10 pe-4 text-xs text-[#111111] focus:border-[#111111] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCategoryManager}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EBEBE8] bg-white px-4 py-2 text-xs font-bold text-[#111111] hover:border-[#111111]/30"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>{MENU_COPY.manageCategories[lang]}</span>
          </button>

          <button
            type="button"
            onClick={openNewItemModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-4 py-2 text-xs font-bold text-white transition-transform hover:bg-[#111111]/90 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{MENU_COPY.addItem[lang]}</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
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
          {MENU_COPY.all[lang]} ({items.length})
        </button>
        {categories.map((cat) => (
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

      {globalError && (
        <div className="rounded-xl border border-[#D92323]/25 bg-[#D92323]/5 px-4 py-2.5 text-xs font-semibold text-[#D92323]">
          {globalError}
        </div>
      )}

      {/* Compact Best Sellers Order Strip */}
      {bestSellersSorted.length > 0 && (
        <div className="rounded-2xl border border-[#EBEBE8] bg-white p-3.5">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#111111]">
            <Star className="h-3.5 w-3.5 fill-[#D92323] text-[#D92323]" />
            <span>{MENU_COPY.bestSeller[lang]}</span>
          </p>
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            {bestSellersSorted.map((bs, idx) => (
              <div
                key={bs.id}
                className="flex shrink-0 items-center gap-2 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] py-1 ps-3 pe-1.5 text-xs font-bold text-[#111111]"
              >
                <span className="text-[10px] font-extrabold text-[#D92323]">
                  #{idx + 1}
                </span>
                <span>{lang === 'ar' ? bs.name_ar : bs.name_fr}</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void moveBestSeller(bs, -1)}
                    aria-label="Move up"
                    className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#111111] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === bestSellersSorted.length - 1}
                    onClick={() => void moveBestSeller(bs, 1)}
                    aria-label="Move down"
                    className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#111111] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-[#EBEBE8] bg-white p-12 text-center text-sm text-[#666663]">
          {MENU_COPY.emptyList[lang]}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const priceSummary =
              item.sizes && item.sizes.length > 0
                ? item.sizes.map((s) => `${s.label}:${s.price}`).join(' · ') +
                  ' DA'
                : `${item.price} DA`;

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-3.5 shadow-[0_1px_4px_rgba(17,17,17,0.03)] sm:flex-row sm:items-center ${
                  item.is_available
                    ? 'border-[#EBEBE8]'
                    : 'border-[#EBEBE8] opacity-65'
                }`}
              >
                {/* Left: Thumbnail + Names + Price */}
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#F7F7F5]">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name_fr}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-[#666663]">
                        Gracias
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-display text-sm font-extrabold text-[#111111]">
                        {item.name_fr}
                      </p>
                      <span
                        dir="rtl"
                        className="truncate text-xs font-semibold text-[#666663]"
                      >
                        {item.name_ar}
                      </span>
                      {item.is_chef_choice && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#D92323]/20 px-2 py-0.5 text-[10px] font-bold text-[#D92323]">
                          <ChefHat className="h-2.5 w-2.5" />
                          {MENU_COPY.chefChoice[lang]}
                        </span>
                      )}
                      {item.is_supplement && !item.is_side && (
                        <span className="rounded-full bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-bold text-[#555555]">
                          {MENU_COPY.badgeExtra[lang]}
                        </span>
                      )}
                      {item.is_side && (
                        <span className="rounded-full border border-[#111111]/15 bg-[#F7F7F5] px-2 py-0.5 text-[10px] font-bold text-[#111111]">
                          {MENU_COPY.badgeSide[lang]}
                        </span>
                      )}
                    </div>

                    <span className="mt-1 inline-flex rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {priceSummary}
                    </span>
                  </div>
                </div>

                {/* Right: Availability Toggle + Best Seller Star + Edit + Delete */}
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => void toggleBestSeller(item)}
                    title={MENU_COPY.bestSeller[lang]}
                    aria-label={MENU_COPY.bestSeller[lang]}
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      item.is_best_seller
                        ? 'border-[#D92323]/30 bg-[#D92323]/10 text-[#D92323]'
                        : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#666663] hover:text-[#111111]'
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${item.is_best_seller ? 'fill-[#D92323]' : ''}`}
                    />
                  </button>

                  {/* Availability Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.is_available}
                    onClick={() => void toggleAvailability(item)}
                    className="inline-flex items-center gap-2 rounded-full border border-[#EBEBE8] bg-[#F7F7F5] py-1 ps-2.5 pe-1.5 text-[11px] font-bold text-[#111111]"
                  >
                    <span>
                      {item.is_available
                        ? MENU_COPY.available[lang]
                        : MENU_COPY.unavailable[lang]}
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        item.is_available ? 'bg-[#111111]' : 'bg-[#D92323]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                          item.is_available
                            ? 'translate-x-4.5 rtl:-translate-x-4.5'
                            : 'translate-x-1 rtl:-translate-x-1'
                        }`}
                      />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditItemModal(item)}
                    aria-label="Edit item"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EBEBE8] bg-white text-[#111111] hover:border-[#111111]/30"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label="Delete item"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EBEBE8] bg-white text-[#D92323] hover:border-[#D92323]/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {isItemModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#111111]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsItemModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-[#EBEBE8] bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-center justify-between border-b border-[#EBEBE8] pb-3">
              <h2 className="font-display text-lg font-extrabold text-[#111111]">
                {editingItem
                  ? MENU_COPY.editItemTitle[lang]
                  : MENU_COPY.newItemTitle[lang]}
              </h2>
              <button
                type="button"
                onClick={() => setIsItemModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F7F5] text-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveItem}
              className="mt-4 max-h-[75vh] space-y-4 overflow-y-auto pe-1"
            >
              {/* WebP Drag/Drop Image Uploader */}
              <div>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleImageFile(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-[#EBEBE8] bg-[#F7F7F5] p-3.5 transition-colors hover:border-[#111111]/40"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-white">
                    {isUploadingImage ? (
                      <div className="flex h-full w-full items-center justify-center">
                        <Loader2 className="h-5 w-5 animate-spin text-[#111111]" />
                      </div>
                    ) : formImageUrl ? (
                      <img
                        src={formImageUrl}
                        alt="Preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#666663]">
                        <ImagePlus className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#111111]">
                      {formImageUrl
                        ? MENU_COPY.changeImage[lang]
                        : MENU_COPY.uploadHint[lang]}
                    </p>
                    {uploadStats && (
                      <span className="mt-1 inline-block rounded-full bg-[#111111] px-2.5 py-0.5 text-[10px] font-bold text-white">
                        {uploadStats}
                      </span>
                    )}
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImageFile(f);
                    e.target.value = '';
                  }}
                />

                {formImageUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="mt-1.5 text-[11px] font-bold text-[#D92323] hover:underline"
                  >
                    {MENU_COPY.removeImage[lang]}
                  </button>
                )}
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                  {MENU_COPY.categoryLabel[lang]}
                </label>
                <select
                  value={formCategoryId}
                  onChange={(e) => setFormCategoryId(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2.5 text-sm font-medium text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name_fr} / {cat.name_ar}
                    </option>
                  ))}
                </select>
              </div>

              {/* Names FR / AR */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                    {MENU_COPY.nameFrLabel[lang]}
                  </label>
                  <input
                    type="text"
                    required
                    value={formNameFr}
                    onChange={(e) => setFormNameFr(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                    {MENU_COPY.nameArLabel[lang]}
                  </label>
                  <input
                    type="text"
                    required
                    dir="rtl"
                    value={formNameAr}
                    onChange={(e) => setFormNameAr(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Pricing Mode */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">
                  {MENU_COPY.pricingModeLabel[lang]}
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-[#F7F7F5] p-1">
                  <button
                    type="button"
                    onClick={() => setFormPricingMode('single')}
                    className={`rounded-lg py-1.5 text-xs font-bold ${
                      formPricingMode === 'single'
                        ? 'bg-[#111111] text-white'
                        : 'text-[#666663]'
                    }`}
                  >
                    {MENU_COPY.singlePriceMode[lang]}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormPricingMode('sizes')}
                    className={`rounded-lg py-1.5 text-xs font-bold ${
                      formPricingMode === 'sizes'
                        ? 'bg-[#111111] text-white'
                        : 'text-[#666663]'
                    }`}
                  >
                    {MENU_COPY.multiSizeMode[lang]}
                  </button>
                </div>

                {formPricingMode === 'single' ? (
                  <div className="mt-2.5">
                    <label className="block text-xs font-bold text-[#666663]">
                      {MENU_COPY.priceDaLabel[lang]}
                    </label>
                    <input
                      type="number"
                      min={0}
                      dir="ltr"
                      value={formPrice}
                      onChange={(e) => setFormPrice(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-sm font-bold text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {formSizes.map((sz, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          value={sz.label}
                          onChange={(e) =>
                            setFormSizes((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? { ...row, label: e.target.value as SizeLabel }
                                  : row
                              )
                            )
                          }
                          className="w-20 rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-2.5 py-2 text-xs font-bold text-[#111111]"
                        >
                          <option value="M">M</option>
                          <option value="L">L</option>
                          <option value="XL">XL</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          dir="ltr"
                          value={sz.price}
                          onChange={(e) =>
                            setFormSizes((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? { ...row, price: e.target.value }
                                  : row
                              )
                            )
                          }
                          className="flex-1 rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs font-bold text-[#111111]"
                        />
                        {formSizes.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setFormSizes((prev) =>
                                prev.filter((_, rIdx) => rIdx !== idx)
                              )
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F7F5] text-[#D92323]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {formSizes.length < 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormSizes((prev) => [
                            ...prev,
                            { label: 'XL', price: '950' },
                          ])
                        }
                        className="text-xs font-bold text-[#111111] underline"
                      >
                        + {MENU_COPY.addSize[lang]}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Item Role Segmented Selector */}
              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                  {MENU_COPY.itemRoleLabel[lang]}
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      { id: 'main', label: MENU_COPY.roleMain[lang] },
                      { id: 'extra', label: MENU_COPY.roleExtra[lang] },
                      { id: 'side', label: MENU_COPY.roleSide[lang] },
                    ] as const
                  ).map((roleOption) => (
                    <button
                      key={roleOption.id}
                      type="button"
                      onClick={() => {
                        setFormRole(roleOption.id);
                        if (roleOption.id === 'side' && !editingItem) {
                          const supCat = categories.find(
                            (c) => c.slug === 'supplements'
                          );
                          if (supCat) setFormCategoryId(supCat.id);
                        }
                      }}
                      className={`rounded-xl border px-3 py-2 text-start text-xs font-bold transition-colors ${
                        formRole === roleOption.id
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#111111]'
                      }`}
                    >
                      {roleOption.label}
                    </button>
                  ))}
                </div>
                {formRole === 'side' && (
                  <p className="text-[11px] font-medium text-[#666663]">
                    {MENU_COPY.sideCategoryHint[lang]}
                  </p>
                )}
              </div>

              {/* Toggles & Sort Order */}
              <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
                {[
                  {
                    label: MENU_COPY.available[lang],
                    value: formAvailable,
                    setter: setFormAvailable,
                  },
                  {
                    label: MENU_COPY.bestSeller[lang],
                    value: formBestSeller,
                    setter: setFormBestSeller,
                  },
                  {
                    label: MENU_COPY.chefChoice[lang],
                    value: formChefChoice,
                    setter: setFormChefChoice,
                  },
                ].map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => t.setter(!t.value)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      t.value
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#EBEBE8] bg-[#F7F7F5] text-[#111111]'
                    }`}
                  >
                    <span>{t.label}</span>
                    <span>{t.value ? 'ON' : 'OFF'}</span>
                  </button>
                ))}
              </div>

              <div className="max-w-[160px]">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#111111]">
                  {MENU_COPY.sortOrderLabel[lang]}
                </label>
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={formSortOrder}
                  onChange={(e) => setFormSortOrder(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-sm font-bold text-[#111111]"
                />
              </div>

              {itemModalError && (
                <div className="rounded-xl bg-[#D92323]/5 px-3 py-2 text-xs font-semibold text-[#D92323]">
                  {itemModalError}
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  className="flex-1 rounded-full border border-[#EBEBE8] py-2.5 text-xs font-bold text-[#111111]"
                >
                  {MENU_COPY.cancel[lang]}
                </button>
                <button
                  type="submit"
                  disabled={isSavingItem || isUploadingImage}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#111111] py-2.5 text-xs font-bold text-white disabled:opacity-60"
                >
                  {isSavingItem && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {isSavingItem
                      ? MENU_COPY.saving[lang]
                      : MENU_COPY.save[lang]}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111111]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-[#EBEBE8] bg-white p-5 shadow-2xl"
          >
            <h3 className="font-display text-base font-extrabold text-[#111111]">
              {MENU_COPY.deleteConfirmTitle[lang]}
            </h3>
            <p className="mt-1.5 text-xs text-[#666663]">
              {MENU_COPY.deleteConfirmBody[lang]} ({deleteTarget.name_fr})
            </p>
            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-full border border-[#EBEBE8] py-2.5 text-xs font-bold text-[#111111]"
              >
                {MENU_COPY.cancel[lang]}
              </button>
              <button
                type="button"
                disabled={isDeletingItem}
                onClick={() => void handleConfirmDeleteItem()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#D92323] py-2.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {isDeletingItem && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>{MENU_COPY.deleteBtn[lang]}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Category Manager Modal */}
      {isCatModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#111111]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsCatModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-[#EBEBE8] bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EBEBE8] pb-3">
              <h3 className="font-display text-base font-extrabold text-[#111111]">
                {MENU_COPY.categoriesTitle[lang]}
              </h3>
              <button
                type="button"
                onClick={() => setIsCatModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F7F7F5] text-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Existing Categories */}
            <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-[#111111]">
                      {cat.name_fr}
                    </span>{' '}
                    <span className="text-[#666663]">· {cat.name_ar}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCategory(cat);
                        setCatSlug(cat.slug);
                        setCatNameFr(cat.name_fr);
                        setCatNameAr(cat.name_ar);
                        setCatSortOrder(String(cat.sort_order));
                        setCatError(null);
                      }}
                      className="rounded-full bg-white p-1.5 text-[#111111]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCategory(cat)}
                      className="rounded-full bg-white p-1.5 text-[#D92323]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSaveCategory} className="mt-4 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder={MENU_COPY.slugLabel[lang]}
                  className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111]"
                />
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={catSortOrder}
                  onChange={(e) => setCatSortOrder(e.target.value)}
                  placeholder={MENU_COPY.sortOrderLabel[lang]}
                  className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={catNameFr}
                  onChange={(e) => setCatNameFr(e.target.value)}
                  placeholder={MENU_COPY.nameFrLabel[lang]}
                  className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111]"
                />
                <input
                  type="text"
                  required
                  dir="rtl"
                  value={catNameAr}
                  onChange={(e) => setCatNameAr(e.target.value)}
                  placeholder={MENU_COPY.nameArLabel[lang]}
                  className="rounded-xl border border-[#EBEBE8] bg-[#F7F7F5] px-3 py-2 text-xs text-[#111111]"
                />
              </div>

              {catError && (
                <p className="rounded-xl bg-[#D92323]/5 px-3 py-2 text-xs font-semibold text-[#D92323]">
                  {catError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSavingCat}
                className="w-full rounded-full bg-[#111111] py-2.5 text-xs font-bold text-white disabled:opacity-60"
              >
                {editingCategory
                  ? MENU_COPY.updateCategoryBtn[lang]
                  : MENU_COPY.addCategoryBtn[lang]}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
