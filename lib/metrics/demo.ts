import "server-only";
import { shiftIsoDate, type AnalyticsPeriod, type AnalyticsResponse } from "../../interfaces/analytics";
import { aggregate, labels, type ReadingReport } from "./report";
import { bookIndex } from "./book";

export function canPreviewReports() {
  return process.env.VERCEL_ENV === "preview" && process.env.NEXT_PUBLIC_ANALYTICS_ENV === "preview";
}

function points(period: AnalyticsPeriod) {
  const rows = [];
  for (let date = period.startDate; date <= period.endDate; date = shiftIsoDate(date, 1)) {
    const n = Math.floor(Date.parse(date) / 86400000) * 17 % 43;
    rows.push({date, activeUsers: 120+n, screenPageViews: 420+4*n, chapterOpen: 200+n, pdfDownload: 8+n%7});
  }
  return rows;
}

export function previewAnalytics(period: AnalyticsPeriod): AnalyticsResponse {
  const daily = points(period);
  const sum = (key: Exclude<keyof typeof daily[number], "date">) => daily.reduce((s,d)=>s+d[key],0);
  const breakdown = (...names: string[]) => names.map((label,i)=>({label,value:daily.length*[95,61,24][i]}));
  const audience = [
    ["فئة الجهاز","هاتف","حاسوب","جهاز لوحي"],["نظام التشغيل","Android","iOS","Windows"],
    ["المتصفح","Chrome","Safari","Firefox"],["المدينة التقريبية","دمشق","عمّان","القاهرة"],
    ["قنوات الوصول المدفوعة والطبيعية","بحث","مباشر","اجتماعي"],["جلسات الجدد والعائدين","جدد","عائدون","غير محدد"],
  ].map(([title,...names])=>({title,rows:breakdown(...names),unavailable:false}));
  const generatedAt = new Date().toISOString();
  const comments = daily.map(d=>({date:d.date,value:d.activeUsers%6}));
  const activeUsers = Math.round(sum("activeUsers") * (daily.length===1 ? 1 : 0.7));
  return {period,generatedAt,comments:{daily:comments,submittedInPeriod:comments.reduce((a,b)=>a+b.value,0),pending:14,approved:1800,rejected:23,total:1837},
    ga4:{state:"ok",data:{propertyId:"demo",fetchedAt:generatedAt,audience,engagementPerSession:174,realtimeActiveUsers:12,
      visitors:{today:142,last7Days:691,last30Days:2890,allTime:95000},daily,partialFailures:[],
      overview:{activeUsers,totalUsers:activeUsers+10,newUsers:Math.round(activeUsers*0.52),sessions:daily.length*180,
        screenPageViews:sum("screenPageViews"),chapterOpen:sum("chapterOpen"),pdfDownload:sum("pdfDownload")},
      countries:breakdown("سوريا","الأردن","مصر"),sources:breakdown("Google","Facebook","مباشر"),
      rawSources:breakdown("google","m.facebook.com","(direct)"),topChapters:breakdown("الباب الأول","الباب الثاني","الباب الثالث"),
      topSections:breakdown("/1/1-1","/2/2-1","/3/3-1"),topPages:breakdown("الرئيسية","الفهرس العام","فهرس الموضوعات")
    }}};
}

export function previewReading(period: AnalyticsPeriod): ReadingReport {
  const {edition,paragraphs} = bookIndex();
  const days = points(period);
  const previous = {gte:shiftIsoDate(period.startDate,-days.length),lt:period.startDate};
  const rows: Parameters<typeof aggregate>[0] = [];
  for (const [i,unit] of ["1-1-3","2-1-1","3-1-1"].entries()) {
    const passage = Array.from(paragraphs).find(([,p])=>p.unit===unit && p.text.trim().split(/\s+/).length>10);
    if (!passage) continue;
    const [key,p] = passage;
    const end = Array.from(p.text.matchAll(/\S+/g))[i===0?0:4];
    const span = key+"@0~"+key+"@"+(i===2?p.text.length:end.index+end[0].length);
    for (const {date,activeUsers} of days) {
      const n = activeUsers%4+3-i;
      const amounts: Record<string,number> = { visit:12,reader:7,open:18,engaged:8,active:900,seen:24,unitEngaged:7,
        quarter:9,half:7,threeQuarter:5,finish:4,jump:5,next:6,prev:2,selection:1,full:2,reference:3,
        downloadClick:4,downloadRequest:3,toc:3,subject:2,sidebar:1,search:5,noResults:1 };
      for (const kind of Object.keys(labels)) {
        rows.push({day:date,unit,kind,amount:n*amounts[kind],span:kind==="selection"?span:"",
          campaign:["كتاب|facebook|paid_social","قراءة|google|organic",""][i]});
      }
    }
  }
  const current = aggregate(rows);
  return {...current,labels,edition,period,generated:new Date().toISOString(),first:previous.gte,previous,
    prior:Object.fromEntries(Object.entries(current.totals).map(([k,v])=>[k,Math.round(v*0.8)])),
    series:days.map(d=>({date:d.date,value:rows.filter(r=>r.day===d.date&&r.kind==="engaged").reduce((n,r)=>n+r.amount,0)}))};
}
