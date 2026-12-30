# تقرير التدقيق والتحصين الأمني — مشروع Gracias (Web + Electron POS)

- **الفرع الأمني (Branch):** `security-hardening` (مبني على `main` عند النقطة `76bab4a`)
- **نتيجة البناء والفحص بعد آخر تعديل:**
  - `npm run build` (تطبيق الويب + TypeScript): **ناجح (0 أخطاء)**
  - `npm run build:pos` (حزمة POS لـ Electron): **ناجح (0 أخطاء)**
  - `npm run lint` (Oxlint): **ناجح (0 أخطاء)**
  - `npm run test:security` (اختبارات الأمان المحلية): **ناجح (7 / 7 اختبارات)**
  - `npm audit`: **تعذر التنفيذ محليًا بسبب عدم توفر الاتصال بالإنترنت (`ENOTFOUND registry.npmjs.org`)**

---

## 1. ملخص التدقيق والإصلاحات (البنود الـ 15)

| # | البند | الحالة قبل الإصلاح | ما تم إصلاحه | الملفات المعدّلة / المضافة | نتيجة الاختبار |
|---|-------|-------------------|--------------|--------------------------|----------------|
| 1 | **الأسرار وملفات البيئة (`.env`)** | لا يوجد `service_role` في الواجهة أو `.env.local` (فقط `VITE_SUPABASE_URL` و`VITE_SUPABASE_ANON_KEY`). كان ينقص ملف `.env.example`، وكان `/api/keep-alive` يفتقد التحقق من نوع الطلب و`CRON_SECRET` ويسرّب نص أخطاء Supabase الخام. | إنشاء `.env.example` بالمتغيرات دون قيم، وتحديث `.gitignore` باستثناء `.env.example` فقط، وتحصين `api/keep-alive.js` (حصره في `GET/HEAD`، التحقق من `CRON_SECRET` عبر `timingSafeEqual` عند تفعيله، التحقق من `https://`، وإخفاء تفاصيل الأخطاء الداخلية). | `.env.example`، `.gitignore`، `api/keep-alive.js` | **ناجح** (تم التحقق عبر اختبارات `keep-alive` في `tests/security.test.mjs`) |
| 2 | **قواعد الوصول في Supabase (RLS)** | لا توجد ملفات Migration في المستودع؛ أي صلاحيات تعتمد فقط على حالة المصادقة دون جدول مخصص للمديرين (`admin_users`) أو قيود صارمة على `orders` و`storage.objects`. | إنشاء Migration شاملة تفعّل RLS على `categories` و`menu_items` و`store_settings` و`orders` و`admin_users`، وإنشاء جدول `admin_users` ودالة `public.is_admin()`، وحصر التعديل والاطلاع على الطلبات في المدير المصادق فقط، ومنع `anon` من القراءة/الكتابة المباشرة في `orders`. | `supabase/migrations/20261230170000_security_rls_and_admin_roles.sql` | **ناجح** (تم التحقق من بنية الـ SQL وقواعد RLS بالاختبار الثابت؛ يتطلب التشغيل في Supabase) |
| 3 | **دوال القاعدة (RPC) وEdge Functions** | لا توجد Edge Functions في المشروع. دالة `place_customer_order` لم تكن موثقة في المستودع وكانت تعتمد على قيم المجاميع المرسلة من الواجهة. | إعادة كتابة `place_customer_order` بـ `SECURITY DEFINER` مع تثبيت `SET search_path = public, pg_temp` ومنح `EXECUTE` بشكل مضبوط، وتطبيق التحقق الكامل من المدخلات وحالة المتجر. | `supabase/migrations/20261230170100_server_side_order_pricing_and_validation.sql` | **ناجح** (تم التحقق من وجود `SECURITY DEFINER` و`search_path` في الـ Migration) |
| 4 | **دخول المدير والمصادقة (Auth)** | لا توجد كلمة مرور أو PIN إداري ثابت في الكود (يعتمد على Supabase Auth). لكن `AdminApp` كان يشغّل `useAdminOrders` و`useOfflineSync` قبل إتمام المصادقة، والجلسة غير المتصلة (`offlineAdminSession`) لم يكن لها مدة صلاحية أو فحص لبنية رمز الجلسة المحلي. | فصل `AuthenticatedAdminShell` بحيث لا تُحمّل الطلبات أو المزامنة إلا بعد المصادقة، وإضافة صلاحية قصوى (7 أيام) لوضع الأوفلاين والتحقق من صلاحية JSON لرمز Supabase المحلي، وضمان تنظيف الجلسة محليًا عند تسجيل الخروج. | `src/pages/admin/AdminApp.tsx`، `src/lib/offlinePOS.ts` | **ناجح** (تم التحقق عبر بناء الويب والـ POS و`lint`) |
| 5 | **تحصين نافذة Electron (`BrowserWindow`)** | كانت نافذتا التطبيق والطباعة تفتقدان التصريح الصريح لـ `webSecurity: true` و`allowRunningInsecureContent: false` و`webviewTag: false` وتعطيل `devTools` في الإنتاج. | ضبط `nodeIntegration: false` و`contextIsolation: true` و`sandbox: true` و`webSecurity: true` و`allowRunningInsecureContent: false` و`webviewTag: false` في كل نوافذ Electron، مع تعطيل `devTools` تمامًا في نافذة الطباعة وفي الإنتاج. | `electron/main.cjs` | **ناجح** (تم التحقق عبر الفحص الآلي في `tests/security.test.mjs`) |
| 6 | **تأمين Preload وقنوات IPC** | ملف `preload.cjs` يقتصر على `contextBridge` دون كشف `ipcRenderer` أو وحدات Node، لكن معالجات `ipcMain.handle` لم تكن تتحقق من مصدر الإرسال (`senderFrame`) ولا من صحة ونوع وحجم البيانات الواردة، بما فيها HTML الطباعة الحرارية. | إضافة وحدة `electron/security.cjs` للتحقق من هوية المرسل (`isAuthorizedIpcEvent`)، والتحقق الصارم من `save-config` و`paperWidth`، ورفض أي `<script>` أو `<iframe>` أو معالجات أحداث داخل HTML الطباعة مع حقن CSP صارمة، وتغليف الكائن المكشوف في `preload.cjs` بـ `Object.freeze`. | `electron/security.cjs`، `electron/main.cjs`، `electron/preload.cjs` | **ناجح** (تم التحقق عبر اختبارات IPC والطباعة في `tests/security.test.mjs`) |
| 7 | **الروابط الخارجية وأدوات التطوير في Electron** | `handleExternalNavigation` كان يسمح بروابط `http://` و`tel:`، و`setWindowOpenHandler` كان يسمح بنوافذ فرعية، و`ELECTRON_DEV_URL` لم يكن محظورًا في نسخة الإنتاج (`app.isPackaged`)، ولم يكن هناك منع لـ DevTools أو `--remote-debugging-port` في الإنتاج. | تقييد `shell.openExternal` بروابط `https://` العامة الموثوقة فقط، ورفض كل النوافذ الفرعية (`action: 'deny'`)، وتجاهل `ELECTRON_DEV_URL` عند `app.isPackaged` وحصره في `localhost/127.0.0.1` أثناء التطوير، وإزالة مفاتيح التصحيح عن بُعد وإغلاق DevTools وحظر اختصاراتها في الإنتاج، ورفض طلبات الأذونات الحساسة افتراضيًا. | `electron/main.cjs`، `electron/security.cjs` | **ناجح** (تم التحقق عبر اختبارات الروابط وعزل الإنتاج في `tests/security.test.mjs`) |
| 8 | **التخزين المحلي والتغليف (Offline & Packaging)** | لا تُحفظ كلمات مرور أو مفاتيح سرية في `localStorage` أو ملف `pos-config.json`. لكن `electron-builder.yml` لم يكن يستثني صراحة مجلدات `supabase` و`api` وملفات `.sql` و`.map` و`.md` من الحزمة. | إضافة قواعد استبعاد شاملة في `electron-builder.yml` (`!supabase/**/*`، `!api/**/*`، `!tests/**/*`، `!**/*.map`، `!*.sql`، `!*.md`، `!*.bak`، `!*.zip`، `!*.log`) لضمان بقاء حزمة `app.asar` نظيفة. | `electron-builder.yml` | **ناجح** (تم التحقق من بناء الحزمة عبر `build:pos`) |
| 9 | **سلامة الأسعار والطلبات على الخادم** | كانت الواجهة ترسل `p_subtotal` و`p_delivery_fee` و`p_total` وأسعار الأصناف داخل `p_items`. لا يوجد دفع إلكتروني (Webhook) في المشروع حاليًا. | تعديل `place_customer_order` في قاعدة البيانات لتجاهل كل الأسعار والمجاميع المرسلة من العميل وحساب سعر الطبق والأحجام والإضافات ورسوم التوصيل والمجموع النهائي بالكامل من جداول `menu_items` و`store_settings`، وإضافة Trigger للتحقق من سلامة جدول `orders`، وتحديث `App.tsx` لعرض المجموع المعتمد من الخادم. | `supabase/migrations/20261230170100_server_side_order_pricing_and_validation.sql`، `src/services/orderService.ts`، `src/App.tsx` | **ناجح** (تم التحقق من وجود منطق التسعير الخادمي في SQL وبناء الواجهة) |
| 10 | **التحقق من المدخلات والحماية من XSS** | وجود `dangerouslySetInnerHTML` في `ThermalReceiptTemplate.tsx` و`innerHTML` في مسار الطباعة بالمتصفح و`AdminSettings.tsx`، مع نقص حدود الطول والفحص الصارم لبعض المدخلات. | إزالة `dangerouslySetInnerHTML` بالكامل من `ThermalReceiptTemplate.tsx` واستبداله بعناصر React JSX آمنة، وإزالة `innerHTML` من `thermalPrinter.ts` و`AdminSettings.tsx` واستبدالها بإنشاء عقد DOM آمنة عبر `textContent`، مع تعقيم وتقييد طول كل المدخلات في الواجهة والخادم. | `src/components/admin/ThermalReceiptTemplate.tsx`، `src/lib/thermalPrinter.ts`، `src/pages/admin/AdminSettings.tsx`، `src/lib/security.ts`، `src/components/OrderDrawer.tsx`، `src/components/ItemModal.tsx`، `src/pages/admin/AdminMenu.tsx`، `src/pages/admin/AdminPOS.tsx` | **ناجح** (تم التحقق عبر اختبارات XSS وفحص المدخلات في `tests/security.test.mjs`) |
| 11 | **تأمين رفع الملفات (Storage)** | كان `imageUpload.ts` يعتمد على حقل `accept` في المتصفح دون فحص MIME Type أو البصمة الحقيقية للملف (Magic Bytes) أو الحد الأقصى للحجم، مع اسم عشوائي قصير من 4 أحرف فقط. | فرض فحص صارم للامتداد والـ MIME Type (`JPG/PNG/WebP` فقط)، وفحص البصمة الحقيقية للملف (Magic Bytes) لمنع ملفات `SVG`/`HTML`/التنفيذية المموّهة، وتحديد حد أقصى 10 Mo قبل الضغط و5 Mo بعده، وتوليد أسماء عشوائية عبر `crypto.randomUUID()`، وحماية مسار الحذف من Path Traversal، وفرض قيود `allowed_mime_types` و`file_size_limit` في Supabase Storage. | `src/lib/imageUpload.ts`، `src/lib/security.ts`، `supabase/migrations/20261230170000_security_rls_and_admin_roles.sql` | **ناجح** (تم التحقق عبر اختبارات التواقيع الرقمية للصور ورفض SVG/HTML/EXE في `tests/security.test.mjs`) |
| 12 | **HTTPS وترويسات الأمان (CSP & Headers)** | لم يكن `vercel.json` يحتوي على أي ترويسات أمان (CSP، HSTS، nosniff، X-Frame-Options)، وكان بروتوكول `gracias://` في Electron بلا CSP، ورابط Supabase كان يتحقق من `http` فقط دون اشتراط `https://`. | إضافة ترويسات `Content-Security-Policy` و`Strict-Transport-Security` و`X-Content-Type-Options: nosniff` و`Referrer-Policy` و`Permissions-Policy` و`X-Frame-Options: DENY` في `vercel.json`، وإضافة CSP وترويسات الأمان لبروتوكول `gracias://` في Electron، واشتراط `https://` لرابط Supabase (مع استثناء `localhost` للتطوير المحلي فقط). | `vercel.json`، `electron/main.cjs`، `src/lib/supabase.ts` | **ناجح** (تم التحقق من الترويسات في `tests/security.test.mjs`) |
| 13 | **المكتبات ووضع Debug** | `npm audit` لم يكتمل لعدم وجود إنترنت؛ إصدار Electron المثبت هو `45.8.2`. تم رصد ملف تجريبي غير مستخدم (`placeholders.tsx`) وعرض بعض رسائل أخطاء قاعدة البيانات الخام في `AdminMenu.tsx`. | تعطيل `sourcemap: false` صراحة في `vite.config.ts`، وحذف الملف غير المستخدم `src/pages/admin/placeholders.tsx`، وإخفاء تفاصيل أخطاء قاعدة البيانات الخام في `AdminMenu.tsx` و`imageUpload.ts` و`orderService.ts` و`api/keep-alive.js`. | `vite.config.ts`، `src/pages/admin/AdminMenu.tsx`، `src/lib/imageUpload.ts`، `src/services/orderService.ts`، `api/keep-alive.js`، (حذف `placeholders.tsx`) | **ناجح جزئيًا** (تم التحقق من عدم وجود `.map` في `dist` ونجاح البناء؛ `npm audit` مؤجل لعدم توفر الإنترنت) |
| 14 | **فحص تاريخ Git والملفات المكشوفة** | تم فحص تاريخ Git بالكامل: لم يتم العثور على أي مفاتيح `service_role` أو كلمات مرور أو ملفات `.env` مسربة في أي commit. مجلد `public/` يحتوي فقط على الشعار والأيقونات (`seed.sql` يحتوي قائمة الطعام العامة فقط). | لم يلزم حذف أي ملف عام لأن `public/` و`dist/` خاليان من الملفات الحساسة (`.env`، `.sql`، `.zip`، `.bak`، السجلات). | لا يوجد ملفات مسربة في المستودع | **ناجح** (تم الفحص عبر `git log` وفحص مجلدات `public/` و`dist/`) |
| 15 | **الاختبارات الأمنية والتقرير النهائي** | لم تكن هناك أي اختبارات أمان آلية في المشروع. | إنشاء حزمة اختبارات أمان محلية آمنة (`tests/security.test.mjs`) تغطي Electron IPC/URLs، فحص المدخلات، فحص الصور، الحماية من XSS، الترويسات، وبنية الـ SQL، مع إضافة أمر `npm run test:security` وكتابة هذا التقرير. | `tests/security.test.mjs`، `package.json`، `SECURITY-REPORT.md` | **ناجح** (7/7 اختبارات ناجحة) |

