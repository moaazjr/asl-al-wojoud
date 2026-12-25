# البيئات والصلاحيات والتنسيق بين الوكلاء

## البيئات

| | الإنتاج | المعاينة (Vercel Preview) | محلي أو CI |
| --- | --- | --- | --- |
| **الرابط** | https://asl-al-wojoud.io | `asl-al-wojoud-git-<branch>-moaazjrs-projects.vercel.app` | `localhost` |
| **الاستضافة** | Coolify على خادم معاذ، من `main` | Vercel (Hobby)، لكل فرع وPR | — |
| **قاعدة البيانات** | Neon فرع `production` | Neon فرع **`preview`**: بنية فقط، **بلا بيانات حقيقية**، منفصل منذ 2026-12-22 | Postgres محلي، أو حاوية CI، أو رابط وهمي |
| **Google Analytics** | الخاصية الرسمية `G-C83FD7LGXN` | مغلق: لا يُرسل شيء ما لم يُضبط `NEXT_PUBLIC_GA_OPT_IN=1` | مغلق |
| **البريد** | Gmail SMTP | **معطّل**: لا توجد متغيرات `GMAIL_*` على Vercel، فلا تُرسل رسائل | معطّل |
| **الفهرسة** | `index, follow` مع sitemap | Vercel يضيف `X-Robots-Tag: noindex, nofollow, noarchive` تلقائيًا، وتحقّقنا منه في 2026-12-25 | — |
| **الحماية** | عام | **محمي بتسجيل دخول Vercel**، باستثناء رابط PR #8 وحده (Deployment Protection Exception) | — |

## إعدادات البناء

- **Vercel Install Command:** `npm install && npx prisma generate`. حتى 2026-12-25 كان ينتهي بـ `npx prisma db push` الذي غيّر قاعدة الإنتاج؛ لا يُعاد أبدًا.
- **Coolify Install Command:** `npm install && npx prisma generate`.
- **متغيرات المعاينة الإضافية (Preview فقط):** `NEXT_PUBLIC_ANALYTICS_ENV=preview`، و`NEXT_PUBLIC_GA4_ID` للمقارنة، و`NEXT_PUBLIC_PREVIEW_GA4_ID=G-030WK3P1LQ` (خاصية الاختبار 571618186)، و`NEXT_PUBLIC_SITE_URL` لأصل معاينة PR #8، و`NEXT_PUBLIC_READING_METRICS=1` و`READING_METRICS=1`. و`NEXT_PUBLIC_GA_OPT_IN` غير مضبوط.
- **حسابات اختبار المعاينة:** `preview-admin@example.test` و`preview-reader@example.test`، أُنشئت بسكربت Codex الآمن، وكلمتا المرور لدى معاذ خارج المستودع.

## متغيرات البيئة (الأسماء فقط)

| المتغير | الإنتاج (Coolify) | المعاينة (Vercel Preview) | ملاحظة |
| --- | --- | --- | --- |
| `DATABASE_URL` | فرع production | فرع preview | قيمتان منفصلتان على Vercel منذ 22 ديسمبر |
| `DIRECT_URL` | اختياري | — | لأوامر Prisma CLI |
| `NEXT_PUBLIC_DATA_BACKEND` | `prisma` | `prisma` | |
| `NEXT_PUBLIC_SITE_URL` | `https://asl-al-wojoud.io` | — | |
| `GA4_PROPERTY_ID`، `GA4_CLIENT_EMAIL`، `GA4_PRIVATE_KEY` | نعم | لا | حساب خدمة GA Data API للقراءة (Viewer) |
| `NEXT_PUBLIC_GA_OPT_IN` | يُضبط بعد اعتماد PR #6 | لا | |
| `GMAIL_USER`، `GMAIL_APP_PASSWORD`، `ADMIN_EMAIL` | نعم | لا | |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | غير لازم | — | Search Console موثّق بخاصية نطاق عبر DNS |
| `FULL_BOOK_PDF_URL` | **يجب أن يبقى فارغًا** | — | الملف المعتمد يُقدَّم من `public/downloads/` |

أسرار GitHub Actions موثّقة في `backup-restore.md`.

## المعاينات القديمة

