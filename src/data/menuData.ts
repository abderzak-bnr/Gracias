export type Language = 'fr' | 'ar';

export interface LocalizedText {
  fr: string;
  ar: string;
}

export interface SupplementOption {
  id: string;
  name: LocalizedText;
  price: number;
  image?: string;
  sortOrder?: number;
  isAvailable?: boolean;
}

export interface SizeOption {
  label: 'M' | 'L' | 'XL';
  price: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  price: number;
  sizes?: SizeOption[];
  /**
   * Replace with local .webp/.png paths in /public/images/
   * e.g. '/images/smash-gracias.webp'
   */
  image: string;
  isAvailable?: boolean;
  isSide?: boolean;
  hideSupplements?: boolean;
  isChefChoice?: boolean;
  chefNote?: LocalizedText;
  isSpicy?: boolean;
  supplements?: SupplementOption[];
}

export function isDrinkOrDessertCategory(text?: string | null): boolean {
  if (!text) return false;
  const normalized = text.trim().toLowerCase();
  return (
    normalized.includes('boisson') ||
    normalized.includes('drink') ||
    normalized.includes('dessert') ||
    normalized.includes('suppl') ||
    normalized.includes('مشروب') ||
    normalized.includes('تحلي') ||
    normalized.includes('حلويات') ||
    normalized.includes('إضافات')
  );
}

export function isMainDishCategory(
  ...labels: Array<string | null | undefined>
): boolean {
  const combined = labels
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim().toLowerCase())
    .join(' ');
  if (!combined) return false;
  if (isDrinkOrDessertCategory(combined)) return false;
  return (
    combined.includes('burger') ||
    combined.includes('sandwich') ||
    combined.includes('taco') ||
    combined.includes('poutine') ||
    combined.includes('salad') ||
    combined.includes('برجر') ||
    combined.includes('برغر') ||
    combined.includes('ساندوي') ||
    combined.includes('سندوي') ||
    combined.includes('تاكو') ||
    combined.includes('بوتين') ||
    combined.includes('سلط')
  );
}

export interface MenuCategory {
  id: string;
  name: LocalizedText;
  subtitle: LocalizedText;
}

export const RESTAURANT_INFO = {
  name: 'Gracias',
  currency: { fr: 'DA', ar: 'د.ج' } as LocalizedText,
  tagline: {
    fr: 'Tacos, burgers smashés & grillades minute.',
    ar: 'تاكوس، برغر سماش ومشويات طازجة.',
  } as LocalizedText,
  statusOpen: {
    fr: 'Ouvert',
    ar: 'مفتوح',
  } as LocalizedText,
  statusClosed: {
    fr: 'Fermé',
    ar: 'مغلق',
  } as LocalizedText,
  hours: {
    fr: '11:30 – 01:00',
    ar: '11:30 – 01:00',
  } as LocalizedText,
  address: {
    fr: 'Takbou / Medea',
    ar: 'تاكبو / المدية',
  } as LocalizedText,
  phone: '0560687462',
  phoneDisplay: '0560 68 74 62',
};