---

## 2. ملفات SQL Migration المطلوب تشغيلها في Supabase SQL Editor

بما أنه لا يوجد اتصال مباشر أو صلاحية تعديل قاعدة البيانات الحية من هنا، تم إعداد ملفين مرتبين داخل مجلد `supabase/migrations/`. يرجى تشغيلهما **بالترتيب** داخل **Supabase Dashboard → SQL Editor**:

1. **`supabase/migrations/20261230170000_security_rls_and_admin_roles.sql`**
   - ينشئ جدول `public.admin_users` ودالة `public.is_admin()`.
   - يفعّل RLS على جميع الجداول (`categories`, `menu_items`, `store_settings`, `orders`, `admin_users`) ويمنع الزوار من قراءة الطلبات أو تعديل الأسعار أو الإعدادات.
   - يقيد حاوية الصور `menu-images` بالأنواع (`image/jpeg`, `image/png`, `image/webp`) وبحجم أقصى 5 MB، ويقصر الرفع والحذف على المدير فقط.

2. **`supabase/migrations/20261230170100_server_side_order_pricing_and_validation.sql`**
   - يضيف قيود سلامة البيانات وTrigger على جدول `public.orders`.
   - يعيد بناء دالة `public.place_customer_order` لحساب أسعار الوجبات والأحجام والإضافات ورسوم التوصيل والمجموع النهائي من قاعدة البيانات مباشرة بدل الوثوق بأرقام الواجهة.

