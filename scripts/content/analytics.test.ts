import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import AdmZip from "adm-zip";
import { XMLParser } from "fast-xml-parser";
import { workbook } from "../../lib/metrics/xlsx";
import { summarize, reportForPeriod } from "../../lib/metrics/report";
import { collectReports } from "../../lib/ga4";

const period = {key:"custom",startDate:"2026-11-26",endDate:"2026-12-25"} as const;
const index: {slug:string;num:string}[] = JSON.parse(readFileSync("data/generated/index.json","utf8"));
const metric = (unit:string,amount:number,day=period.startDate as string) =>
  ({unit,amount,day,kind:"active",campaign:"",span:""});

function sheets(bytes:Buffer) {
  const zip=new AdmZip(bytes);
  const xml=new XMLParser({ignoreAttributes:false,parseTagValue:false,trimValues:false});
  const read=(name:string)=>xml.parse(zip.readAsText("xl/"+name));
  const names=read("workbook.xml").workbook.sheets.sheet;
  assert.deepEqual(names.map((s:Record<string,string>)=>s["@_name"]),
    ["المؤشرات","النصوص","النسخ اليومي","الحملات","الأبواب","الصفحات","الوحدات"]);
  const paths=new Map<string,string>(read("_rels/workbook.xml.rels").Relationships.Relationship.map(
    (r:Record<string,string>)=>[r["@_Id"],r["@_Target"]]));
  return (i:number):string[][]=>read(paths.get(names[i]["@_r:id"])!).worksheet.sheetData.row.map(
    (r:{c:{v?:string;is?:{t:{"#text"?:string}}}[]})=>r.c.map(cell=>cell.v??cell.is?.t?.["#text"]??""));
}

test("XLSX: all 717 index IDs and independent sums at each level",()=>{
  assert.equal(index.length,717);
  const items=index.map((s,i)=>metric(s.slug,1+i%29));
  const report=summarize(period,items,[],undefined,{},true);
  const bytes=workbook(report,true);
  const rows=sheets(bytes);
  const sum=items.reduce((s,r)=>s+r.amount,0);
  assert.equal(Number(rows(0).find(r=>r[0]==="ثوانٍ نشطة")![1]),sum);
  for(const [sheet,size,depth] of [[4,9,1],[5,90,2],[6,717,10]]) {
    const expected=new Map<string,number>();
    index.forEach(({num},i)=>{
      const key=num.split(".").slice(0,depth).join(".");
      expected.set(key,(expected.get(key)??0)+items[i].amount);
    });
    const data=rows(sheet).slice(2);
    assert.equal(data.length,size);
    assert.equal(new Set(data.map(r=>r[0])).size,size);
    assert.deepEqual(new Map(data.map(r=>[r[0],Number(r[2])])),expected);
    assert.equal(data.reduce((s,r)=>s+Number(r[2]),0),sum);
  }
  if(process.env.TEST_XLSX_OUT) writeFileSync(process.env.TEST_XLSX_OUT,bytes,{flag:"wx"});
});

test("XLSX: all matching records only, boundaries included, previous period separate",()=>{
  const selected=index.filter((_,i)=>i%4===0);
  const current=selected.flatMap(s=>[metric(s.slug,3),metric(s.slug,4,period.endDate)]);
  const past=[metric(index[1].slug,20,"2026-11-25")];
  const rows=sheets(workbook(reportForPeriod(period,[...current,...past,metric(index[2].slug,5,"2026-10-26"),metric(index[3].slug,11,"2026-12-26")]),true));
  const data=rows(6).slice(2);
  assert.equal(data.length,selected.length);
  assert.deepEqual(data.map(r=>r[0]).sort(),selected.map(s=>s.num).sort());
  assert.ok(data.every(r=>r[2]==="7"));
  assert.deepEqual(rows(0).find(r=>r[0]==="ثوانٍ نشطة")!.slice(1,3),[String(7*selected.length),"20"]);
});

test("two campaign codes share a source window only once in report and XLSX",()=>{
  const window={name:"sample",start:"2026-12-01",end:"2026-12-10"};
  const rows=["2026-11-30","2026-12-01","2026-12-10","2026-12-11"].map((day,i)=>({
    ...metric("",i+1,day),kind:"visit",campaign:["","a","b",""][i]+"|facebook|social"
  }));
  const r=summarize(period,rows,[],undefined,{a:window,b:window});
  assert.equal(r.sourceWindows.length,1);
  assert.deepEqual(r.sourceWindows[0].phases,{before:1,during:5,after:4});
  assert.equal(r.campaigns.find(c=>c.code==="a")?.counts.visit,2);
  assert.equal(r.campaigns.find(c=>c.code==="b")?.counts.visit,3);
  const sheet=sheets(workbook(r,true))(3).slice(2);
  assert.deepEqual(sheet.filter(row=>row[17]).map(row=>row.slice(17)),[["facebook",window.start,window.end,"1","5","4"]]);
});

for (const missing of ["none","overview","visitors","events","sources","countries","daily","daily-events","pages","realtime","all"]) {
  test("GA4 collector: "+missing,async()=>{
    const result=await collectReports(period,"test",async name=>
      name===missing||missing==="all" ? {res:null,error:new Error("fixture")} :
        {res:{rows:[]},error:null},async()=>["all","realtime"].includes(missing)?null:0);
    if(missing==="all") return assert.equal(result.state,"error");
    assert.equal(result.state,"ok");
    assert.deepEqual(result.data.partialFailures,missing==="none"?[]:[missing==="daily-events"?"dailyEvents":missing]);
    if(missing!=="overview") assert.equal(result.data.overview.sessions,0);
    if(missing!=="visitors") assert.equal(result.data.visitors.today,0);
    if(missing!=="events") assert.equal(result.data.overview.chapterOpen,0);
    assert.equal(result.data.realtimeActiveUsers,missing==="realtime"?null:0);
  });
}