export const UI_COPY = {
  searchPlaceholder: {
    fr: 'Rechercher un burger, une poutine...',
    ar: 'ابحث عن برجر، بوتين، مشروب...',
  },
  tableBadge: {
    fr: 'Table',
    ar: 'طاولة',
  },
  chefChoiceBadge: {
    fr: 'Choix du Chef',
    ar: 'اقتراح الشيف',
  },
  chefChoiceDefaultNote: {
    fr: 'Recette phare plébiscitée pour son équilibre et sa générosité.',
    ar: 'وصفة الشيف المختارة لنكهتها المتوازنة ومكوناتها الطازجة.',
  },
  bestSellersStripTitle: {
    fr: 'Les plus demandés',
    ar: 'الأكثر طلباً',
  },
  spicyBadge: {
    fr: 'Épicé',
    ar: 'حار',
  },
  soldOutBadge: {
    fr: 'Épuisé',
    ar: 'نفد اليوم',
  },
  supplementsTitle: {
    fr: 'Un extra dedans ?',
    ar: 'إضافة داخل الوجبة؟',
  },
  sidesTitle: {
    fr: 'Un accompagnement ?',
    ar: 'مرافق خارجي؟',
  },
  sizeTitle: {
    fr: 'Taille',
    ar: 'الحجم',
  },
  addNoteToggle: {
    fr: '+ Note cuisine',
    ar: '+ ملاحظة للمطبخ',
  },
  noteLabel: {
    fr: 'Note pour la cuisine (ex. sans oignons)',
    ar: 'ملاحظة للمطبخ (مثال: بدون بصل)',
  },
  addToOrder: {
    fr: 'Ajouter au panier',
    ar: 'إضافة للسلة',
  },
  viewOrder: {
    fr: 'Voir ma commande',
    ar: 'عرض طلبي',
  },
  orderTitle: {
    fr: 'Votre commande',
    ar: 'ملخص طلبك',
  },
  orderSubtitle: {
    fr: 'Présentez cet écran au comptoir ou à votre serveur.',
    ar: 'قدّم هذه الشاشة للنادل أو عند صندوق الدفع.',
  },
  emptyOrder: {
    fr: 'Votre sélection est vide.',
    ar: 'قائمة طلبك فارغة حالياً.',
  },
  clearOrder: {
    fr: 'Vider',
    ar: 'مسح الكل',
  },
  totalLabel: {
    fr: 'Total estimé',
    ar: 'المجموع التقديري',
  },
  confirmOrder: {
    fr: 'Valider pour le comptoir',
    ar: 'تأكيد الطلب للتحضير',
  },
  orderConfirmedTitle: {
    fr: 'Sélection prête !',
    ar: 'طلبك جاهز للعرض!',
  },
  orderConfirmedText: {
    fr: 'Présentez cet écran au comptoir pour lancer la préparation.',
    ar: 'أظهر هذه الشاشة عند الصندوق لبدء تحضير طلبك.',
  },
  noResults: {
    fr: 'Aucun plat trouvé pour cette recherche.',
    ar: 'لم يتم العثور على أي طبق مطابق لبحثك.',
  },
  resetSearch: {
    fr: 'Réinitialiser',
    ar: 'إعادة ضبط',
  },
  itemsCount: {
    fr: 'articles',
    ar: 'أصناف',
  },
} as const;

export const COMMON_SUPPLEMENTS: Record<string, SupplementOption> = {
  extraPatty: {
    id: 'sup-patty',
    name: { fr: 'Steak Smashé +90g', ar: 'شريحة لحم سماش إضافية' },
    price: 20,
  },
  extraCheddar: {
    id: 'sup-cheddar',
    name: { fr: 'Double Cheddar Affiné', ar: 'جبنة شيدر مضاعفة' },
    price: 8,
  },
  beefBacon: {
    id: 'sup-bacon',
    name: { fr: 'Bacon de Bœuf Croustillant', ar: 'بيكون بقري مقرمش' },
    price: 12,
  },
  truffleMayo: {
    id: 'sup-truffle',
    name: { fr: 'Sauce Truffe Noire', ar: 'صلصة الكمأة السوداء' },
    price: 10,
  },
  jalapenos: {
    id: 'sup-jalapeno',
    name: { fr: 'Jalapeños Frais', ar: 'فلفل هالبينو طازج' },
    price: 5,
  },
  extraCheeseCurds: {
    id: 'sup-curds',
    name: { fr: 'Extra Fromage en Grains', ar: 'جبنة كيردز إضافية' },
    price: 15,
  },
};

