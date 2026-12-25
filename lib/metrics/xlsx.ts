import "server-only";
import AdmZip from "adm-zip";
import type { ReadingReport } from "./report";

type Cell = string | number | undefined | null;
const ns = "http://schemas.openxmlformats.org";
const main = ns + "/spreadsheetml/2006/main";
const rel = ns + "/officeDocument/2006/relationships";
const pkg = ns + "/package/2006/relationships";
const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
function xml(s: string) {
  return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
function excerpt(text: string) {
  return text.length > 32767 ? text.slice(0, 32700) + "… [النص الكامل في لوحة الإدارة]" : text;
}
function sheet(rows: Cell[][]) {
  const data = rows.map(row => "<row>" + row.map(v => typeof v === "number"
    ? '<c t="n"><v>' + v + '</v></c>'
    : '<c t="inlineStr"><is><t xml:space="preserve">' + xml((v ?? "غير متاح").slice(0, 32767)) + "</t></is></c>").join("") + "</row>").join("");
  return '<worksheet xmlns="' + main + '"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><cols><col min="1" max="12" width="26" customWidth="1"/></cols><sheetData>' + data + "</sheetData></worksheet>";
}

export function workbook(r: ReadingReport, demo = false) {
  const tabs: Record<string, Cell[][]> = {
    "المؤشرات": [
      ["بدء الفترة", r.period.startDate], ["نهايتها", r.period.endDate], ["إصدار المتن",r.edition],
      ["مصدر البيانات", demo ? "بيانات اصطناعية للتجربة" : "القياس المحلي الاختياري"], ["أول تسجيل", r.first], ["وقت الجلب", r.generated],
      ["بداية المقارنة",r.previous.gte], ["نهاية المقارنة غير شاملة",r.previous.lt],
      ["المؤشر","الحالي","السابق"], ...Object.entries(r.labels).map(([k,v]) => [v, r.totals[k], r.prior[k]]),
    ],
    "النصوص": [["البداية","النهاية","العنوان","الموضع","الكلمات","المرات","المقتطف"],
      ...r.quotes.map(q => [q.num,q.end,q.title,q.span,q.words,q.amount,excerpt(q.text)])],
    "النسخ اليومي": [["اليوم","المبحث","النوع","النص","العدد","المسار"],
      ...r.quotes.flatMap(q => Object.entries(q.days).sort().map(([day,n]) => [day,q.num,q.category,excerpt(q.text),n,q.href]))],
    "الحملات": [["الحملة والمصدر والوسيط","الزيارات","المتفاعلة","نقر التحميل","طلبات التحويل"],
      ...r.campaigns.map(c => [c.name,c.counts.visit,c.counts.reader,c.counts.downloadClick,c.counts.downloadRequest])],
  };
  for (const [title, rows] of [["الأبواب",r.books],["الصفحات",r.pages],["الوحدات",r.sections]] as const) {
    tabs[title] = [["الرقم","العنوان","الثواني","الظهور","تفاعل الوحدة","فتح الصفحة","تفاعل الصفحة","بلوغ النهاية","التحديد","البحث كاملًا","نسخ المحتوى","نقر رابط مبحث"],
      ...rows.map(x => [x.num,x.title,x.counts.active,x.counts.seen,x.counts.unitEngaged,x.counts.open,x.counts.engaged,x.counts.finish,x.counts.selection,x.counts.full,x.counts.copies,x.counts.jump])];
  }
  const zip = new AdmZip();
  const add = (file: string, content: string) => zip.addFile(file, Buffer.from(content));
  const names = Object.keys(tabs);
  add("_rels/.rels", `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  add("xl/workbook.xml", `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>` +
    names.map((name,i) => `<sheet name="${name}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("") + "</sheets></workbook>");
  add("xl/_rels/workbook.xml.rels", `<Relationships xmlns="${pkg}">` +
    names.map((_,i) => `<Relationship Id="rId${i+1}" Type="${rel}/worksheet" Target="worksheets/s${i}.xml"/>`).join("") + "</Relationships>");
  add("[Content_Types].xml", `<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/>` +
    names.map((_,i) => `<Override PartName="/xl/worksheets/s${i}.xml" ContentType="${mime}worksheet+xml"/>`).join("") + "</Types>");
  names.forEach((name,i) => add("xl/worksheets/s" + i + ".xml", sheet(tabs[name])));
  return zip.toBuffer();
}
