import "server-only";
import { bookIndex, quotation } from "./book";
import { prisma } from "../prisma";
import { shiftIsoDate, type AnalyticsPeriod } from "../../interfaces/analytics";

type Counts = Record<string, number>;
type Row = { unit: string; kind: string; campaign: string; span: string; amount: number };
export const labels: Record<string, string> = {
  visit: "زيارات التبويب", reader: "زيارات متفاعلة", open: "فتح صفحات القراءة",
  engaged: "تفاعل مع صفحة", active: "ثوانٍ نشطة", seen: "ظهور وحدة",
  unitEngaged: "تفاعل مع وحدة", quarter: "تغطية الربع", half: "تغطية النصف",
  threeQuarter: "تغطية ثلاثة أرباع", finish: "بلوغ النهاية",
  next: "نقر التالي", prev: "نقر السابق", selection: "نسخ محدد", full: "نسخ البحث",
  reference: "نسخ المرجع", downloadClick: "نقر التحميل", downloadRequest: "طلب التحويل",
  toc: "الفهرس العام", subject: "فهرس الموضوعات", sidebar: "الفهرس الجانبي",
  search: "بحث بنتائج", noResults: "بحث بلا نتائج",
};
function add(map: Map<string, Counts>, key: string, field: string, amount: number) {
  const values = map.get(key) ?? {};
  values[field] = (values[field] ?? 0) + amount;
  map.set(key, values);
}

export function aggregate(rows: Row[]) {
  const { units } = bookIndex();
  const totals: Counts = {};
  const campaigns = new Map<string, Counts>();
  const pages = new Map<string, Counts>();
  const sections = new Map<string, Counts>();
  const books = new Map<string, Counts>();
  const quotes = [];
  for (const { unit, kind, campaign, span, amount } of rows) {
    totals[kind] = (totals[kind] ?? 0) + amount;
    const meta = units.get(unit);
    if (kind === "selection") {
      if (amount < 10 || !meta) continue;
      const q = quotation(span);
      if (q) quotes.push({ span, amount, ...q, title: meta.title, num: meta.num, end: units.get(q.last)?.num });
      continue;
    }
    if (kind === "full" || kind === "reference") continue;
    if (["visit", "reader", "engaged", "downloadClick", "downloadRequest", "next"].includes(kind)) {
      add(campaigns, campaign || "غير منسوب", kind, amount);
    }
    if (!meta) continue;
    add(pages, meta.page, kind, amount);
    add(books, meta.num.split(".")[0], kind, amount);
    if (["seen", "unitEngaged", "active"].includes(kind)) add(sections, unit, kind, amount);
  }
  function ranked(map: Map<string, Counts>) {
    return Array.from(map, ([key, counts]) => ({
      key, title: units.get(key)?.title ?? (key === "pre" ? "المقدّمات" : key === "post" ? "خاتمة الكتاب" : "الباب " + key),
      num: units.get(key)?.num ?? "", counts,
    })).sort((a,b) => (b.counts.active ?? 0) - (a.counts.active ?? 0));
  }
  return {
    totals, sections: ranked(sections), pages: ranked(pages), books: ranked(books),
    campaigns: Array.from(campaigns, ([name, counts]) => ({ name, counts })),
    quotes: quotes.sort((a,b) => b.amount - a.amount),
  };
}

export async function readingReport(period: AnalyticsPeriod) {
  const { edition } = bookIndex();
  const days = 1 + Math.round((Date.parse(period.endDate) - Date.parse(period.startDate)) / 86400000);
  const previous = { gte: shiftIsoDate(period.startDate, -days), lt: period.startDate };
  const where = { edition, day: { gte: period.startDate, lte: period.endDate } };
  const [first, grouped, before, series] = await Promise.all([
    prisma.readingMetric.findFirst({ where: { edition }, orderBy: { day: "asc" }, select: { day: true } }),
    prisma.readingMetric.groupBy({ by: ["kind","unit","campaign","span"], where, _sum: { amount: true } }),
    prisma.readingMetric.groupBy({ by: ["kind"], where: { edition, day: previous }, _sum: { amount: true } }),
    prisma.readingMetric.groupBy({ by: ["day"], where: { ...where, kind: "engaged" }, _sum: { amount: true }, orderBy: { day: "asc" } }),
  ]);
  return {
    ...aggregate(grouped.map(row => ({ ...row, amount: row._sum.amount ?? 0 }))),
    labels, edition, first: first?.day, period, generated: new Date().toISOString(),
    previous, prior: Object.fromEntries(before.map(r => [r.kind, r._sum.amount])),
    series: series.map(r => ({ date: r.day, value: r._sum.amount ?? 0 })),
  };
}

export type ReadingReport = Awaited<ReturnType<typeof readingReport>>;
