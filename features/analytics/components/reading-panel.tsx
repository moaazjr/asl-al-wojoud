"use client";

import { useEffect, useState } from "react";
import type { ReadingReport } from "@/lib/metrics/report";
import { shiftIsoDate, type AnalyticsPeriod } from "@/interfaces/analytics";
import { TrendChart } from "./trend-chart";

const panels = ["نظرة عامة", "القراءة", "الاقتباسات", "الحملات والتنزيل", "البحث والفهارس", "المقارنة"] as const;
const display = (n?: number | null) => n == null ? "غير متاح" : n.toLocaleString("ar");
const box = "min-w-0 rounded-xl border border-line bg-paper p-4";
const field = "w-full min-w-0 rounded-lg border border-line bg-card p-2 text-sm text-ink";

function Ranking({ report }: { report: ReadingReport }) {
  const [level, setLevel] = useState<"books" | "pages" | "sections">("pages");
  const [term, setTerm] = useState("");
  const rows = report[level].filter(r => (r.title + " " + r.num).includes(term.trim()));
  const max = rows[0]?.counts.active || 1;
  return <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2">
      <select aria-label="مستوى القراءة" className={field} value={level} onChange={e => setLevel(e.target.value as typeof level)}>
        <option value="books">الأبواب</option><option value="pages">الفصول وصفحات القراءة</option><option value="sections">الوحدات والمباحث</option>
      </select>
      <input className={field} placeholder="عنوان أو رقم المبحث" value={term} onChange={e => setTerm(e.target.value)} />
    </div>
    <p>الترتيب بالزمن النشط. يُنسب وقت المبحث إليه وحده، ويضم وقت الفصل مباحثه. الظهور لا يثبت القراءة.</p>
    {!rows.length && <p>لا تتوفر قياسات مطابقة.</p>}
    <div className="max-h-[32rem] space-y-3 overflow-y-auto">
      {rows.map(r => <article key={r.key} className={box}>
        <h4 className="font-bold">{/^\d/.test(r.num) && <bdi>{r.num} </bdi>}{r.title}</h4>
        <div className="my-2 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{width: ((r.counts.active ?? 0) / max * 100) + "%"}} /></div>
        <div className="flex flex-wrap gap-3 text-xs text-ink-soft">
          {(level === "sections" ? ["active","seen","unitEngaged"] : ["active","open","engaged","finish","next","prev"]).map(k =>
            <span key={k}>{report.labels[k]}　{display(r.counts[k])}</span>)}
        </div>
      </article>)}
    </div>
  </div>;
}

function Campaign({ name, counts }: ReadingReport["campaigns"][number]) {
  const [cost, setCost] = useState("");
  function price(divisor: number | undefined) {
    return cost && Number.isFinite(Number(cost)) && Number(cost) >= 0 && divisor
      ? (Number(cost) / divisor).toLocaleString("ar", { maximumFractionDigits: 3 }) : "غير متاح";
  }
  return <article className={box}>
    <h4 className="mb-2 font-bold text-accent"><bdi>{name}</bdi></h4>
    <p>زيارات {display(counts.visit)} · متفاعلة {display(counts.reader)} · متابعة للأمام {display(counts.next)}</p>
    <p>نقرات {display(counts.downloadClick)} · طلبات تحويل {display(counts.downloadRequest)}</p>
    {name !== "غير منسوب" && <label className="mt-3 block">إنفاق الفترة بعملة الحملة
      <input type="number" step="any" min="0" placeholder="غير مدخل" className={field} value={cost} onChange={e => setCost(e.target.value)} />
      <span className="block">تكلفة الزيارة　{price(counts.visit)}</span>
      <span className="block text-accent">تكلفة الزيارة المتفاعلة　{price(counts.reader)}</span>
      <span className="block">تكلفة طلب التحويل　{price(counts.downloadRequest)}</span>
    </label>}
  </article>;
}