- معاينات الفروع التي بُنيت **قبل 2026-12-22 نحو 23:00** ما زالت تحمل رابط الإنتاج القديم، لأن Vercel يثبّت المتغيرات لحظة البناء. ومنها آخر معاينة لفرعَي PR #6 وPR #7.
- **هي محمية بتسجيل دخول Vercel.** في 25 ديسمبر أُعيد تفعيل الحماية بعد أن كانت قد أُزيلت مؤقتًا في 24 ديسمبر.
- **لا تُستعمل للاختبار.** أي دفع جديد لفرعَي #6 و#7 يبني معاينة جديدة على قاعدة `preview` تلقائيًا، أو يعيد معاذ بناءها من Vercel ← Redeploy.
- لا تُضف استثناء حماية لرابط فرع قبل التأكد أن آخر نشر له بُني بعد الفصل.

## إعادة تهيئة قاعدة المعاينة

1. على Neon احذف فرع `preview`، ثم أنشئه من جديد من `production` بخيار **Schema only** دون تاريخ انتهاء.
2. حدّث قيمة `DATABASE_URL` (Preview فقط) على Vercel بالرابط الجديد.
3. Redeploy لأحدث معاينة للفرع المطلوب.
4. **حسابات الاختبار:** أنشئها على قاعدة المعاينة فقط.
   - تحذير: `prisma/seed.ts` الحالي ينشئ مشرفًا بكلمة مرور ثابتة معروفة، فلا يُشغَّل على أي قاعدة يمكن الوصول إليها من رابط عام.
   - المطلوب من Codex: seed للمعاينة يقرأ البريد وكلمة المرور من متغيرات بيئة. أنشئ به: مشرفًا، ومستخدمًا، ودون حساب للزائر.

## الصلاحيات الحالية

| الخدمة | معاذ (`moaaz0free`) | المؤلف | Codex / ChatGPT |
| --- | --- | --- | --- |
| **GitHub** `moaazjr/asl-al-wojoud` | Owner | Collaborator (Write) باسم `mohamedmoaaz375` | تطبيق ChatGPT Codex Connector على هذا المستودع فقط |
| **حماية `main`** | Ruleset: PR إلزامي، و**Build and validate** إلزامي ومحدّث، ومنع force-push والحذف | تنطبق عليه | تنطبق عليه |
| **Neon** | Admin | `moaaz1free@gmail.com`: **Editor** على مشروع الكتاب فقط، وCollaborator في المؤسسة، فلا يرى مشروع futoun | لا وصول مباشر |
| **Google Analytics** | Administrator | `mohamedmoaaz375@gmail.com`: **Viewer** | حساب الخدمة `adminapidashboard@…`: Viewer، للوحة التحكم |
| **Search Console** | Owner (نطاق) | `mohamedmoaaz375@gmail.com`: **Restricted**، أُضيف في 25 ديسمبر | — |
| **Vercel** | Owner (Hobby) | لا يمكن إضافة أعضاء على Hobby؛ الوصول عبر رابط PR #8 العام أو روابط Share | يقرأ نتائج المعاينة من تعليقات بوت Vercel على الـ PR |
| **Coolify** | Owner | لا | لا |

## ما يستطيع Codex فعله وحده

- إنشاء الفروع والـ PRs، وقراءة نتائج GitHub Actions والمعاينات.
- تطوير لوحة الإحصائيات وصفحاتها، وكتابة الترحيلات واختبارها على CI أو على قاعدة المعاينة. والمؤلف يستطيع إعطاءه رابط فرع Neon منفصل لاختباراته.
- تحديث `AGENTS.md` والتوثيق عبر PR.

## ما لا يتم إلا عبر معاذ

- الدمج في `main`، وإعدادات Coolify والخادم والنطاق وDNS.
- أسرار الإنتاج: أسرار GitHub Actions، ومتغيرات Coolify، ومتغيرات Vercel.
- تنفيذ أي أمر على قاعدة الإنتاج، بما فيه تسوية PR #7.
- إعدادات Vercel مثل Deployment Protection واستثناءاتها.
- الاشتراكات المدفوعة، و2FA على حساباته.

## التنسيق بين Claude Code وCodex

- **Codex يملك فروع `codex/*`.** لا يعدّلها Claude Code. التعديلات المشتركة تُقترح في تعليق على الـ PR أو في فرع مستقل.
- **Claude Code يعمل في فروع `ops/*`** للبنية التحتية والأمن والنسخ الاحتياطي، ولا يلمس نظام الإحصائيات نفسه.
- **الملفات المشتركة** هي `package.json` و`package-lock.json` و`next.config.ts` و`prisma/` و`.github/workflows/`. من يدمج ثانيًا يعيد قاعدة فرعه على `main` ويحل التعارض، والفحص الإلزامي «محدّث مع main» يفرض ذلك.
- **مصدر الحقيقة** للبنية التحتية هو `docs/ops/`. ولقواعد العمل `AGENTS.md`.
