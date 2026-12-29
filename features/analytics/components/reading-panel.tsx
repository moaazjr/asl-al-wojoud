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
  const [sort, setSort] = useState("active");
  const rows = report[level].filter(r => r.counts[sort]).sort((a,b) => b.counts[sort] - a.counts[sort]).filter(r => (r.title + " " + r.num).includes(term.trim()));
  const max = rows[0]?.counts[sort] || 1;
  return <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2">
      <select aria-label="مستوى القراءة" className={field} value={level} onChange={e => setLevel(e.target.value as typeof level)}>
        <option value="books">الأبواب</option><option value="pages">الفصول وصفحات القراءة</option><option value="sections">الوحدات والمباحث</option>
      </select>
      <select aria-label="ترتيب الاهتمام" className={field} value={sort} onChange={e => setSort(e.target.value)}>
        <option value="active">زمن القراءة النشط</option><option value="copies">نسخ المتن والبحث كاملًا</option>
        <option value="selection">نسخ التحديد اليدوي</option><option value="full">نسخ البحث كاملًا</option>
        <option value="jump">نقر روابط المباحث</option>
      </select>
      <input className={field} placeholder="عنوان أو رقم المبحث" value={term} onChange={e => setTerm(e.target.value)} />
    </div>
    <p>يُنسب التحديد الممتد إلى موضع بدايته مرة واحدة. لا يشمل ترتيب النسخ نسخ المرجع. يُنسب وقت المبحث إليه وحده، ويضم وقت الفصل مباحثه. الظهور لا يثبت القراءة.</p>
    {!rows.length && <p>لا تتوفر قياسات مطابقة.</p>}
    <div className="max-h-[32rem] space-y-3 overflow-y-auto">
      {rows.map(r => <article key={r.key} className={box}>
        <h4 className="font-bold">{/^\d/.test(r.num) && <bdi>{r.num} </bdi>}{r.title}</h4>
        {sort === "copies" && <strong>إجمالي نسخ المحتوى {display(r.counts.copies)}</strong>}
        <div className="my-2 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{width: ((r.counts[sort] ?? 0) / max * 100) + "%"}} /></div>
        <div className="flex flex-wrap gap-3 text-xs text-ink-soft">
          {(level === "sections" ? ["selection","full","jump","active","seen","unitEngaged"] : ["selection","full","jump","active","open","engaged","finish","next","prev"]).map(k =>
            <span key={k}>{report.labels[k]}　{display(r.counts[k])}</span>)}
        </div>
      </article>)}
    </div>
  </div>;
}

function Campaign({ row }: {row:ReadingReport["campaigns"][number]}) {
  const {name,counts,info,code,source,medium}=row;
  const [cost, setCost] = useState("");
  function price(divisor: number | undefined) {
    return cost && Number.isFinite(Number(cost)) && Number(cost) >= 0 && divisor
      ? (Number(cost) / divisor).toLocaleString("ar", { maximumFractionDigits: 3 }) : "غير متاح";
  }
  return <article className={box}>
    <h4 className="mb-2 font-bold text-accent"><bdi>{name}</bdi></h4>
    <p>المصدر {source} · الوسيط {medium} · الرمز {code || "غير متاح"}</p>
    {code && <>
      <p>الحملة {info?.name ?? "غير متاح"} · <bdi>{info?.start ?? "غير متاح"}</bdi> — <bdi>{info?.end ?? "غير متاح"}</bdi></p>
      <p>ميزانية الحملة {display(info?.budget)} · الإنفاق الكلي {display(info?.spend)} {info?.currency}</p>
      <p>تكلفة الزيارة {display(row.costVisit)} · التفاعل {display(row.costReader)} · طلب التحويل {display(row.costRequest)} {info?.currency}</p>
    </>}
    <p>زيارات {display(counts.visit)} · متفاعلة {display(counts.reader)} · متابعة للأمام {display(counts.next)}</p>
    <p>نقرات {display(counts.downloadClick)} · طلبات تحويل {display(counts.downloadRequest)}</p>
    {!name.startsWith("غير منسوب") && <label className="mt-3 block">حاسبة تقديرية · أدخل إنفاق هذا المصدر والحملة للفترة بعملة الحملة
      <input type="number" step="any" min="0" placeholder="غير مدخل" className={field} value={cost} onChange={e => setCost(e.target.value)} />
      <span className="block">تكلفة الزيارة　{price(counts.visit)}</span>
      <span className="block text-accent">تكلفة الزيارة المتفاعلة　{price(counts.reader)}</span>
      <span className="block">تكلفة طلب التحويل　{price(counts.downloadRequest)}</span>
    </label>}
  </article>;
}

