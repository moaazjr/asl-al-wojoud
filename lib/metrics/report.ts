import { terms } from "./terms";
import { attributionLabel } from "./attribution";
import "server-only";
import { bookIndex, quotation } from "./book";
import { prisma } from "../prisma";
import { shiftIsoDate, type AnalyticsPeriod } from "../../interfaces/analytics";

type Counts = Record<string, number>;
type Row = { day?: string; unit: string; kind: string; campaign: string; span: string; amount: number };
export const labels: Record<string, string> = {
  visit: "زيارات التبويب", reader: "زيارات متفاعلة", open: "فتح صفحات القراءة",
  engaged: "تفاعل مع صفحة", active: "ثوانٍ نشطة", seen: "ظهور وحدة",
  unitEngaged: "تفاعل مع وحدة", quarter: "تغطية الربع", half: "تغطية النصف",
  threeQuarter: "تغطية ثلاثة أرباع", finish: "بلوغ النهاية",
  jump: "نقر رابط مبحث", next: "نقر التالي", prev: "نقر السابق", selection: "نسخ محدد", full: "نسخ البحث",
  reference: "نسخ المرجع", downloadClick: "نقر التحميل", downloadRequest: "طلب التحويل",
  toc: "الفهرس العام", subject: "فهرس الموضوعات", sidebar: "الفهرس الجانبي",
  search: "بحث بنتائج", searchOpen:"فتح مؤكّد من البحث", noResults: "بحث بلا نتائج",
};
function add(map: Map<string, Counts>, key: string, field: string, amount: number) {
  const values = map.get(key) ?? {};
  values[field] = (values[field] ?? 0) + amount;
  map.set(key, values);
}

export type CampaignInfo = { name: string; start: string; end: string; budget?: number; spend?: number; currency?: string };
export function aggregate(rows: Row[], catalog: Record<string,CampaignInfo> = {}) {
  const { units } = bookIndex();
  const totals: Counts = {};
  const campaigns = new Map<string, Counts>();
  const pages = new Map<string, Counts>();
  const sections = new Map<string, Counts>();
  const books = new Map<string, Counts>();
  const ranges = new Map<string, { amount: number; days: Counts }>();
  const quotes = [];
  for (const { unit, kind, campaign, span, amount, day } of rows) {
    totals[kind] = (totals[kind] ?? 0) + amount;
    const meta = units.get(unit);
    if (kind === "selection") {
      if (!meta) continue;
      const range = ranges.get(span) ?? { amount: 0, days: {} as Counts };
      range.amount += amount;
      if (day) range.days[day] = (range.days[day] ?? 0) + amount;
      ranges.set(span, range);
    }
    if (kind === "reference" && meta) { add(pages,meta.page,kind,amount); add(books,meta.num.split(".")[0],kind,amount); continue; }
    if (["visit", "reader", "engaged", "downloadClick", "downloadRequest", "next"].includes(kind)) {
      add(campaigns, campaign, kind, amount);
    }
    if (!meta) continue;
    add(pages, meta.page, kind, amount);
    add(books, meta.num.split(".")[0], kind, amount);
    if (kind === "selection" || kind === "full") {
      add(pages, meta.page, "copies", amount);
      add(books, meta.num.split(".")[0], "copies", amount);
      add(sections, unit, "copies", amount);
    }
    if (["seen","unitEngaged","active","selection","full","jump"].includes(kind)) add(sections, unit, kind, amount);
  }
  for (const [span, counts] of ranges) {
    const q = quotation(span);
    if (!q) continue;
    const meta = units.get(q.unit)!;
    quotes.push({ span, ...counts, ...q, title: meta.title, num: meta.num, end: units.get(q.last)?.num });
  }
  function ranked(map: Map<string, Counts>) {
    return Array.from(map, ([key, counts]) => ({
      key, title: units.get(key)?.title ?? (key === "pre" ? "المقدّمات" : key === "post" ? "خاتمة الكتاب" : "الباب " + key),
      num: units.get(key)?.num ?? key, counts,
    })).sort((a,b) => (b.counts.active ?? 0) - (a.counts.active ?? 0));
  }
  const bySource = new Map<string,Counts>();
  const visits = rows.filter(r=>r.kind==="visit" && r.day);
  const windows = new Map<string,{source:string;start:string;end:string;phases:Counts}>();
  const campaignRows = Array.from(campaigns, ([key, counts]) => {
    const [code,source="غير معروف",medium="غير متاح"] = key.split("|");
    const info = code && Object.hasOwn(catalog,code) ? catalog[code] : undefined;
    for (const [k,v] of Object.entries(counts)) add(bySource,source,k,v);
    if (info && source !== "غير معروف") {
      const windowKey = JSON.stringify([source,info.start,info.end]);
      if (!windows.has(windowKey)) windows.set(windowKey,{source,start:info.start,end:info.end,phases:{}});
    }
    return {name:attributionLabel(key),key,counts,code,source,medium,info};
  });
  const sourceWindows = [...windows.values()];
  for (const {source,start,end,phases} of sourceWindows) {
    for (const row of visits) {
      if ((row.campaign.split("|")[1] || "غير معروف") !== source) continue;
      const phase = row.day! < start ? "before" : row.day! > end ? "after" : "during";
      phases[phase] = (phases[phase] ?? 0) + row.amount;
    }
  }
  return {
    totals, sections: ranked(sections), pages: ranked(pages), books: ranked(books),
    sourceWindows, campaigns: campaignRows, sources: Array.from(bySource,([key,counts])=>({key,counts})),
    quotes: quotes.sort((a,b) => b.amount - a.amount),
  };
}

