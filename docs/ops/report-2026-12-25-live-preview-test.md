# تشخيص اختبار المعاينة الفعلي لـ PR #8 (2026-12-25)

هذا الملف يتابع [report-2026-12-25-followup.md](report-2026-12-25-followup.md). المؤلف اختبر معاينة PR #8 فعليًا (بعد تسجيل دخول ناجح بحساب `preview-admin@example.test`) ورصد ثلاث مشكلات. هذا تشخيصها بقراءة كود الفروع `codex/metrics-privacy` و`codex/reading-signals` و`codex/metrics-reports` فقط، دون أي تعديل عليها ودون لمس أي قاعدة بيانات.

**قواعد هذا الملف:** قراءة فقط. لا سر ولا كلمة مرور ولا بيانات قارئ فيه.

## ١. «القياس المحلي غير متاح حاليًا. تحقّق من التفعيل واتصال قاعدة البيانات.»

**المصدر:** `features/analytics/components/reading-panel.tsx` (فرع `codex/metrics-reports`)، تظهر هذه الرسالة عندما يفشل طلب `/api/admin/reading` أو تنتهي مهلته (٣٠ ثانية)، سواء بسبب خطأ أو مهلة.

**التشخيص:** المتغيرات مضبوطة فعلًا (`READING_METRICS=1` حسب [environments-and-access.md](environments-and-access.md))، فالمشكلة على الأغلب ليست تفعيلًا بل اتصال/بنية قاعدة البيانات نفسها. والسبب الأرجح موثّق مسبقًا في [report-2026-12-25-followup.md](report-2026-12-25-followup.md): بنية فرع `preview` على Neon تشكّلت بـ `db push` من آخر فرع Codex بُني، لا من ترحيل PR #7 الرسمي، فمن المرجّح أن جدولي `ReadingMetric` و`MetricReceipt` غير موجودين فيها بالبنية الصحيحة أو غير موجودين إطلاقًا.

**الإجراء الموثّق مسبقًا ولم يُنفَّذ بعد** (قسم «إعادة تهيئة قاعدة المعاينة» في `environments-and-access.md`): إعادة إنشاء فرع `preview` بخيار Schema only من `production`، ثم تطبيق `prisma migrate deploy` عليه بمخطط `codex/metrics-reports`.

**مسؤولية التنفيذ:** هذا ضمن "نظام الإحصائيات نفسه"، الذي توثّق `environments-and-access.md` صراحة أن Claude Code لا يلمسه. التنفيذ يحتاج تنسيقًا مع Codex (أو تشغيل معاذ المباشر لخطوات إعادة التهيئة الموثّقة).

## ٢. متغيرات GA التجريبية الثلاثة الناقصة

**المصدر:** `lib/ga4.ts` (فرع `codex/metrics-reports`) يستخدم فعليًا الأسماء `PREVIEW_GA4_PROPERTY_ID` و`PREVIEW_GA4_CLIENT_EMAIL` و`PREVIEW_GA4_PRIVATE_KEY` عندما يكون الوضع غير "production". هذه ليست أسماء مفترضة؛ تحقّقت منها بقراءة الكود مباشرة.

**الحالة:** موثّقة ومؤجَّلة عمدًا في `README.md` (القسم السادس، البند ١): «لم تُنشأ. تُنشأ عند جاهزية التعديل البرمجي». التعديل البرمجي (PR #6) جاهز الآن، فحان وقت إنشائها.

**الحل المقترح (الأبسط):** لا حاجة لحساب خدمة Google Cloud جديد. حساب الخدمة الحالي المستخدم للخاصية الرسمية يُضاف **Viewer** على الخاصية التجريبية `571618186` من Google Analytics ← Admin ← Property Access Management، ثم تُنسخ نفس قيم `GA4_CLIENT_EMAIL`/`GA4_PRIVATE_KEY` إلى `PREVIEW_GA4_CLIENT_EMAIL`/`PREVIEW_GA4_PRIVATE_KEY` في متغيرات Vercel (Preview فقط)، مع `PREVIEW_GA4_PROPERTY_ID=571618186`.

**ملاحظة أمان من الكود نفسه (`lib/ga4.ts`):** يرفض النظام القيمة إن تساوى `PREVIEW_GA4_PROPERTY_ID` مع `GA4_PROPERTY_ID` الرسمي، فلا خطر من خلط الخاصيتين حتى مع تشابه بيانات الاعتماد.

## ٣. الأقسام الستة الجديدة لم تظهر في المعاينة الفعلية

**المصدر:** `app/admin/analytics/page.tsx` يمرّر `allowDemo={canPreviewReports()}`، وهذه الدالة (`lib/metrics/demo.ts`) تتحقق من `VERCEL_ENV === "preview" && NEXT_PUBLIC_ANALYTICS_ENV === "preview"`. ولوحة التحكم (`admin-analytics.tsx`) تعرض `ReadingPanel` فقط إذا `localEnabled` (مبني من `NEXT_PUBLIC_READING_METRICS`) أو `demo` فعّال.

**السبب الجذري:** متغيرات `NEXT_PUBLIC_*` تُدمَج في الكود وقت البناء (build time) لا وقت التشغيل. ضبطها في إعدادات Vercel لا يُطبَّق على أي معاينة مبنية قبل إضافتها؛ يلزم بناء جديد فعلي.

**التحقق المتاح:** تعليق Vercel bot على PR #8 يُظهر آخر نشر "Ready" بتاريخ 2026-12-25 20:00:51Z. لم يتسنَّ إثبات يقيني أن هذا البناء تحديدًا جاء بعد إضافة المتغيرات اليوم (التوقيتات متقاربة)، فلا يُستبعد أن السبب الفعلي للأقسام المخفية هو تعطّل القياس نفسه (البند ١) إن ظهرت اللوحة لكن فشل الجلب.

**الإجراء:** بناء جديد مؤكّد لفرع `codex/metrics-reports` (دفعة جديدة من Codex، أو Redeploy من حساب معاذ لآخر commit) بعد التأكد أن متغيرات Preview مضبوطة بالفعل.

## التنسيق المطلوب مع Codex

النقاط ١ و٣ أعلاه ضمن نظام الإحصائيات نفسه (فروع `codex/*`)، فيُقترح تعليق على PR #8 يلخّص هذا التشخيص ويطلب:
1. تأكيد/تنفيذ إعادة تهيئة قاعدة `preview` (Schema only من production) وتطبيق `migrate deploy` لترحيل `20261221000000_reading_metrics`.
2. دفعة جديدة (ولو تافهة) إلى `codex/metrics-reports` لضمان بناء جديد بعد كل تغيير في متغيرات Vercel.

لم يُنشر هذا التعليق بعد؛ لا يوجد وصول من هذه الجلسة إلى GitHub API لنشر تعليقات (لا `gh` ولا توكن محليًا)، فيُنشر يدويًا من حساب معاذ أو من جلسة تملك هذا الوصول.
