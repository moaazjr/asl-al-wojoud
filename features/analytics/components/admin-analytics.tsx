"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  UserPlus,
  Activity,
  Eye,
  BookOpenCheck,
  FileDown,
  RefreshCw,
  AlertTriangle,
  Settings2,
  CalendarDays,
  CalendarRange,
  CalendarClock,
  Globe2,
  MessageSquareText,
  Hourglass,
  CheckCircle2,
  XCircle,
  Info,
  Radio,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { StatCard } from "@/features/dashboard/components/stat-card";
import { localEnabled } from "@/lib/measurement";
import { ReadingPanel } from "./reading-panel";
import { TrendChart, BreakdownList } from "./trend-chart";
import {
  ANALYTICS_PRESETS,
  resolvePeriod,
  shiftIsoDate,
  todayIso,
  type AnalyticsPreset,
  type AnalyticsRangeKey,
  type AnalyticsResponse,
  type Ga4Data,
} from "@/interfaces/analytics";

const PRESET_LABEL: Record<AnalyticsPreset, string> = {
  today: "اليوم",
  "7": "٧ أيام",
  "30": "٣٠ يومًا",
  "90": "٩٠ يومًا",
};

const fmt = (value: number) => value.toLocaleString("en-US");

function formatIso(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("ar", { dateStyle: "medium", timeZone: "UTC" });
}

interface Query {
  range: AnalyticsRangeKey;
  start?: string;
  end?: string;
}

function IndependentComments({ url }: { url: string }) {
  const [stats, setStats] = React.useState<AnalyticsResponse["comments"]>();
  React.useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => { controller.abort(); setStats(null); }, 20000);
    fetch(url, { signal: controller.signal, cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!controller.signal.aborted) setStats(result.comments ?? null);
    }).catch(() => { if (!controller.signal.aborted) setStats(null); }).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [url]);
  return stats === undefined ? <p>جارٍ جلب التعليقات…</p> :
    <CommentsBlock demo={url.endsWith("demo=1")} stats={stats} error="إحصاءات التعليقات غير متاحة حاليًا." />;
}