type Snapshot = ReadingReport & { excel: string };

function Quotes({ data }: { data: Snapshot }) {
  const [category, setCategory] = useState("");
  const [term, setTerm] = useState("");
  const groups = new Map<string, { amount: number; days: Record<string,number>; places: ReadingReport["quotes"] }>();
  for (const q of data.quotes) {
    if (category && q.category !== category) continue;
    const text = q.text.trim();
    if (!text.includes(term.trim())) continue;
    const group = groups.get(text) ?? { amount: 0, days: {} as Record<string,number>, places: [] as ReadingReport["quotes"] };
    group.amount += q.amount;
    group.places.push(q);
    for (const [day,n] of Object.entries(q.days)) group.days[day] = (group.days[day] ?? 0) + n;
    groups.set(text, group);
  }
  return <>
    <p>من أول عملية، نعرض محاولات نسخ التحديد في المتن. قد ينسخ الشخص نفسه مرارًا. لا نقيس عدد القراء الفريدين. يُجمع النص المتطابق بتشكيله عبر المواضع بعد تجاهل الفراغات الطرفية.</p>
    <p>التصنيف تقريبي حسب طول التحديد وعلامة ختامه وحدود الفقرة. يعرض كل يوم مرصود بتوقيت دمشق.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <select className={field} aria-label="نوع المقتطف" value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">جميع النصوص حسب مرات النسخ</option>
        {["كلمة","مصطلح محتمل","عبارة","جملة محتملة","فقرة أو أكثر"].map(c => <option key={c}>{c}</option>)}
      </select>
      <input className={field} aria-label="البحث في المقتطفات" placeholder="البحث في المقتطفات" value={term} onChange={e => setTerm(e.target.value)} />
    </div>
    {!groups.size && <p>لا تتوفر نصوص مطابقة في الفترة.</p>}
    {Array.from(groups).sort((a,b) => b[1].amount - a[1].amount).map(([text,g]) =>
      <article className={box} key={text}>
        <strong className="text-accent">عدد العمليات {display(g.amount)} · كلمات المقتطف {display(g.places[0].words)}</strong>
        <blockquote className="my-3 whitespace-pre-wrap break-words border-s-2 border-accent ps-3 font-amiri text-xl">{text}</blockquote>
        <ul className="flex flex-wrap gap-2">{Object.entries(g.days).sort().map(([day,n]) =>
          <li className="rounded bg-paper-deep px-2" key={day}><bdi>{day}</bdi> · {display(n)}</li>)}</ul>
        {g.places.map(q => <div key={q.span} className="mt-2">
          <a href={q.href} target="_blank" rel="noreferrer" className="text-accent underline">
            {q.title} · <bdi>{q.num}</bdi>{q.end !== q.num && <> إلى <bdi>{q.end}</bdi></>} · عرض الموضع
          </a> · {q.category} · {display(q.amount)}
        </div>)}
      </article>)}
  </>;
}

function Change({label,current,previous}:{label:string;current?:number;previous?:number}) {
  const diff=current==null || previous==null ? null : current-previous;
  return <div className="grid gap-1 border-b border-line py-2 sm:grid-cols-3">
    <strong>{label}</strong><span>الحالي {display(current)} · السابق {display(previous)}</span>
    <span>{diff===null?"التغيّر غير متاح":(diff>0?"ارتفاع ↑ ":diff<0?"انخفاض ↓ ":"ثبات ")+display(Math.abs(diff))+" · "+(previous?(100*Math.abs(diff)/previous).toFixed(1)+"%":"النسبة غير متاحة")}</span>
  </div>;
}