export function summarize(period: AnalyticsPeriod, rows: Row[], before: Row[], first?: string, catalog: Record<string,CampaignInfo> = {}, demo=false) {
  const { edition } = bookIndex();
  const days = 1 + Math.round((Date.parse(period.endDate) - Date.parse(period.startDate)) / 86400000);
  const previous = { gte: shiftIsoDate(period.startDate, -days), lt: period.startDate };
  const current = aggregate(rows,catalog);
  const past = aggregate(before,catalog);
  const campaigns=current.campaigns.map(c=>{
    const {info}=c;
    const spend=info?.spend;
    const comparable=info && period.startDate<=info.start && period.endDate>=info.end &&
      current.campaigns.filter(x=>x.code===c.code).length===1 && (demo || new Set(rows.filter(r=>r.day && r.day>=info.start && r.day<=info.end).map(r=>r.day)).size===1+(Date.parse(info.end)-Date.parse(info.start))/86400000);
    function cost(kind:string) {
      if (!comparable || spend==null || !info) return;
      const count=rows.filter(r=>r.campaign===c.key && r.kind===kind && r.day && r.day>=info.start && r.day<=info.end).reduce((s,r)=>s+r.amount,0);
      return count ? spend/count : undefined;
    }
    return {...c,costVisit:cost("visit"),costReader:cost("reader"),costRequest:cost("downloadRequest")};
  });
  const daily: Counts = {};
  if (demo) for (let i=0;i<days;i++) daily[shiftIsoDate(period.startDate,i)]=0;
  for (const r of rows) if (r.day && r.kind==="engaged") daily[r.day]=(daily[r.day]??0)+r.amount;
  const comparisons = {
    books: [current.books,past.books], sections:[current.sections,past.sections],
    sources:[current.sources,past.sources], campaigns:[current.campaigns,past.campaigns],
    quotes:[current.quotes,past.quotes].map(list=>list.map(q=>({key:q.span,name:q.num+" · "+q.text.slice(0,55),counts:{selection:q.amount}})))
  };
  function values(items: {key:string;name?:string;title?:string;num?:string;counts:Counts}[],metric:string) {
    return new Map(items.map(x=>[x.key,{label:x.name || (x.title ? x.num+" "+x.title : x.key),value:x.counts[metric]}]));
  }
  const details = Object.entries(comparisons).flatMap(([group,[now,then]])=>{
    const metric = group==="quotes"?"selection":group==="books"||group==="sections"?"active":"visit";
    const a=values(now,metric), b=values(then,metric);
    return Array.from(new Set([...a.keys(),...b.keys()]),key=>({group,key,metric,label:(a.get(key)??b.get(key))!.label,
      current:a.get(key)?.value, previous:b.get(key)?.value}));
  });
  const series=Object.keys(daily).sort().map(date=>({date,value:daily[date]}));
  const queries = new Map<string,{term:string;count:number;opened:number;empty:boolean}>();
  for (const row of rows) {
    if (!row.span || !["search","noResults","searchOpen"].includes(row.kind)) continue;
    const empty=row.kind==="noResults";
    const key=row.span+Number(empty);
    const item=queries.get(key)??{term:terms[row.span]??"خارج القائمة",count:0,opened:0,empty};
    if (row.kind==="searchOpen") item.opened+=row.amount;
    else item.count+=row.amount;
    queries.set(key,item);
  }
  return {...current,campaigns, labels,edition,first,period,generated:new Date().toISOString(),previous,prior:past.totals,details,series,
    coverage:[rows,before].map(list=>demo?days:new Set(list.map(r=>r.day)).size),days,
    queries:Array.from(queries.values()).sort((a,b)=>b.count-a.count)};
}

function catalog() {
  const result:Record<string,CampaignInfo>={};
  try {
    const items = JSON.parse(process.env.METRIC_CAMPAIGN_METADATA ?? "{}");
    for (const code of process.env.METRIC_CAMPAIGNS?.split(",") ?? []) {
      const item=items[code];
      if (!item || typeof item.name!=="string" || !item.name.trim() || item.start>item.end ||
        ![item.start,item.end].every(v=>typeof v==="string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).toISOString().slice(0,10)===v)) continue;
      const money=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:undefined;
      const currency=typeof item.currency==="string" && /^[A-Z]{3}$/.test(item.currency)?item.currency:undefined;
      result[code]={name:item.name,start:item.start,end:item.end,currency,budget:currency?money(item.budget):undefined,spend:currency?money(item.spend):undefined};
    }
  } catch { return {}; }
  return result;
}

export function reportForPeriod(period: AnalyticsPeriod, rows: (Row & {day:string})[], first?:string) {
  const days=1+(Date.parse(period.endDate)-Date.parse(period.startDate))/86400000;
  const from=shiftIsoDate(period.startDate,-days);
  return summarize(period, rows.filter(r=>r.day>=period.startDate && r.day<=period.endDate),
    rows.filter(r=>r.day>=from && r.day<period.startDate),first,catalog());
}

export async function readingReport(period: AnalyticsPeriod) {
  const { edition } = bookIndex();
  const days = 1 + Math.round((Date.parse(period.endDate) - Date.parse(period.startDate)) / 86400000);
  const [first,rows] = await prisma.$transaction(tx => Promise.all([
    tx.readingMetric.findFirst({where:{edition},orderBy:{day:"asc"},select:{day:true}}),
    tx.readingMetric.findMany({where:{edition,day:{gte:shiftIsoDate(period.startDate,-days),lte:period.endDate}},
      select:{day:true,kind:true,unit:true,campaign:true,span:true,amount:true}})
  ]), {isolationLevel:"RepeatableRead"});
  return reportForPeriod(period,rows,first?.day);
}

export type ReadingReport = ReturnType<typeof summarize>;