export function AdminAnalytics({ allowDemo = false }: { allowDemo?: boolean }) {
  const [demo, setDemo] = React.useState(false);
  const [query, setQuery] = React.useState<Query>({ range: "30" });
  const [customOpen, setCustomOpen] = React.useState(false);
  const [customStart, setCustomStart] = React.useState(() => shiftIsoDate(todayIso(), -13));
  const [customEnd, setCustomEnd] = React.useState(() => todayIso());
  const [reload, setReload] = React.useState({ key: 0, fresh: false });
  const [data, setData] = React.useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const params = new URLSearchParams({ range: query.range });
    if (query.range === "custom" && query.start && query.end) {
      params.set("start", query.start);
      params.set("end", query.end);
    }
    params.set("source", "ga4");
    if (demo) params.set("demo","1");
    if (reload.fresh) params.set("fresh", "1");

    fetch(`/api/admin/analytics?${params.toString()}`, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]),
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(body?.error ?? "تعذّر جلب بيانات التحليلات.");
        }
        if (!body?.ga4 || !body.period) throw new Error("استجابة Google غير مكتملة");
        return body as AnalyticsResponse;
      })
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "حدث خطأ غير متوقّع.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [query, reload, demo]);

  function selectPreset(range: AnalyticsPreset) {
    setCustomOpen(false);
    if (query.range === range && !error) return;
    setData(null);
    setError(null);
    setLoading(true);
    setQuery({ range });
  }

  function applyCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!customStart || !customEnd) return;
    setData(null);
    setError(null);
    setLoading(true);
    setQuery({ range: "custom", start: customStart, end: customEnd });
  }

  function refresh() {
    setData(null);
    setError(null);
    setLoading(true);
    setReload((r) => ({ key: r.key + 1, fresh: true }));
  }

  const ga4 = data?.ga4;
  const ga = ga4?.state === "ok" ? ga4.data : null;
  const period = resolvePeriod(query.range, query.start ?? null, query.end ?? null);
  const requestKey = JSON.stringify([query, reload.key, demo]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="font-kufi text-2xl font-bold text-ink">تحليلات الموقع</h1>
          <p className="font-kufi text-sm text-ink-faint">
            تقارير GA4 التاريخية والمستمرة وتعليقات المنصة · تتأثر التغطية بالموافقة والحجب
            {data && (
              <>
                {" · "}
                <span className="text-ink-soft">
                  {formatIso(data.period.startDate)}
                  {data.period.startDate !== data.period.endDate && ` — ${formatIso(data.period.endDate)}`}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap rounded-lg border border-line bg-card p-1" role="group" aria-label="الفترة الزمنية">
            {ANALYTICS_PRESETS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => selectPreset(value)}
                aria-pressed={query.range === value}
                className={cn(
                  "rounded-md px-3 py-1.5 font-kufi text-xs font-medium transition-colors",
                  query.range === value ? "bg-accent text-paper" : "text-ink-soft hover:text-ink",
                )}
              >
                {PRESET_LABEL[value]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCustomOpen((v) => !v)}
              aria-pressed={query.range === "custom"}
              aria-expanded={customOpen}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-kufi text-xs font-medium transition-colors",
                query.range === "custom" ? "bg-accent text-paper" : "text-ink-soft hover:text-ink",
              )}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              مخصّص
            </button>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 font-kufi text-xs font-medium text-ink-soft transition-colors hover:text-ink disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            تحديث
          </button>
        </div>
      </div>

      {customOpen && (
        <form
          onSubmit={applyCustom}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-card p-3"
        >
          <label className="flex flex-col gap-1 font-kufi text-xs text-ink-soft">
            من
            <input
              type="date"
              value={customStart}
              max={customEnd || todayIso()}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-md border border-line bg-paper px-2 py-1.5 text-sm text-ink"
              dir="ltr"
              required
            />
          </label>
          <label className="flex flex-col gap-1 font-kufi text-xs text-ink-soft">
            إلى
            <input
              type="date"
              value={customEnd}
              min={customStart}
              max={todayIso()}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-md border border-line bg-paper px-2 py-1.5 text-sm text-ink"
              dir="ltr"
              required
            />
          </label>
          <button
            type="submit"
            className="rounded-lg bg-accent px-4 py-2 font-kufi text-xs font-semibold text-paper hover:bg-accent-bright"
          >
            تطبيق
          </button>
        </form>
      )}

      {allowDemo && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
        <strong>{demo ? "عرض تجريبي · جميع الأرقام اصطناعية ولا تُحفظ" : "معاينة معزولة · البيانات المتاحة من مصادر الاختبار"}</strong>
        <button type="button" aria-pressed={demo} className="rounded-lg bg-accent px-4 py-2 text-paper" onClick={() => {setDemo(!demo); refresh();}}>
          {demo ? "العودة لبيانات المعاينة" : "عرض بيانات اصطناعية"}
        </button>
      </div>}
      {"error" in period ? <p role="alert">{period.error}</p> : <>
        {localEnabled || demo ? <ReadingPanel key={"reading"+requestKey} period={period} demo={demo} /> :
          <p>القياس المحلي غير مفعّل في هذه البيئة.</p>}
        <IndependentComments key={"comments"+requestKey} url={`/api/admin/analytics?source=comments&range=custom&start=${period.startDate}&end=${period.endDate}&demo=${Number(demo)}`} />
      </>}
      <h2 className="font-kufi text-lg font-bold text-ink">الزيارات والجمهور · {demo ? "محاكاة GA4" : "Google Analytics"}</h2>
      {loading && !data && <AnalyticsSkeleton />}

      {error && <ErrorState message={error} onRetry={refresh} />}

      {data && (
        <div className={cn("space-y-6 transition-opacity", loading && "opacity-60")} aria-busy={loading}>


          {ga4?.state === "not-configured" && <SetupRequiredState missing={ga4.missing} />}
          {ga4?.state === "error" && (
            <ErrorState message={ga4.message} detail={ga4.detail} onRetry={refresh} />
          )}
          {ga && <Ga4Block data={ga} rangeKey={data.period.key} />}

          <p className="font-kufi text-xs text-ink-faint">
            آخر تحديث:{" "}
            {new Date(data.generatedAt).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" })}
            {" · "}تُخزَّن بيانات GA4 مؤقتًا لمدة ٥ دقائق؛ زر «تحديث» يجلبها من جديد.
          </p>
        </div>
      )}
    </div>
  );
}

