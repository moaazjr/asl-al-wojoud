import "server-only";
import { createHash } from "node:crypto";
import { getBookSections, getToc } from "../content";
import { toUthmaniQuranSpans } from "../quran-uthmani";
import { openingLength } from "../reading";

function indexBook() {
  const units = new Map<string, { num: string; title: string; page: string }>();
  const paragraphs = new Map<string, { index: number; text: string; unit: string }>();
  const sequence: string[] = [];
  for (const book of getToc()) {
    for (const s of getBookSections(book.number)) {
      units.set(s.slug, { num: s.num, title: s.title, page: s.slug.split("-").slice(0, 2).join("-") });
      s.blocks.forEach((b, i) => {
        (b.items ?? [b.text]).forEach((value, j) => {
          const key = [s.slug, i, j].join(":");
          const text = i < openingLength(s.num) ? value : toUthmaniQuranSpans(value);
          paragraphs.set(key, { index: sequence.length, text, unit: s.slug });
          sequence.push(key);
        });
      });
    }
  }
  const edition = createHash("sha256").update(JSON.stringify([[...units], [...paragraphs]])).digest("hex");
  return { units, paragraphs, sequence, edition };
}

let cached: ReturnType<typeof indexBook> | undefined;
export function bookIndex() {
  return cached ??= indexBook();
}

export function quotation(span: string) {
  const { paragraphs, sequence, units } = bookIndex();
  const match = /^([a-z0-9-]+:\d+:\d+)@(\d{1,6})~([a-z0-9-]+:\d+:\d+)@(\d{1,6})$/.exec(span);
  if (!match) return;
  const first = paragraphs.get(match[1]);
  const last = paragraphs.get(match[3]);
  if (!first || !last || first.index > last.index ||
      units.get(first.unit)?.page !== units.get(last.unit)?.page) return;
  const start = Number(match[2]), end = Number(match[4]);
  if (start >= first.text.length || end < 1 || end > last.text.length ||
    (first === last && start >= end)) return;
  if (/[\uDC00-\uDFFF]/.test(first.text[start]) || /[\uDC00-\uDFFF]/.test(last.text[end] ?? "")) return;
  const text = sequence.slice(first.index, last.index + 1).map(key => {
    const p = paragraphs.get(key)!;
    return p.text.slice(p === first ? start : 0, p === last ? end : undefined);
  }).join("\n");
  if (!text.trim()) return;
  const words = text.trim().split(/\s+/).length;
  const category = words === 1 ? "كلمة" :
    (first !== last || text.trim() === first.text.trim()) ? "فقرة أو أكثر" :
    /[.؟!…]$/u.test(text.trim()) ? "جملة محتملة" : words <= 3 ? "مصطلح محتمل" : "عبارة";
  const page = units.get(first.unit)!.page;
  const book = page.startsWith("pre-") ? "0" : page.startsWith("post-") ? "8" : page.split("-")[0];
  return { unit: first.unit, last: last.unit, text, words, category, href: "/" + book + "/" + page + "#quote-" + span };
}
