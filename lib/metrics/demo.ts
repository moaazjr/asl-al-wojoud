import "server-only";
import { todayIso, shiftIsoDate, type AnalyticsPeriod, type AnalyticsResponse } from "../../interfaces/analytics";
import { summarize, type CampaignInfo, type ReadingReport } from "./report";
import { bookIndex } from "./book";

export function canPreviewReports() {
  return process.env.VERCEL_ENV === "preview" && process.env.NEXT_PUBLIC_ANALYTICS_ENV === "preview";
}

function points(period: AnalyticsPeriod) {
  const rows = [];
  for (let date = period.startDate; date <= period.endDate; date = shiftIsoDate(date, 1)) {
    const n = Math.floor(Date.parse(date) / 86400000) * 17 % 43;
    if (Date.parse(date)/86400000 % 17===0) rows.push({date,activeUsers:0,screenPageViews:0,chapterOpen:0,pdfDownload:0});
    else rows.push({date, activeUsers: 120+n, screenPageViews: 420+4*n, chapterOpen: 200+n, pdfDownload: 8+n%7});
  }
  return rows;
}

export function previewAnalytics(period: AnalyticsPeriod): AnalyticsResponse {
  const daily = points(period);
  const sum = (key: Exclude<keyof typeof daily[number], "date">) => daily.reduce((s,d)=>s+d[key],0);
  const sessions = daily.reduce((s,d)=>s+(d.activeUsers?d.activeUsers+56:0),0);
  function breakdown(total:number,seed:number,...names:string[]) {
    let remaining=total;
    return names.map((label,i)=>{
      const value=i===names.length-1 ? remaining : Math.floor(remaining*(0.34+((seed*13+i*19)%28)/100));
      remaining-=value;
      return {label,value};
    });
  }
  const audience = [
    ["فئة الجهاز","هاتف","حاسوب","جهاز لوحي"],["نظام التشغيل","Android","iOS","Windows"],
    ["المتصفح","Chrome","Safari","Firefox"],["المدينة التقريبية","دمشق","عمّان","القاهرة"],
    ["قنوات الوصول المدفوعة والطبيعية","بحث","مباشر","اجتماعي"],["جلسات الجدد والعائدين","جدد","عائدون","غير محدد"],
  ].map(([title,...names],i)=>({title,rows:breakdown(sessions,i,...names),unavailable:false}));
  const generatedAt = new Date().toISOString();
  const comments = daily.map(d=>({date:d.date,value:d.activeUsers%6}));
  const visitorsFor = (days:number)=>points({key:"custom",startDate:shiftIsoDate(todayIso(),1-days),endDate:todayIso()});
  const users=(items:typeof daily)=>Math.max(...items.map(d=>d.activeUsers),Math.round(items.reduce((a,d)=>a+d.activeUsers,0)*0.7));
  const activeUsers=users(daily);
  const views=sum("screenPageViews");
  const sources=breakdown(sessions,7,"Google","Facebook","Instagram","Direct","غير معروف");
  const chapters=breakdown(views,8,"الباب الأول","الباب الثاني","الباب الثالث");
  const pages=chapters.flatMap((c,i)=>breakdown(c.value,i+1,...[1,2].map(n=>"/"+(i+1)+"/"+(i+1)+"-"+n))).sort((a,b)=>b.value-a.value);
  const submittedInPeriod=comments.reduce((a,b)=>a+b.value,0);
  return {period,generatedAt,comments:{daily:comments,submittedInPeriod,pending:14,approved:1800,rejected:23,total:1837},
    ga4:{state:"ok",data:{propertyId:"demo",fetchedAt:generatedAt,audience,engagementPerSession:sessions?174:null,realtimeActiveUsers:users(visitorsFor(1))?12:0,
      visitors:{today:users(visitorsFor(1)),last7Days:users(visitorsFor(7)),last30Days:users(visitorsFor(30)),allTime:95000},daily,partialFailures:[],
      overview:{activeUsers,totalUsers:activeUsers+(activeUsers?10:0),newUsers:Math.round(activeUsers*0.52),sessions,
        screenPageViews:views,chapterOpen:sum("chapterOpen"),pdfDownload:sum("pdfDownload")},
      countries:breakdown(activeUsers,10,"سوريا","الأردن","مصر"),sources,
      rawSources:sources.map((r,i)=>({...r,label:["google","m.facebook.com","instagram","(direct)","(not set)"][i]})),
      topChapters:chapters,topSections:pages,topPages:pages
    }}};
}