function CommentsBlock({
  demo,
  stats,
  error,
}: {
  demo:boolean;
  stats: AnalyticsResponse["comments"];
  error?: string;
}) {
  if (!stats) {
    return error ? (
      <p role="alert" className="rounded-lg border border-rose-300/50 bg-rose-500/5 px-3 py-2 font-kufi text-xs text-rose-600 dark:text-rose-400">
        {error}
      </p>
    ) : null;
  }
  return (
    <section aria-labelledby="comments-stats" className="space-y-3">
      <div className="flex items-center gap-2">
        <h2 id="comments-stats" className="font-kufi text-sm font-semibold text-ink">
          تعليقات الزوّار
        </h2>
        <Link
          href="/dashboard/comments"
          className="ms-auto font-kufi text-xs text-ink-faint hover:text-accent"
        >
          إدارة التعليقات
        </Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid grid-cols-2 gap-4 lg:col-span-2">
          <p className="col-span-2 text-sm">{demo?"محاكاة اصطناعية":"قاعدة التعليقات"} · الحالات الحالية لكل الفترات مجموعها {fmt(stats.total)}. المرسل خلال الفترة جزء مستقل في العرض ولا يُضاف إلى الرصيد.</p>
          <StatCard label="تعليقات مُرسلة في الفترة" hint={stats.daily[0]?.date+" – "+stats.daily.at(-1)?.date} value={fmt(stats.submittedInPeriod)} icon={MessageSquareText} />
          <StatCard label="بانتظار المراجعة" value={fmt(stats.pending)} icon={Hourglass} tone="amber" hint="الحالة الآن · كل الفترات" />
          <StatCard label="معتمدة" value={fmt(stats.approved)} icon={CheckCircle2} tone="emerald" hint="الحالة الآن · كل الفترات" />
          <StatCard label="مرفوضة" value={fmt(stats.rejected)} icon={XCircle} tone="sky" hint="الحالة الآن · كل الفترات" />
        </div>
        <TrendChart title="التعليقات المرسلة يوميًا" data={stats.daily} tone="default" />
      </div>
    </section>
  );
}