export const CATEGORIES: MenuCategory[] = [
  {
    id: 'tacos',
    name: { fr: 'Tacos', ar: 'تاكوس' },
    subtitle: {
      fr: 'Galette grillée, frites maison & sauce fromagère onctueuse.',
      ar: 'تورتيلا مشوية، بطاطس منزلية وصلصة الجبن الكريمية.',
    },
  },
  {
    id: 'burgers',
    name: { fr: 'Burgers', ar: 'البرجر' },
    subtitle: {
      fr: 'Pain brioché toasté & viande fraîche smashée à la minute.',
      ar: 'خبز بريوش محمص ولحم طازج محضر بطريقة السماش.',
    },
  },
  {
    id: 'sandwiches',
    name: { fr: 'Sandwiches', ar: 'السندويشات' },
    subtitle: {
      fr: 'Recettes généreuses servies chaudes sur pain artisanal.',
      ar: 'وصفات غنية تقدم ساخنة في خبز محضر يدوياً.',
    },
  },
  {
    id: 'poutines',
    name: { fr: 'Poutines', ar: 'البوتين' },
    subtitle: {
      fr: 'Frites maison double cuisson, sauce brune & fromage fondant.',
      ar: 'بطاطس منزلية مقلية مرتين مع صلصة غنية وجبنة ذائبة.',
    },
  },
  {
    id: 'salads',
    name: { fr: 'Salades', ar: 'السلطات' },
    subtitle: {
      fr: 'Croquantes, équilibrées et assaisonnées minute.',
      ar: 'سلطات طازجة ومتوازنة بتتبيلات منزلية.',
    },
  },
  {
    id: 'desserts',
    name: { fr: 'Desserts', ar: 'الحلويات' },
    subtitle: {
      fr: 'Douceurs préparées chaque matin dans notre cuisine.',
      ar: 'حلويات طازجة تحضر يومياً في مطبخنا.',
    },
  },
  {
    id: 'drinks',
    name: { fr: 'Boissons', ar: 'المشروبات' },
    subtitle: {
      fr: 'Citronnades pressées, thés glacés & milkshakes onctueux.',
      ar: 'عصائر ليمون طازجة، شاي مثلج وميلك شيك كريمي.',
    },
  },
];

export const BEST_SELLER_STRIP_IDS = [
  'le-dz-burger',
  'le-mixte-burger',
  'le-mixte-poutine',
  'mojito',
] as const;