> **تنبيه مهم جدًا فور تشغيل Migration #1:**  
> أضف حساب المدير الخاص بك إلى جدول `public.admin_users` بتنفيذ هذا السطر في SQL Editor (مع استبدال البريد الإلكتروني ببريد المدير الفعلي):
> ```sql
> INSERT INTO public.admin_users (user_id, email)
> SELECT id, email FROM auth.users WHERE email = 'your-admin@email.com'
> ON CONFLICT (user_id) DO NOTHING;
> ```

---

## 3. خطوات يدوية مطلوبة منك (لا يمكن تنفيذها برمجيًا)

1. **إغلاق التسجيل العام في Supabase Auth:**  
   من لوحة Supabase: `Authentication → Providers → Email` ثم عطل خيار **Enable Sign Ups / Allow new users to sign up** حتى لا يتمكن أي زائر من إنشاء حساب جديد.
2. **تفعيل التحقق بخطوتين (2FA / MFA) لحساب المدير:**  
   فعّل MFA لحسابك في Supabase Dashboard وحساب Vercel وحساب GitHub.
3. **التحقق من المفاتيح وتدويرها عند الحاجة:**  
   تأكد أن مفتاح `service_role` لم يُستخدم أبدًا في أي جهاز عميل؛ وفي حال سبق استخدامه أو مشاركته في أي مكان، قم بتدويره فورًا من `Project Settings → API`.
