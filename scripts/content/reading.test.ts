import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { indexTitles, rankResults, sectionNumber } from "../../features/search/titles";
import type { SearchDoc } from "../../features/search/types";
import { encodeArabicSearch } from "../../lib/arabic";
import { getAdjacentChapters, getBabs, getBookSections, getStats, getToc } from "../../lib/content";
import { readingDuration } from "../../lib/reading";

test("each opening belongs to its own book in both reading and search", () => {
  const docs: SearchDoc[] = JSON.parse(readFileSync("public/search-docs.json", "utf8"));
  const titles = indexTitles(docs);
  assert.equal(getBabs().length, 7);
  for (const book of getBabs()) {
    const n = book.number;
    const prefix = book.title.split(": ");
    if (n === 1) prefix.unshift("بسم الله الرحمن الرحيم");
    const first = getBookSections(n)[0];
    assert.equal(first.num, n + ".0");
    assert.deepEqual(first.blocks.slice(0, prefix.length).map(b => b.text), prefix);
    const previous = getBookSections(n - 1).at(-1)!;
    assert.notEqual(previous.blocks.at(-1)?.text, book.titleOnly);
    const doc = docs.find(d => d.n === first.num)!;
    assert.ok(doc.c.startsWith(prefix.join(" ")));
    assert.ok(!docs.find(d => d.n === previous.num)!.c.endsWith(book.titleOnly));
    const exact = titles.get(encodeArabicSearch(book.titleOnly).join(" ")) ?? [];
    assert.deepEqual(rankResults(exact, [docs[0], doc], 3), [doc, docs[0]]);
  }
});

test("continuous reading follows the entire table of contents in both directions", () => {
  const pages = getToc().flatMap(b => b.sections);
  assert.equal(pages[0].slug, "pre-0");
  assert.equal(pages.at(-1)?.slug, "post-0");
  assert.equal(new Set(pages.map(p => p.slug)).size, pages.length);
  pages.forEach((p, i) => {
    const { prev, next } = getAdjacentChapters(p.bookNumber, p.slug);
    assert.equal(prev?.slug, pages[i - 1]?.slug);
    assert.equal(next?.slug, pages[i + 1]?.slug);
  });
});

test("round once for the whole book and use Arabic minute forms", () => {
  const stats = getStats();
  assert.equal(stats.readingTimeMinutes, Math.round(stats.words / 180));
  assert.deepEqual([1, 2, 3, 10, 11].map(readingDuration),
    ["دقيقة واحدة", "دقيقتان", "3 دقائق", "10 دقائق", "11 دقيقة"]);
});

test("dotted section numbers support both Arabic digit sets without matching text", () => {
  for (const q of ["1.2.5", "١.٢.٥", "۱٫۲٫۵", " ١ . 2 . ٥ "]) {
    assert.equal(sectionNumber(q), "1.2.5");
  }
  assert.equal(sectionNumber("٥.٩.٢"), "5.9.2");
  for (const q of ["1.2.", "1..2", "5", "المبحث 1.2.5", "خاتمة الكتاب"]) {
    assert.equal(sectionNumber(q), undefined);
  }
});

test("reading edition resolves exact UTF-16 spans and rejects unrelated inputs", async () => {
  const { bookIndex, quotation } = await import("../../lib/metrics/book");
  const { validateMetric } = await import("../../lib/metrics/store");
  const { edition, sequence, paragraphs } = bookIndex();
  const first = sequence.indexOf("1-0:0:0");
  assert.ok(first >= 0);
  const a = sequence[first], b = sequence[first + 1];
  const span = a + "@0~" + b + "@3";
  assert.equal(quotation(span)?.text, paragraphs.get(a)!.text + "\n" + paragraphs.get(b)!.text.slice(0, 3));
  assert.equal(quotation(a + "@0~" + a + "@999999"), undefined);
  const event = { edition, id: crypto.randomUUID(), kind: "selection", unit: "1-0", span };
  assert.ok(validateMetric(event));
  for (const change of [{ edition: "old" }, { unit: "9-9" }, { text: "private" }, { amount: 2 }, { kind: "downloadRequest" }]) {
    assert.equal(validateMetric({ ...event, ...change }), undefined);
  }
});

import { measurable, sessionReady, setVerified } from "../../lib/session-measurement";

test("measurement requires a verified guest or reader and stops on invalidation", () => {
  assert.equal(sessionReady(), false);
  for (const account of [undefined, {}, {role: "user"}, {role: "admin", id: "1"}, {role: "other", id: "2"}]) {
    assert.equal(measurable(account), false);
  }
  assert.equal(measurable(null, true), false);
  assert.equal(measurable(null), true);
  assert.equal(measurable({role: "user", id: "1"}, true), true);
  setVerified(true);
  assert.equal(sessionReady(), true);
  setVerified(false);
  assert.equal(sessionReady(), false);
});

test("GA4 requires explicit, distinct destinations", async () => {
  const { measurementId, official } = await import("../../lib/analytics-environment");
  const live = "G-EXAMPLE123";
  assert.equal(measurementId("production", official, "", ""), "");
  assert.equal(measurementId("production", official, "", live), live);
  assert.equal(measurementId("preview", "preview.test", live, live), "");
  assert.equal(measurementId("preview", "preview.test", "G-EXAMPLE456", live), "G-EXAMPLE456");
  assert.equal(measurementId("production", "preview.test", "", live), "");
});

test("forwarding trust ends at the first untrusted hop from the protected edge", async () => {
  const { proxyAddress } = await import("../../lib/rate-limit");
  const read = (ip: string, trust = "10.0.0.0/8") => proxyAddress(new Headers({"x-forwarded-for":ip}),trust,false);
  assert.equal(read("192.0.2.1, 198.51.100.1, 10.1.1.1"), "198.51.100.1");
  assert.equal(read("192.0.2.1", ""), "unknown");
  assert.equal(read("192.0.2.1, invalid"), "unknown");
  assert.equal(read("::ffff:192.0.2.1", "edge"), "192.0.2.1");
  assert.equal(proxyAddress(new Headers(), "edge", false), "unknown");
  assert.equal(proxyAddress(new Headers({"x-forwarded-for":"192.0.2.1","x-vercel-forwarded-for":"2001:db8::1"}),"",true),"2001:db8::1");
});

test("edge keeps a single quota per observed peer and separates readers", async () => {
  const { proxyAddress, rateLimit } = await import("../../lib/rate-limit");
  const hit = (chain: string) => {
    const ip = proxyAddress(new Headers({"x-forwarded-for":chain}), "edge", false);
    return rateLimit("edge-test:" + ip, 2, 60000).ok;
  };
  assert.equal(hit("192.0.2.1"), true);
  assert.equal(hit("198.51.100.2, 192.0.2.1"), true);
  assert.equal(hit("198.51.100.3, 192.0.2.1"), false);
  assert.equal(hit("192.0.2.2"), true);
});
