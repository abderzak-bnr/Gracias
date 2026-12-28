-- ============================================================================
-- Gracias Digital Menu — Clean Idempotent Seed Script
-- ============================================================================

-- 1. Categories
INSERT INTO public.categories (slug, name_fr, name_ar, sort_order)
VALUES
  ('tacos', 'Tacos', 'تاكوس', 1),
  ('burgers', 'Burgers', 'البرجر', 2),
  ('sandwiches', 'Sandwiches', 'السندويشات', 3),
  ('poutines', 'Poutines', 'البوتين', 4),
  ('salads', 'Salades', 'السلطات', 5),
  ('desserts', 'Desserts', 'الحلويات', 6),
  ('drinks', 'Boissons', 'المشروبات', 7),
  ('supplements', 'Suppléments', 'الإضافات', 8)
ON CONFLICT (slug) DO UPDATE SET
  name_fr = EXCLUDED.name_fr,
  name_ar = EXCLUDED.name_ar,
  sort_order = EXCLUDED.sort_order;

-- 2. Menu Items — Tacos
INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Tacos Poulet', 'تاكوس دجاج', 550,
  '[{"label":"M","price":550},{"label":"L","price":750},{"label":"XL","price":950}]'::jsonb,
  'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 1
FROM public.categories c
WHERE c.slug = 'tacos'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Tacos Poulet'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Tacos Viande', 'تاكوس لحم', 600,
  '[{"label":"M","price":600},{"label":"L","price":800},{"label":"XL","price":1000}]'::jsonb,
  'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 2
FROM public.categories c
WHERE c.slug = 'tacos'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Tacos Viande'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Tacos Crispy', 'تاكوس كريسبي', 600,
  '[{"label":"M","price":600},{"label":"L","price":800},{"label":"XL","price":1050}]'::jsonb,
  'https://images.unsplash.com/photo-1619740455993-9e612b1af08a?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 3
FROM public.categories c
WHERE c.slug = 'tacos'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Tacos Crispy'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Tacos Mixte', 'تاكوس ميكست', 650,
  '[{"label":"M","price":650},{"label":"L","price":850},{"label":"XL","price":1100}]'::jsonb,
  'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 4
FROM public.categories c
WHERE c.slug = 'tacos'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Tacos Mixte'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Tacos Merguez', 'تاكوس مرقاز', 600,
  '[{"label":"M","price":600},{"label":"L","price":800},{"label":"XL","price":1000}]'::jsonb,
  'https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 5
FROM public.categories c
WHERE c.slug = 'tacos'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Tacos Merguez'
);

-- 3. Menu Items — Burgers
INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Le Big', 'لو بيغ', 92, NULL::jsonb,
  'https://images.unsplash.com/photo-1553979459-d2229ba7433b?auto=format&fit=crop&w=800&q=80',
  true, false, 0, true, false, 6
FROM public.categories c
WHERE c.slug = 'burgers'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Le Big'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Le DZ', 'لو دي زاد', 78, NULL::jsonb,
  'https://images.unsplash.com/photo-1586190848861-99aa4a171e90?auto=format&fit=crop&w=800&q=80',
  true, true, 1, false, false, 7
FROM public.categories c
WHERE c.slug = 'burgers'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Le DZ'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Le Mixte', 'لو ميكست', 85, NULL::jsonb,
  'https://images.unsplash.com/photo-1551782450-a2132b4ba21d?auto=format&fit=crop&w=800&q=80',
  true, true, 2, false, false, 8
FROM public.categories c
WHERE c.slug = 'burgers'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Le Mixte'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Le Smash Gracias', 'سماش غراسياس', 75, NULL::jsonb,
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 9
FROM public.categories c
WHERE c.slug = 'burgers'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Le Smash Gracias'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Double Truffe Smash', 'دبل ترافل سماش', 89, NULL::jsonb,
  'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 10
FROM public.categories c
WHERE c.slug = 'burgers'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Double Truffe Smash'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Crispy Chicken Brioché', 'كريسبي تشيكن بريوش', 68, NULL::jsonb,
  'https://images.unsplash.com/photo-1615297928064-24977384d0da?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 11
FROM public.categories c
WHERE c.slug = 'burgers'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Crispy Chicken Brioché'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Smoky BBQ & Jalapeño', 'سموكي باربكيو وهالبينو', 79, NULL::jsonb,
  'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 12
FROM public.categories c
WHERE c.slug = 'burgers'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Smoky BBQ & Jalapeño'
);

-- 4. Menu Items — Sandwiches
INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Le DZ Merguez', 'سندويش دي زاد مرقاز', 69, NULL::jsonb,
  'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=800&q=80',
  true, false, 0, true, false, 13
FROM public.categories c
WHERE c.slug = 'sandwiches'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Le DZ Merguez'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Philly Cheese Steak', 'فيلي تشيز ستيك', 78, NULL::jsonb,
  'https://images.unsplash.com/photo-1619740455993-9e612b1af08a?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 14
FROM public.categories c
WHERE c.slug = 'sandwiches'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Philly Cheese Steak'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Le Crispy Wrap', 'راب الدجاج المقرمش', 62, NULL::jsonb,
  'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 15
FROM public.categories c
WHERE c.slug = 'sandwiches'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Le Crispy Wrap'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Club Gracias Grillé', 'كلوب غراسياس المشوي', 65, NULL::jsonb,
  'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 16
FROM public.categories c
WHERE c.slug = 'sandwiches'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Club Gracias Grillé'
);