4. **إعداد متغيرات Vercel الاختيارية (`CRON_SECRET`):**  
   أضف متغير `CRON_SECRET` في إعدادات Vercel لحماية مسار `/api/keep-alive` بحيث لا يعمل إلا عبر Vercel Cron.
5. **تفعيل النسخ الاحتياطي التلقائي (Backups):**  
   راجع إعدادات `Database → Backups` في Supabase وتأكد من تفعيل النسخ الاحتياطي الدوري.
6. **تفعيل Cloudflare WAF والحماية من الهجمات:**  
   عند ربط النطاق المخصص عبر Cloudflare، فعّل جدار الحماية (WAF) وقواعد Rate Limiting على مسارات الطلبات والـ API.
7. **فحص الحزم عند توفر الإنترنت:**  
   شغّل `npm audit` ثم `npm audit fix` (دون ترقيات رئيسية كاسرة) على جهاز متصل بالإنترنت للتحقق من أحدث الثغرات المعروفة في الحزم، وفكّر في توقيع ملف المثبت `Gracias-POS-Setup.exe` بشهادة Code Signing عند النشر الواسع.

---

## 4. أمر Git جاهز للرجوع إلى النسخة السابقة

في حال أردت التراجع عن كافة التعديلات والعودة للحالة الأصلية قبل التحصين:

```bash
git checkout main
```

وإذا أردت حذف فرع التحصين الأمني بالكامل بعد الرجوع إلى `main`:

```bash
git checkout main && git branch -D security-hardening
```