function SearchSummary({data}:{data:ReadingReport}) {
  const hits=data.queries.filter(q=>!q.empty);
  const count=hits.reduce((s,q)=>s+q.count,0);
  const opened=hits.reduce((s,q)=>s+q.opened,0);
  return <>
    <p>فتح مؤكّد لنتيجة ظاهرة · {count ? display(opened)+" من "+display(count)+" ("+(100*opened/count).toFixed(1)+"%)" : "غير متاح"} · المقام عمليات البحث ذات النتائج التي شملها التحقق فقط، دون السجل السابق أو البحث بلا نتائج.</p>
    {[false,true].map(empty=><article key={String(empty)} className={box}>
      <strong>{empty?"عبارات بلا نتائج":"عبارات لها نتائج"} · عدد العمليات</strong>
      {!data.queries.some(q=>q.empty===empty) && <p>غير متاح</p>}
      {data.queries.filter(q=>q.empty===empty).sort((a,b)=>b.count-a.count).map(q=><p key={q.term}>{q.term} · {display(q.count)}{!empty && " · فتح "+display(q.opened)}</p>)}
    </article>)}
  </>;
}

function Panel({ data, demo }: { data: Snapshot; demo: boolean }) {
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
      <a className="rounded-lg bg-accent px-4 py-2 text-paper" download={`${demo ? "demo-" : ""}reading-${data.period.startDate}-${data.period.endDate}.xlsx`} href={"data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64," + data.excel}>تصدير القياس المحلي · Excel</a>
    </header>
    <p className="text-xs text-ink-soft">{demo ? "محاكاة محلية اصطناعية" : "قياس محلي بموافقة القارئ · أول تسجيل لهذا الإصدار " + (data.first ?? "غير متاح")} · جُلب {new Date(data.generated).toLocaleString("ar", {timeZone:"Asia/Damascus"})} بتوقيت دمشق</p>
    <p>يضم التصدير كل الصفوف المجمّعة المطابقة قبل فرز العرض وتصفية النتائج، ولا يجمع المستويات المتداخلة.</p>
    <p>الفترة المعروضة وملف Excel　<bdi>{data.period.startDate}</bdi> — <bdi>{data.period.endDate}</bdi></p>
    {!Object.keys(totals).length && <p role="status">لا توجد أحداث محلية مسجّلة لهذه الفترة.</p>}
    <p>هذه السلسلة مستقلة عن GA4. الفترات السابقة للتفعيل والقيم غير المرصودة تظهر غير متاحة. لا تُجمع السلسلتان.</p>
    <div className="flex flex-wrap gap-2">
      {panels.map((label,i) => <button key={label} aria-pressed={tab === i} onClick={() => setTab(i)}
        className={"rounded-lg border border-line px-3 py-1.5 " + (tab === i ? "bg-accent text-paper" : "hover:bg-paper-deep")}>{label}</button>)}
    </div>
    {tab === 0 && <>
      {cards(["visit","reader","open","active","engaged","quarter","half","threeQuarter","finish","next","prev","selection"])}
      <p>الفتح حدث عرض فقط. تُحسب ثانية نشطة واحدة للمبحث الأقرب إلى وسط الشاشة عند ظهور المتن وتركيز النافذة، ويتوقف العد بعد ٦٠ ثانية بلا تفاعل أو عند إخفاء الصفحة. لا تجمع أزمنة الأبواب والفصول والمباحث لأنها تصف الزمن نفسه. بلوغ النهاية يعني ظهور نهاية آخر كتلة لثانيتين متتاليتين.</p>
      <p>زيارة التبويب تنتهي بعد ٣٠ دقيقة خمول أو تبدّل الحملة. التفاعل تقدير بعد ٣٠ ثانية نشطة وظهور كتلتين أو الكتلة الوحيدة. التغطية نسبة كتل مرئية لا نسبة فهم.</p>
      {data.series.length > 1 && <TrendChart title="التفاعل مع الصفحات · الأيام المرصودة فقط" data={data.series} />}
    </>}
    {tab === 1 && <Ranking report={data} />}
    {tab === 2 && <>
      {cards(["selection","full","reference"])}
      <Quotes data={data} />
    </>}
    {tab === 3 && <>
      {cards(["downloadClick","downloadRequest"])}
      <p>التكلفة المحسوبة تقتصر على حملة موثقة كاملة بمصدر واحد وفترة مغطاة. أعداد ما قبل الحملة وأثناءها وبعدها تصف زيارات المصدر، ولا تُجمع مع صفوف الحملة. لا نعدّ المصدر المجهول زيارة مباشرة. الطلب هو وصول المتصفح إلى مسار التحويل بعد نقرة موافق عليها، ولا يثبت اكتمال التنزيل. اكتمال التنزيل غير متاح. الإنفاق اليدوي للحساب المؤقت فقط ولا يُحفظ أو يُصدّر. المقام زيارات متفاعلة لا أشخاص فريدون.</p>
      <h3 className="font-bold">الزيارات المنسوبة حسب الحملة والمصدر والوسيط</h3>
      <div className="grid gap-3 md:grid-cols-2">{data.campaigns.map(c => <Campaign key={c.key} row={c} />)}</div>
    </>}
    {tab === 3 && data.sourceWindows.length > 0 && <section className={box}>
      <h3 className="font-bold">حركة المصدر بأكمله حول الفترات الموثقة</h3>
      <p>تضم كل نافذة زيارات المصدر من جميع الحملات وخارجها ضمن الأيام المختارة. لا تجمع النوافذ بعضها مع بعض أو مع بطاقات الحملات. التزامن لا يثبت السببية.</p>
      {data.sourceWindows.map(w=><article key={[w.source,w.start,w.end].join("/")} className="mt-3 border-t border-line pt-2">
        <strong><bdi>{w.source}</bdi> · <bdi>{w.start}</bdi> — <bdi>{w.end}</bdi></strong>
        <p>قبل {display(w.phases.before)} · أثناء {display(w.phases.during)} · بعد {display(w.phases.after)}</p>
      </article>)}
    </section>}
    {tab === 4 && <>
      {cards(["search","noResults","toc","subject","sidebar"])}
      <SearchSummary data={data} />
      <p>يُحسب البحث المستقر لمدة ٨٠٠ مللي ثانية. لا يُحفظ النص الذي كتبه القارئ. الفهارس تقيس اختيار روابط القراءة.</p>
    </>}
    {tab === 5 && <>
      <p>الفترة السابقة المساوية في الطول من <bdi>{data.previous.gte}</bdi> إلى <bdi>{shiftIsoDate(data.previous.lt,-1)}</bdi>. قد تشمل المقارنة أيامًا غير مكتملة.</p>
      <p>أيام لها سجل من {data.days} · الحالي {data.coverage[0]} والسابق {data.coverage[1]}. نقارن مجموع فترتين متساويتين بلا تداخل أو تعويض للأيام المفقودة. غياب التسجيل لا يثبت الصفر، ولا تُحسب نسبة عند أساس صفري.</p>
      {Object.entries(labels).map(([k,label]) => <Change key={k} label={label} current={totals[k]} previous={data.prior[k]} />)}
      {Object.entries({books:"الأبواب · ثوانٍ",sections:"المباحث · ثوانٍ",sources:"المصادر · زيارات",campaigns:"الحملات والمصادر · زيارات",quotes:"المقتطفات · مرات النسخ"}).map(([group,title])=>
        <details key={group} className={box}><summary className="cursor-pointer font-bold">{title}</summary>
          {data.details.filter(d=>d.group===group).map(d=><Change key={d.key} label={d.label} current={d.current} previous={d.previous} />)}
        </details>)}
    </>}
  </section>;
}

export function ReadingPanel({ period, demo }: { period: AnalyticsPeriod; demo: boolean }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const url = "/api/admin/reading?start=" + period.startDate + "&end=" + period.endDate + (demo ? "&demo=1" : "");
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => { controller.abort(); setFailed(true); }, 30000);
    fetch(url, { cache: "no-store", signal: controller.signal }).then(async r => {
      if (!r.ok) throw new Error();
      const report = await r.json();
      if (report.period.startDate !== period.startDate || report.period.endDate !== period.endDate || !report.excel) throw new Error();
      if (!controller.signal.aborted) setData(report);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); }).finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [url, period.startDate, period.endDate]);
  if (failed) return <p role="status">القياس المحلي غير متاح حاليًا. تحقق من التفعيل واتصال قاعدة البيانات.</p>;
  return data ? <Panel data={data} demo={demo} /> : <p>جارٍ جلب القياس المحلي…</p>;
}