-- 5. Menu Items — Poutines
INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Le Mixte', 'لو ميكست', 76, NULL::jsonb,
  'https://images.unsplash.com/photo-1585109649139-366815a0d713?auto=format&fit=crop&w=800&q=80',
  true, true, 3, true, false, 17
FROM public.categories c
WHERE c.slug = 'poutines'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Le Mixte'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Poutine Classique', 'بوتين كلاسيك', 55, NULL::jsonb,
  'https://images.unsplash.com/photo-1586816001966-79b736744398?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 18
FROM public.categories c
WHERE c.slug = 'poutines'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Poutine Classique'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Poutine Crispy Chicken', 'بوتين الدجاج المقرمش', 72, NULL::jsonb,
  'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 19
FROM public.categories c
WHERE c.slug = 'poutines'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Poutine Crispy Chicken'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Poutine Pulled Beef', 'بوتين اللحم المسحب', 82, NULL::jsonb,
  'https://images.unsplash.com/photo-1630384060421-cb20d0e0649d?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 20
FROM public.categories c
WHERE c.slug = 'poutines'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Poutine Pulled Beef'
);

-- 6. Menu Items — Salads
INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Salade César Crispy', 'سلطة سيزر كريسبي', 64, NULL::jsonb,
  'https://images.unsplash.com/photo-1550304943-4f24f54ddde9?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 21
FROM public.categories c
WHERE c.slug = 'salads'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Salade César Crispy'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Bowl Avocat & Poulet Grillé', 'بول الأفوكادو والدجاج المشوي', 70, NULL::jsonb,
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 22
FROM public.categories c
WHERE c.slug = 'salads'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Bowl Avocat & Poulet Grillé'
);

-- 7. Menu Items — Desserts
INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Cookie Fondant Chocolat', 'كوكي الشوكولاتة الذائب', 28, NULL::jsonb,
  'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 23
FROM public.categories c
WHERE c.slug = 'desserts'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Cookie Fondant Chocolat'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Tiramisu Spéculoos', 'تيراميسو سبيكولوس', 35, NULL::jsonb,
  'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 24
FROM public.categories c
WHERE c.slug = 'desserts'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Tiramisu Spéculoos'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Sundae Caramel Beurre Salé', 'صنداي كراميل بالزبدة المملحة', 30, NULL::jsonb,
  'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 25
FROM public.categories c
WHERE c.slug = 'desserts'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Sundae Caramel Beurre Salé'
);

-- 8. Menu Items — Drinks
INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Mojito', 'موهيتو', 28, NULL::jsonb,
  'https://images.unsplash.com/photo-1551538827-9c037cb4f32a?auto=format&fit=crop&w=800&q=80',
  true, true, 4, false, false, 26
FROM public.categories c
WHERE c.slug = 'drinks'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Mojito'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Limonade Menthe Citron Vert', 'ليموناضة بالنعناع واللايم', 25, NULL::jsonb,
  'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 27
FROM public.categories c
WHERE c.slug = 'drinks'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Limonade Menthe Citron Vert'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Iced Tea Pêche Maison', 'آيس تي خوخ منزلي', 24, NULL::jsonb,
  'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 28
FROM public.categories c
WHERE c.slug = 'drinks'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Iced Tea Pêche Maison'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Milkshake Oreo & Vanille', 'ميلك شيك أوريو وفانيلا', 38, NULL::jsonb,
  'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=800&q=80',
  true, false, 0, false, false, 29
FROM public.categories c
WHERE c.slug = 'drinks'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Milkshake Oreo & Vanille'
);

-- 9. Menu Items — Supplements
INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Steak Smashé +90g', 'شريحة لحم سماش إضافية', 20, NULL::jsonb, NULL,
  true, false, 0, false, true, 1
FROM public.categories c
WHERE c.slug = 'supplements'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Steak Smashé +90g'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Double Cheddar Affiné', 'جبنة شيدر مضاعفة', 8, NULL::jsonb, NULL,
  true, false, 0, false, true, 2
FROM public.categories c
WHERE c.slug = 'supplements'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Double Cheddar Affiné'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Bacon de Bœuf Croustillant', 'بيكون بقري مقرمش', 12, NULL::jsonb, NULL,
  true, false, 0, false, true, 3
FROM public.categories c
WHERE c.slug = 'supplements'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Bacon de Bœuf Croustillant'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Sauce Truffe Noire', 'صلصة الكمأة السوداء', 10, NULL::jsonb, NULL,
  true, false, 0, false, true, 4
FROM public.categories c
WHERE c.slug = 'supplements'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Sauce Truffe Noire'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Jalapeños Frais', 'فلفل هالبينو طازج', 5, NULL::jsonb, NULL,
  true, false, 0, false, true, 5
FROM public.categories c
WHERE c.slug = 'supplements'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Jalapeños Frais'
);

INSERT INTO public.menu_items (
  category_id, name_fr, name_ar, price, sizes, image_url,
  is_available, is_best_seller, best_seller_order, is_chef_choice, is_supplement, sort_order
)
SELECT c.id, 'Extra Fromage en Grains', 'جبنة كيردز إضافية', 15, NULL::jsonb, NULL,
  true, false, 0, false, true, 6
FROM public.categories c
WHERE c.slug = 'supplements'
AND NOT EXISTS (
  SELECT 1 FROM public.menu_items m WHERE m.category_id = c.id AND m.name_fr = 'Extra Fromage en Grains'
);