export const MENU_ITEMS: MenuItem[] = [
  // TACOS
  {
    id: 'tacos-poulet',
    categoryId: 'tacos',
    name: { fr: 'Tacos Poulet', ar: 'تاكوس دجاج' },
    description: {
      fr: 'Émincé de poulet mariné, frites maison & sauce fromagère crémeuse en galette grillée.',
      ar: 'شرائح دجاج متبل، بطاطس منزلية وصلصة الجبن الكريمية في خبز تورتيلا مشوي.',
    },
    price: 550,
    sizes: [
      { label: 'M', price: 550 },
      { label: 'L', price: 750 },
      { label: 'XL', price: 950 },
    ],
    image: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
      COMMON_SUPPLEMENTS.truffleMayo,
    ],
  },
  {
    id: 'tacos-viande',
    categoryId: 'tacos',
    name: { fr: 'Tacos Viande', ar: 'تاكوس لحم' },
    description: {
      fr: 'Viande hachée assaisonnée à la plancha, frites maison & sauce fromagère fondante.',
      ar: 'لحم مفروم متبل مشوي، بطاطس منزلية وصلصة الجبن الذائبة.',
    },
    price: 600,
    sizes: [
      { label: 'M', price: 600 },
      { label: 'L', price: 800 },
      { label: 'XL', price: 1000 },
    ],
    image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
      COMMON_SUPPLEMENTS.truffleMayo,
    ],
  },
  {
    id: 'tacos-crispy',
    categoryId: 'tacos',
    name: { fr: 'Tacos Crispy', ar: 'تاكوس كريسبي' },
    description: {
      fr: 'Tenders de poulet croustillants, frites maison & sauce fromagère onctueuse.',
      ar: 'قطع دجاج تندر مقرمشة، بطاطس منزلية وصلصة الجبن الكريمية.',
    },
    price: 600,
    sizes: [
      { label: 'M', price: 600 },
      { label: 'L', price: 800 },
      { label: 'XL', price: 1050 },
    ],
    image: 'https://images.unsplash.com/photo-1619740455993-9e612b1af08a?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },
  {
    id: 'tacos-mixte',
    categoryId: 'tacos',
    name: { fr: 'Tacos Mixte', ar: 'تاكوس ميكست' },
    description: {
      fr: 'Duo poulet mariné & viande hachée, frites maison & double sauce fromagère.',
      ar: 'مزيج الدجاج المتبل واللحم المفروم، بطاطس منزلية وصلصة الجبن المضاعفة.',
    },
    price: 650,
    sizes: [
      { label: 'M', price: 650 },
      { label: 'L', price: 850 },
      { label: 'XL', price: 1100 },
    ],
    image: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
      COMMON_SUPPLEMENTS.truffleMayo,
    ],
  },
  {
    id: 'tacos-merguez',
    categoryId: 'tacos',
    name: { fr: 'Tacos Merguez', ar: 'تاكوس مرقاز' },
    description: {
      fr: 'Merguez grillées, frites maison, sauce algérienne & sauce fromagère crémeuse.',
      ar: 'مرقاز مشوي، بطاطس منزلية، صلصة جزائرية وصلصة الجبن الكريمية.',
    },
    price: 600,
    sizes: [
      { label: 'M', price: 600 },
      { label: 'L', price: 800 },
      { label: 'XL', price: 1000 },
    ],
    image: 'https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=800&q=80',
    isSpicy: true,
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },

  // BURGERS
  {
    id: 'le-big-burger',
    categoryId: 'burgers',
    name: { fr: 'Le Big', ar: 'لو بيغ' },
    description: {
      fr: 'Triple steak smashé, double cheddar affiné, salade iceberg, pickles & sauce secrète Gracias.',
      ar: 'ثلاث شرائح لحم سماش، دبل شيدر معتق، خس آيسبيرغ، مخلل وصلصة غراسياس السرية.',
    },
    price: 92,
    image: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?auto=format&fit=crop&w=800&q=80',
    isChefChoice: true,
    chefNote: {
      fr: 'Recommandé par le chef : triple smash croustillant et sauce maison.',
      ar: 'اختيار الشيف: ثلاث شرائح سماش مقرمشة مع صلصتنا الخاصة.',
    },
    supplements: [
      COMMON_SUPPLEMENTS.extraPatty,
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.beefBacon,
    ],
  },
  {
    id: 'le-dz-burger',
    categoryId: 'burgers',
    name: { fr: 'Le DZ', ar: 'لو دي زاد' },
    description: {
      fr: 'Steak smashé, merguez grillée, cheddar fondant, oignons caramélisés & sauce algérienne maison.',
      ar: 'لحم سماش، مرقاز مشوي، شيدر ذائب، بصل مكرمل وصلصة جزائرية منزلية.',
    },
    price: 78,
    image: 'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?auto=format&fit=crop&w=800&q=80',
    isSpicy: true,
    supplements: [
      COMMON_SUPPLEMENTS.extraPatty,
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },
  {
    id: 'le-mixte-burger',
    categoryId: 'burgers',
    name: { fr: 'Le Mixte', ar: 'لو ميكست' },
    description: {
      fr: 'Steak smashé & filet de poulet croustillant, double cheddar, pickles & sauce signature Gracias.',
      ar: 'لحم سماش وفيليه دجاج مقرمش، دبل شيدر، مخلل وصلصة غراسياس الخاصة.',
    },
    price: 85,
    image: 'https://images.unsplash.com/photo-1551782450-a2132b4ba21d?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraPatty,
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.beefBacon,
    ],
  },
  {
    id: 'smash-gracias',
    categoryId: 'burgers',
    name: { fr: 'Le Smash Gracias', ar: 'سماش غراسياس' },
    description: {
      fr: 'Double steak smashé, cheddar affiné, pickles croquants, oignons caramélisés & sauce signature Gracias sur bun brioché.',
      ar: 'شريحتا لحم سماش، جبنة شيدر معتقة، مخلل مقرمش، بصل مكرمل وصلصة غراسياس الخاصة في خبز البريوش.',
    },
    price: 75,
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraPatty,
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.beefBacon,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },
  {
    id: 'double-truffe',
    categoryId: 'burgers',
    name: { fr: 'Double Truffe Smash', ar: 'دبل ترافل سماش' },
    description: {
      fr: 'Double bœuf smashé, emmental fondant, champignons sautés au thym & mayonnaise à la truffe noire.',
      ar: 'شريحتا لحم سماش، جبنة إيمنتال ذائبة، فطر سوتيه بالزعتر ومايونيز الكمأة السوداء.',
    },
    price: 89,
    image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraPatty,
      COMMON_SUPPLEMENTS.truffleMayo,
      COMMON_SUPPLEMENTS.extraCheddar,
    ],
  },
  {
    id: 'crispy-chicken-brioche',
    categoryId: 'burgers',
    name: { fr: 'Crispy Chicken Brioché', ar: 'كريسبي تشيكن بريوش' },
    description: {
      fr: 'Filet de poulet mariné 24h et pané minute, coleslaw croquant, pickles & sauce miel-moutarde fumée.',
      ar: 'صدر دجاج مقرمش متبل 24 ساعة، كول سلو طازج، مخلل وصلصة العسل والخردل المدخن.',
    },
    price: 68,
    image: 'https://images.unsplash.com/photo-1615297928064-24977384d0da?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.beefBacon,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },
  {
    id: 'smoky-bbq-burger',
    categoryId: 'burgers',
    name: { fr: 'Smoky BBQ & Jalapeño', ar: 'سموكي باربكيو وهالبينو' },
    description: {
      fr: 'Steak smashé, bacon de bœuf croustillant, oignon ring doré, jalapeños & sauce BBQ fumée maison.',
      ar: 'لحم سماش، بيكون بقري مقرمش، حلقات بصل ذهبية، فلفل هالبينو وصلصة الباربكيو المدخنة.',
    },
    price: 79,
    image: 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?auto=format&fit=crop&w=800&q=80',
    isSpicy: true,
    supplements: [
      COMMON_SUPPLEMENTS.extraPatty,
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },

  // SANDWICHES
  {
    id: 'le-dz-merguez',
    categoryId: 'sandwiches',
    name: { fr: 'Le DZ Merguez', ar: 'سندويش دي زاد مرقاز' },
    description: {
      fr: 'Merguez artisanales grillées à la flamme, frites, cheddar fondant, poivrons & sauce algérienne maison.',
      ar: 'مرقاز مشوي على اللهب، بطاطس مقرمشة، جبنة شيدر ذائبة، فلفل حلو وصلصة جزائرية منزلية.',
    },
    price: 69,
    image: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=800&q=80',
    isChefChoice: true,
    isSpicy: true,
    chefNote: {
      fr: 'Recommandé par le chef : merguez grillées minute et sauce relevée.',
      ar: 'اختيار الشيف: مرقاز مشوي طازج مع صلصة حارة متوازنة.',
    },
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },
  {
    id: 'philly-cheese-steak',
    categoryId: 'sandwiches',
    name: { fr: 'Philly Cheese Steak', ar: 'فيلي تشيز ستيك' },
    description: {
      fr: 'Émincé de bœuf saisi à la plancha, poivrons doux, oignons grillés & crème de cheddar fondant en pain ciabatta.',
      ar: 'شرائح لحم بقري مشوية، فلفل حلو، بصل مشوي وكريمة شيدر ذائبة في خبز التشاباتا.',
    },
    price: 78,
    image: 'https://images.unsplash.com/photo-1619740455993-9e612b1af08a?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.jalapenos,
      COMMON_SUPPLEMENTS.truffleMayo,
    ],
  },
  {
    id: 'le-crispy-wrap',
    categoryId: 'sandwiches',
    name: { fr: 'Le Crispy Wrap', ar: 'راب الدجاج المقرمش' },
    description: {
      fr: 'Tenders croustillants, laitue romaine, tomates cerises, copeaux de parmesan & sauce ranch aux herbes.',
      ar: 'قطع دجاج تندر مقرمشة، خس روماني، طماطم كرزية، جبنة بارميزان وصلصة الرانش بالأعشاب.',
    },
    price: 62,
    image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.beefBacon,
    ],
  },
  {
    id: 'club-gracias',
    categoryId: 'sandwiches',
    name: { fr: 'Club Gracias Grillé', ar: 'كلوب غراسياس المشوي' },
    description: {
      fr: 'Pain de mie toasté, poulet grillé aux herbes, œuf au plat, avocat frais & mayonnaise citronnée.',
      ar: 'خبز توست محمص، دجاج مشوي بالأعشاب، بيض، أفوكادو طازج ومايونيز بالليمون.',
    },
    price: 65,
    image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheddar,
      COMMON_SUPPLEMENTS.beefBacon,
    ],
  },

  // POUTINES
  {
    id: 'le-mixte-poutine',
    categoryId: 'poutines',
    name: { fr: 'Le Mixte', ar: 'لو ميكست' },
    description: {
      fr: 'Frites maison, bœuf haché smashé & poulet croustillant, fromage en grains & sauce fromagère.',
      ar: 'بطاطس منزلية، لحم سماش ودجاج مقرمش، جبنة كيردز وصلصة الجبن الكريمية.',
    },
    price: 76,
    image: 'https://images.unsplash.com/photo-1585109649139-366815a0d713?auto=format&fit=crop&w=800&q=80',
    isChefChoice: true,
    chefNote: {
      fr: 'Recommandé par le chef : duo bœuf smashé & poulet crispy ultra-généreux.',
      ar: 'اختيار الشيف: مزيج اللحم السماش والدجاج المقرمش مع الجبنة الذائبة.',
    },
    supplements: [
      COMMON_SUPPLEMENTS.extraCheeseCurds,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },
  {
    id: 'poutine-classique',
    categoryId: 'poutines',
    name: { fr: 'Poutine Classique', ar: 'بوتين كلاسيك' },
    description: {
      fr: 'Frites fraîches double cuisson, véritable fromage en grains couic-couic & sauce brune maison mijotée 6 heures.',
      ar: 'بطاطس طازجة مقلية مرتين، جبنة كيردز أصلية وصلصة بنية منزلية مطهوة ببطء.',
    },
    price: 55,
    image: 'https://images.unsplash.com/photo-1586816001966-79b736744398?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheeseCurds,
      COMMON_SUPPLEMENTS.beefBacon,
      COMMON_SUPPLEMENTS.jalapenos,
    ],
  },
  {
    id: 'poutine-crispy-chicken',
    categoryId: 'poutines',
    name: { fr: 'Poutine Crispy Chicken', ar: 'بوتين الدجاج المقرمش' },
    description: {
      fr: 'Frites maison, poulet croustillant en dés, sauce fromagère crémeuse, sauce brune & ciboulette fraîche.',
      ar: 'بطاطس منزلية، مكعبات دجاج مقرمش، صلصة الجبن الكريمية، صلصة بنية وثوم معمر طازج.',
    },
    price: 72,
    image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheeseCurds,
      COMMON_SUPPLEMENTS.jalapenos,
      COMMON_SUPPLEMENTS.truffleMayo,
    ],
  },
  {
    id: 'poutine-pulled-beef',
    categoryId: 'poutines',
    name: { fr: 'Poutine Pulled Beef', ar: 'بوتين اللحم المسحب' },
    description: {
      fr: 'Effiloché de bœuf braisé, fromage en grains fondant, sauce brune au poivre & oignons frits croustillants.',
      ar: 'لحم بقري مطهو ببطء ومفتت، جبنة كيردز ذائبة، صلصة الفلفل البنية وبصل مقرمش.',
    },
    price: 82,
    image: 'https://images.unsplash.com/photo-1630384060421-cb20d0e0649d?auto=format&fit=crop&w=800&q=80',
    supplements: [
      COMMON_SUPPLEMENTS.extraCheeseCurds,
      COMMON_SUPPLEMENTS.truffleMayo,
    ],
  },

  // SALADS
  {
    id: 'cesar-crispy',
    categoryId: 'salads',
    name: { fr: 'Salade César Crispy', ar: 'سلطة سيزر كريسبي' },
    description: {
      fr: 'Cœur de romaine, poulet croustillant, croûtons à l’ail, copeaux de parmesan & sauce César maison.',
      ar: 'خس روماني طازج، دجاج مقرمش، خبز محمص بالثوم، شرائح بارميزان وصلصة سيزر منزلية.',
    },
    price: 64,
    image: 'https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'bowl-avocat-poulet',
    categoryId: 'salads',
    name: { fr: 'Bowl Avocat & Poulet Grillé', ar: 'بول الأفوكادو والدجاج المشوي' },
    description: {
      fr: 'Quinoa bio, poulet mariné grillé, avocat tranché, tomates cerises, maïs grillé & vinaigrette citron-miel.',
      ar: 'كينوا عضوية، دجاج مشوي متبل، شرائح أفوكادو، طماطم كرزية، ذرة مشوية وتتبيلة الليمون والعسل.',
    },
    price: 70,
    image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
  },

  // DESSERTS
  {
    id: 'cookie-fondant',
    categoryId: 'desserts',
    name: { fr: 'Cookie Fondant Chocolat', ar: 'كوكي الشوكولاتة الذائب' },
    description: {
      fr: 'Cœur coulant au chocolat noir 70%, pépites de chocolat au lait & pointe de fleur de sel.',
      ar: 'كوكي دافئ محشو بشوكولاتة داكنة 70% ورقائق شوكولاتة بالحليب ورشة ملح بحري.',
    },
    price: 28,
    image: 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'tiramisu-speculoos',
    categoryId: 'desserts',
    name: { fr: 'Tiramisu Spéculoos', ar: 'تيراميسو سبيكولوس' },
    description: {
      fr: 'Crème mascarpone aérienne, biscuits spéculoos imbibés d’espresso & crumble caramélisé.',
      ar: 'كريمة ماسكاربوني خفيفة، بسكويت سبيكولوس مغمس بالإسبريسو وفتات الكراميل.',
    },
    price: 35,
    image: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'sundae-caramel',
    categoryId: 'desserts',
    name: { fr: 'Sundae Caramel Beurre Salé', ar: 'صنداي كراميل بالزبدة المملحة' },
    description: {
      fr: 'Glace vanille artisanale, coulis de caramel au beurre salé chaud & éclats de noisettes torréfiées.',
      ar: 'آيس كريم فانيلا كريمي، صلصة كراميل دافئة بالزبدة المملحة وبندق محمص.',
    },
    price: 30,
    image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80',
  },

  // DRINKS
  {
    id: 'mojito',
    categoryId: 'drinks',
    name: { fr: 'Mojito', ar: 'موهيتو' },
    description: {
      fr: 'Citron vert frais pressé, feuilles de menthe pilées, sucre de canne & eau pétillante glacée.',
      ar: 'لايم طازج معصور، أوراق نعناع مهروسة، سكر قصب ومياه فوارة مثلجة.',
    },
    price: 28,
    image: 'https://images.unsplash.com/photo-1551538827-9c037cb4f32a?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'limonade-menthe',
    categoryId: 'drinks',
    name: { fr: 'Limonade Menthe Citron Vert', ar: 'ليموناضة بالنعناع واللايم' },
    description: {
      fr: 'Citrons verts pressés à la minute, feuilles de menthe fraîche & glace pilée.',
      ar: 'لايم طازج معصور، أوراق نعناع طازجة وثلج مجروش.',
    },
    price: 25,
    image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'iced-tea-peche',
    categoryId: 'drinks',
    name: { fr: 'Iced Tea Pêche Maison', ar: 'آيس تي خوخ منزلي' },
    description: {
      fr: 'Infusion de thé noir bio, purée de pêche blanche & zeste de citron.',
      ar: 'شاي أسود عضوي منقوع، هريس الخوخ الأبيض وقشر الليمون.',
    },
    price: 24,
    image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'milkshake-oreo',
    categoryId: 'drinks',
    name: { fr: 'Milkshake Oreo & Vanille', ar: 'ميلك شيك أوريو وفانيلا' },
    description: {
      fr: 'Glace vanille Bourbon mixée avec éclats d’Oreo croustillants & chantilly légère.',
      ar: 'آيس كريم فانيلا بوربون ممزوج بقطع أوريو مقرمشة وكريمة خفيفة.',
    },
    price: 38,
    image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=800&q=80',
  },
];