export function previewReading(period: AnalyticsPeriod): ReadingReport {
  const {paragraphs,units} = bookIndex();
  const days = points(period);
  const start = shiftIsoDate(period.startDate,-days.length);
  const catalog:Record<string,CampaignInfo>={
    winter:{name:"قراءة الشتاء",start:"2026-12-03",end:"2026-12-16",currency:"USD",budget:150,spend:118},
    ideas:{name:"أسئلة الوجود",start:"2026-12-08",end:"2026-12-22",currency:"USD",budget:200,spend:167},
  };
  const samples=new Map<string,{key:string;text:string}>();
  for (const [key,p] of paragraphs) {
    if (!/^[1-7]-[12](?:-\d+)?$/.test(p.unit) || p.text.trim().split(/\s+/).length<10) continue;
    const page=units.get(p.unit)!.page;
    if (Array.from(samples.keys()).filter(k=>units.get(k)!.page===page).length<2 && !samples.has(p.unit)) samples.set(p.unit,{key,text:p.text});
  }
  function generate(dates:typeof days) {
    const rows:Parameters<typeof summarize>[1]=[];
    for (const [i,[unit,{key,text}]] of Array.from(samples).entries()) {
      const page=units.get(unit)!.page;
      const end=Array.from(text.matchAll(/\S+/g))[[0,1,4,7][i%4]];
      const quote=key+"@0~"+key+"@"+(i%5===4?text.length:end.index+end[0].length);
      for (const {date,activeUsers} of dates) {
        if (!activeUsers) continue;
        const t=Date.parse(date)/86400000;
        const n=2+(t*17+i*11)%7;
        const source=["facebook","instagram","google","Direct","غير معروف"][i%5];
        const id=source==="facebook"?"winter":source==="instagram"?"ideas":"";
        const code=id && catalog[id].start<=date && catalog[id].end>=date?id:"";
        const tag=[code,source,code?"paid_social":source==="google"?"organic":"unknown"].join("|");
        const counts:Record<string,number>={visit:n+3,reader:n,open:n*3,engaged:n+1,active:n*(73+i)+t%41,seen:n*2,unitEngaged:n,
          quarter:n+2,half:n,threeQuarter:n-1,finish:1,jump:1+(t+i)%5,next:n-1,prev:1,selection:1+(t+i)%4,full:1,reference:2,
          downloadClick:2+t%3,downloadRequest:1+t%3,toc:1+i%3,subject:1+t%4,sidebar:2,search:n+1,noResults:1+t%2};
        for (const [kind,amount] of Object.entries(counts)) {
          const anonymous=["selection","full","reference"].includes(kind);
          rows.push({day:date,unit:["visit","reader","search","noResults","toc","subject","sidebar"].includes(kind)?"":
            ["active","seen","unitEngaged","selection","full","jump"].includes(kind)?unit:page,
            kind,amount,span:kind==="selection"?quote:"",campaign:anonymous?"":tag});
        }
      }
    }
    return rows;
  }
  const report=summarize(period,generate(days),generate(points({key:"custom",startDate:start,endDate:shiftIsoDate(period.startDate,-1)})),start,catalog,true);
  function distribute(totals:Record<string,number>) {
  const queries:ReadingReport["queries"]=[];
  for (const empty of [false,true]) {
    const total=totals[empty?"noResults":"search"]??0;
    const terms=empty?["الوجوديات الحديثة","دليل المصطلحات"]:["أصل الوجود","عالم الأمر","1.2.5","التنزيه"];
    let left=total;
    terms.forEach((term,i)=>{
      const count=i===terms.length-1?left:Math.ceil(left*0.52);
      left-=count;
      if(count) queries.push({term,count,empty,opened:empty?0:Math.floor(count*(0.8-i*0.1))});
    });
  }
  if (totals.search) totals.searchOpen=queries.reduce((sum,q)=>sum+q.opened,0);
  return queries;
  }
  report.queries=distribute(report.totals);
  distribute(report.prior);
  return report;
}