function Ga4Block({ data, rangeKey }: { data: Ga4Data; rangeKey: AnalyticsRangeKey }) {
  const { overview, visitors, daily } = data;
  const summaryMissing = data.partialFailures.includes("overview");
  const noDataEver = !summaryMissing && data.realtimeActiveUsers !== null &&
    !data.partialFailures.includes("visitors") && visitors.allTime === 0 && overview.screenPageViews === 0 && !data.realtimeActiveUsers;
  const awaitingProcessing = !summaryMissing &&
    !data.partialFailures.includes("visitors") && visitors.allTime === 0 && overview.screenPageViews === 0 && (data.realtimeActiveUsers ?? 0) > 0;
  const periodLabel = rangeKey === "custom" ? "في الفترة المختارة" : rangeKey === "today" ? "اليوم" : `آخر ${PRESET_LABEL[rangeKey as AnalyticsPreset]}`;

  return (
    <div className="space-y-6">
      {noDataEver && (
        <div className="flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1 font-kufi text-sm text-ink-soft">
            <p className="font-semibold text-ink">
              الاتصال بـ GA4 يعمل، لكن الخاصية {data.propertyId} لا تعرض زيارات نشطة في التقارير المتاحة.
            </p>
            <p className="text-xs leading-relaxed">
              إن كان الموقع قد نُشر حديثًا بمعرّف القياس الصحيح، فهذا طبيعي: يعالج Google Analytics البيانات
              خلال 24 إلى 48 ساعة، ويمكنك رؤية الزيارات الحالية فورًا من «التقارير ← الوقت الفعلي» داخل GA4.
              إن استمرّ ذلك أكثر من يومين، فتأكّد أن معرّف القياس في الموقع
              هو نفسه معرّف مصدر البيانات داخل الخاصية {data.propertyId}.
            </p>
          </div>
        </div>
      )}
      {awaitingProcessing && (
        <div className="flex gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
          <p className="font-kufi text-sm leading-relaxed text-ink-soft">
            التتبّع يعمل: هناك زوّار نشطون خلال ٣٠ دقيقة. لكن Google Analytics يعالج التقارير اليومية بتأخير
            24 إلى 48 ساعة، لذلك تظهر بقية المؤشّرات صفرًا مؤقتًا وستمتلئ تلقائيًا.
          </p>
        </div>
      )}
      {data.partialFailures.length > 0 && (
        <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 font-kufi text-xs text-amber-700 dark:text-amber-400">
          <p>
            تعذّر تحميل بعض التقارير ({data.partialFailures.join("، ")}). المؤشرات المتأثرة غير متاحة.
            اضغط «تحديث» لإعادة المحاولة.
          </p>
          {data.partialFailureDetails && data.partialFailureDetails.length > 0 && (
            <details>
              <summary className="cursor-pointer">تفاصيل الخطأ من Google</summary>
              <ul className="mt-1 space-y-1">
                {data.partialFailureDetails.map((f) => (
                  <li key={f.report} dir="ltr" className="break-all text-start font-mono text-[0.7rem]">
                    <span className="font-semibold">{f.report}</span>: {f.detail || f.message}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <section aria-labelledby="visitors-heading" className="space-y-3">
        <h2 id="visitors-heading" className="font-kufi text-sm font-semibold text-ink">الزوّار</h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <StatCard
            label="نشطون خلال ٣٠ دقيقة"
            value={data.partialFailures.includes("realtime") || data.realtimeActiveUsers == null ? "غير متاح" : fmt(data.realtimeActiveUsers)}
            icon={Radio}
            tone="emerald"
            hint="قد تتأخر التحديثات ٥ دقائق"
          />
          <StatCard label="النشطون اليوم" value={data.partialFailures.includes("visitors") ? "غير متاح" : fmt(visitors.today)} icon={CalendarClock} tone="sky" />
          <StatCard label="النشطون آخر ٧ أيام" value={data.partialFailures.includes("visitors") ? "غير متاح" : fmt(visitors.last7Days)} icon={CalendarDays} tone="sky" />
          <StatCard label="النشطون آخر ٣٠ يومًا" value={data.partialFailures.includes("visitors") ? "غير متاح" : fmt(visitors.last30Days)} icon={CalendarRange} tone="sky" />
          <StatCard label="النشطون عبر التاريخ" value={data.partialFailures.includes("visitors") ? "غير متاح" : fmt(visitors.allTime)} icon={Globe2} tone="emerald" hint="منذ بدء التتبّع" />
        </div>
      </section>

      <section aria-labelledby="period-heading" className="space-y-3">
        <h2 id="period-heading" className="font-kufi text-sm font-semibold text-ink">
          مؤشّرات الفترة ({periodLabel})
        </h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard label="إجمالي المستخدمين في الفترة" value={summaryMissing ? "غير متاح" : fmt(overview.totalUsers)} icon={Users} />
          <StatCard label="الزوّار النشطون" value={summaryMissing ? "غير متاح" : fmt(overview.activeUsers)} icon={Users} tone="sky" />
          <StatCard label="زوّار جدد" value={summaryMissing ? "غير متاح" : fmt(overview.newUsers)} icon={UserPlus} tone="emerald" />
          <StatCard label="متوسط التفاعل بالثواني للجلسة" value={summaryMissing || data.engagementPerSession == null ? "غير متاح" : fmt(data.engagementPerSession)} icon={Activity} />
          <StatCard label="الجلسات" value={summaryMissing ? "غير متاح" : fmt(overview.sessions)} icon={Activity} />
          <StatCard label="مشاهدات الصفحات" value={summaryMissing ? "غير متاح" : fmt(overview.screenPageViews)} icon={Eye} tone="amber" />
          <StatCard label="فتح صفحات القراءة" value={data.partialFailures.includes("events") ? "غير متاح" : fmt(overview.chapterOpen)} icon={BookOpenCheck} tone="emerald" hint="حدث chapter_open" />
          <StatCard label="نقرات تحميل PDF" value={data.partialFailures.includes("events") ? "غير متاح" : fmt(overview.pdfDownload)} icon={FileDown} hint="حدث pdf_download" />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {data.partialFailures.includes("daily") && <p>رسما النشطين والمشاهدات غير متاحين.</p>}
        {data.partialFailures.includes("dailyEvents") && <p>رسما الفتح والتنزيل غير متاحين.</p>}
        {!data.partialFailures.includes("daily") && <TrendChart title="الزوّار النشطون يوميًا" formatValue={v => fmt(v)} sumLabel="مجموع الأيام" tone="sky" data={daily.map((p) => ({ date: p.date, value: p.activeUsers }))} />}
        {!data.partialFailures.includes("daily") && <TrendChart title="مشاهدات الصفحات يوميًا" tone="amber" data={daily.map((p) => ({ date: p.date, value: p.screenPageViews }))} />}
        {!data.partialFailures.includes("dailyEvents") && <TrendChart title="فتح صفحات القراءة يوميًا" tone="emerald" data={daily.map((p) => ({ date: p.date, value: p.chapterOpen }))} />}
        {!data.partialFailures.includes("dailyEvents") && <TrendChart title="نقرات تحميل PDF يوميًا" data={daily.map((p) => ({ date: p.date, value: p.pdfDownload }))} />}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <p className="text-xs text-ink-soft lg:col-span-2">يعتمد ترتيب صفحات القراءة على مسار الصفحة. راجع «القراءة» ثم «الوحدات والمباحث» لقياس ظهور المبحث ووقت القراءة داخله.</p>
        <p className="text-xs text-ink-soft lg:col-span-2">جلب GA4 بتوقيت دمشق {new Date(data.fetchedAt).toLocaleString("ar",{timeZone:"Asia/Damascus"})}. تُحجب المدن دون عشر جلسات. النسب محسوبة من الصفوف المعروضة. قد يتكرر الزائر في مجموع الأيام.</p>
        {data.audience.map(item => <BreakdownList key={item.title} title={item.title + " · جلسات"} rows={item.unavailable ? [] : item.rows}
          emptyLabel={item.unavailable ? "غير متاح" : "لا توجد بيانات قابلة للعرض"} />)}
        <BreakdownList title="مصادر الزيارات (الجلسات)" rows={data.partialFailures.includes("sources") ? [] : data.sources} emptyLabel={data.partialFailures.includes("sources") ? "غير متاح" : "لا توجد بيانات مصادر بعد."} tone="sky" showShare />
        <BreakdownList title="النشطون حسب الدولة" rows={data.partialFailures.includes("countries") ? [] : data.countries} emptyLabel={data.partialFailures.includes("countries") ? "غير متاح" : "لا توجد بيانات جغرافية بعد."} showShare />
        <BreakdownList title="الأبواب والمقدّمات والخاتمة حسب المشاهدات" rows={data.partialFailures.includes("pages") ? [] : data.topChapters} emptyLabel={data.partialFailures.includes("pages") ? "غير متاح" : "لا توجد مشاهدات للأبواب بعد."} tone="emerald" />
        <BreakdownList title="صفحات القراءة الأكثر مشاهدة · الفصول" rows={data.partialFailures.includes("pages") ? [] : data.topSections} emptyLabel={data.partialFailures.includes("pages") ? "غير متاح" : "لا توجد مشاهدات لصفحات القراءة بعد."} tone="emerald" />
        <BreakdownList title="أكثر الصفحات زيارةً" rows={data.partialFailures.includes("pages") ? [] : data.topPages} emptyLabel={data.partialFailures.includes("pages") ? "غير متاح" : "لا توجد مشاهدات صفحات بعد."} tone="amber" />
        <BreakdownList title="المصادر التفصيلية" rows={data.partialFailures.includes("sources") ? [] : data.rawSources} emptyLabel={data.partialFailures.includes("sources") ? "غير متاح" : "لا توجد بيانات مصادر بعد."} tone="sky" />
      </div>
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-32 animate-pulse rounded-2xl border border-line bg-paper-deep/40" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-48 animate-pulse rounded-2xl border border-line bg-paper-deep/40" />
        ))}
      </div>
    </div>
  );
}

function ErrorState({
  message,
  detail,
  onRetry,
}: {
  message: string;
  detail?: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-8 text-center">
      <AlertTriangle className="h-7 w-7 text-rose-600 dark:text-rose-400" />
      <p className="font-kufi text-sm font-medium text-ink">{message}</p>
      {detail && (
        <details className="max-w-full text-start">
          <summary className="cursor-pointer font-kufi text-xs text-ink-faint">التفاصيل التقنية</summary>
          <pre dir="ltr" className="mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded bg-paper-deep p-2 text-[0.7rem] text-ink-soft">
            {detail}
          </pre>
        </details>
      )}
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 font-kufi text-sm font-medium text-paper transition-colors hover:bg-accent-bright"
      >
        <RefreshCw className="h-4 w-4" />
        إعادة المحاولة
      </button>
    </div>
  );
}

function SetupRequiredState({ missing }: { missing: string[] }) {
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6">
      <div className="flex items-center gap-2">
        <Settings2 className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        <h2 className="font-kufi text-lg font-bold text-ink">يتطلّب إعداد Google Analytics</h2>
      </div>
      <p className="mt-2 font-kufi text-sm text-ink-soft">
        إحصاءات الزيارات تحتاج بيانات اعتماد Google Analytics Data API على الخادم. المتغيّرات الناقصة:
      </p>
      <ul className="mt-4 space-y-1.5">
        {missing.map((key) => (
          <li key={key} className="font-kufi text-sm font-medium text-ink" dir="ltr">
            <code className="rounded bg-paper-deep px-2 py-1">{key}</code>
          </li>
        ))}
      </ul>
      <p className="mt-4 font-kufi text-xs leading-relaxed text-ink-faint">
        أنشئ حساب خدمة في Google Cloud وفعّل Google Analytics Data API، ثم أضف بريد الحساب في GA4 بصلاحية
        «القراءة» على الخاصية. استخدم معرّف الخاصية الرقمي (GA4_PROPERTY_ID) وليس معرّف القياس (G-…).
      </p>
    </div>
  );
}