function Panel({ data, url }: { data: ReadingReport; url: string }) {
  const [tab, setTab] = useState<number>(0);
  const { totals, labels } = data;
  function cards(keys: string[]) {
    return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {keys.map(k => <article className={box} key={k}>
        <div className="text-xs text-ink-soft">{labels[k]}</div>
        <strong className="mt-2 block text-lg text-accent">{display(totals[k])}</strong>
      </article>)}
    </div>;
  }
  return <section className="min-w-0 space-y-4 rounded-2xl border border-line bg-card p-4 text-sm leading-loose text-ink sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-amiri text-2xl font-bold">التفاعل مع الكتاب</h2>
      <a className="rounded-lg bg-accent px-4 py-2 text-paper" download href={url + "&format=xlsx"}>تصدير القياس المحلي · Excel</a>
    </header>
    <p className="text-xs text-ink-soft">قياس محلي بموافقة القارئ · أول تسجيل لهذا الإصدار {data.first ?? "غير متاح"} · جُلب {new Date(data.generated).toLocaleString("ar", {timeZone:"Asia/Damascus"})} بتوقيت دمشق</p>
    <p>هذه السلسلة مستقلة عن GA4. الفترات السابقة للتفعيل والقيم غير المرصودة تظهر غير متاحة. لا تُجمع السلسلتان.</p>
    <div className="flex flex-wrap gap-2">
      {panels.map((label,i) => <button key={label} aria-pressed={tab === i} onClick={() => setTab(i)}
        className={"rounded-lg border border-line px-3 py-1.5 " + (tab === i ? "bg-accent text-paper" : "hover:bg-paper-deep")}>{label}</button>)}
    </div>
    {tab === 0 && <>
      {cards(["visit","reader","open","active","engaged","quarter","half","threeQuarter","finish","next","prev","selection"])}
      <p>زيارة التبويب تنتهي بعد ٣٠ دقيقة خمول أو تبدّل الحملة. التفاعل تقدير بعد ٣٠ ثانية نشطة وظهور كتلتين أو الكتلة الوحيدة. التغطية نسبة كتل مرئية لا نسبة فهم.</p>
      {data.series.length > 1 && <TrendChart title="التفاعل مع الصفحات · الأيام المرصودة فقط" data={data.series} />}
    </>}
    {tab === 1 && <Ranking report={data} />}
    {tab === 2 && <>
      {cards(["selection","full","reference"])}
      <p>النسخ اليدوي محاولة من المتن. يظهر النص بعد عشر عمليات لنفس النطاق دون نسبته إلى زائر أو حملة. الموضع هو معرّف الوحدة والكتلة وعنصر القائمة ثم الإزاحة بدءًا من الصفر.</p>
      {!data.quotes.length && <p>لا تتوفر نصوص بلغت حد العرض في الفترة.</p>}
      {data.quotes.map(q => <article className={box} key={q.span}>
        <h4 className="font-bold text-accent">{q.title} · <bdi>{q.num}</bdi>{q.end !== q.num && <> إلى <bdi>{q.end}</bdi></>}</h4>
        <blockquote className="my-3 whitespace-pre-wrap break-words border-s-2 border-accent ps-3 font-amiri text-xl">{q.text}</blockquote>
        <p>عدد العمليات {display(q.amount)} · كلمات المقتطف {display(q.words)}</p>
        <bdi className="break-all text-xs text-ink-soft">{q.span}</bdi>
      </article>)}
    </>}
    {tab === 3 && <>
      {cards(["downloadClick","downloadRequest"])}
      <p>الطلب هو وصول المتصفح إلى مسار التحويل بعد نقرة موافق عليها، ولا يثبت اكتمال التنزيل. الإنفاق للحساب المؤقت فقط ولا يُحفظ أو يُصدّر. المقام زيارات متفاعلة لا أشخاص فريدون.</p>
      <div className="grid gap-3 md:grid-cols-2">{data.campaigns.map(c => <Campaign key={c.name} {...c} />)}</div>
    </>}
    {tab === 4 && <>
      {cards(["search","noResults","toc","subject","sidebar"])}
      <p>يُحسب البحث المستقر لمدة ٨٠٠ مللي ثانية. لا يُحفظ النص الذي كتبه القارئ. الفهارس تقيس اختيار روابط القراءة.</p>
    </>}
    {tab === 5 && <>
      <p>الفترة السابقة المساوية في الطول من <bdi>{data.previous.gte}</bdi> إلى <bdi>{shiftIsoDate(data.previous.lt,-1)}</bdi>. قد تشمل المقارنة أيامًا غير مكتملة.</p>
      <div className="grid grid-cols-3 gap-2 border-b border-line font-bold"><span>المؤشر</span><span>الحالي</span><span>السابق</span></div>
      {Object.entries(labels).map(([k,label]) => <div key={k} className="grid grid-cols-3 gap-2 border-b border-line"><span>{label}</span><span>{display(totals[k])}</span><span>{display(data.prior[k])}</span></div>)}
    </>}
  </section>;
}

export function ReadingPanel({ period }: { period: AnalyticsPeriod }) {
  const [data, setData] = useState<ReadingReport | null>(null);
  const [failed, setFailed] = useState(false);
  const url = "/api/admin/reading?start=" + period.startDate + "&end=" + period.endDate;
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { cache: "no-store", signal: controller.signal }).then(async r => {
      if (!r.ok) throw new Error();
      const report = await r.json();
      if (!controller.signal.aborted) setData(report);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [url]);
  if (failed) return <p role="status">القياس المحلي غير متاح حاليًا. تحقق من التفعيل واتصال قاعدة البيانات.</p>;
  return data ? <Panel data={data} url={url} /> : <p>جارٍ جلب القياس المحلي…</p>;
}
