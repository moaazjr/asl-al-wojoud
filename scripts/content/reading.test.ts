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

test("aggregate readings independently and show first copy", async () => {
  const { aggregate } = await import("../../lib/metrics/report");
  const row = { kind: "selection", unit: "1-0", campaign: "", span: "1-0:0:0@0~1-0:0:0@3", amount: 1 };
  assert.equal(aggregate([row]).quotes.length, 1);
  const report = aggregate([{ ...row, amount: 10 }, { ...row, unit: "1-1-3", kind: "active", span: "", amount: 15 }]);
  assert.equal(report.quotes[0].text, "بسم");
  assert.equal(report.sections[0].key, "1-1-3");
  assert.equal(report.pages[0].key, "1-1");
  assert.equal(report.books[0].counts.active, 15);
  assert.equal(report.campaigns.length, 0);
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

test("GA4 preview never falls back to the official destination", async () => {
  const { official, analyticsMode } = await import("../../lib/analytics-environment");
  assert.equal(analyticsMode("production", "preview", "https://" + official), "off");
  assert.equal(analyticsMode("preview", "preview", "https://" + official), "off");
});

test("campaign source uses exact domains and an allowlist", async () => {
  const { landing, sourceKey } = await import("../../lib/metrics/attribution");
  const resolve = (search: string, ref = "") => landing(search, ref, "example.test", ["trial"]);
  assert.equal(resolve("?utm_campaign=TRIAL&utm_source=fb&utm_medium=paid_social"), "trial|facebook|paid_social");
  assert.equal(resolve("?utm_campaign=other"), "");
  assert.equal(resolve("?utm_campaign=trial&utm_campaign=other"), "");
  assert.equal(resolve("", "https://l.instagram.com/post"), "|instagram|referral");
  assert.equal(resolve("", "https://facebook.com.invalid/"), "");
  assert.equal(resolve("", "https://example.test/toc"), null);
  assert.equal(sourceKey("trial|facebook|paid_social", ["trial"]), "trial|facebook|paid_social");
  assert.equal(sourceKey("trial|facebook|private", ["trial"]), "");
});

test("GA4 grouping rejects misleading substrings and recognizes Zenodo", async () => {
  const { groupSource } = await import("../../lib/ga4");
  assert.equal(groupSource("l.facebook.com"), "Facebook");
  assert.equal(groupSource("facebook.com.example.org"), "facebook.com.example.org");
  assert.equal(groupSource("zenodo.org"), "Zenodo");
  assert.equal(groupSource("notinstagram"), "notinstagram");
});

test("first word, daily totals, location and content rankings exclude reference clicks", async () => {
  const { aggregate } = await import("../../lib/metrics/report");
  const row = { unit: "1-1-3", kind: "selection", campaign: "", amount: 1, span: "1-1-3:0:0@0~1-1-3:0:0@2" };
  const report = aggregate([{ ...row, day: "2026-12-23" }, { ...row, day: "2026-12-24", amount: 2 },
    { ...row, kind: "full", span: "" }, { ...row, kind: "reference", unit: "1-1", span: "" }]);
  assert.equal(report.quotes.length, 1);
  assert.equal(report.quotes[0].category, "كلمة");
  assert.equal(report.quotes[0].href, "/1/1-1#quote-" + row.span);
  assert.deepEqual(report.quotes[0].days, {"2026-12-23": 1, "2026-12-24": 2});
  for (const ranking of [report.sections,report.pages,report.books]) {
    assert.equal(ranking[0].counts.copies, 4);
    assert.equal(ranking[0].counts.selection, 3);
  }
  assert.equal(report.totals.reference, 1);
  assert.equal(report.campaigns.length, 0);
});

test("passage links resolve to actual chapter paths including long same-page selections", async () => {
  const { bookIndex, quotation } = await import("../../lib/metrics/book");
  const { getAllChapterSlugs } = await import("../../lib/content");
  const paths = new Set(getAllChapterSlugs().map(x => "/" + x.bookNumber + "/" + x.slug));
  const { sequence, paragraphs } = bookIndex();
  const visited = new Set();
  for (const key of sequence) {
    const p = paragraphs.get(key)!;
    if (visited.has(p.unit) || !p.text.trim()) continue;
    const q = quotation(key + "@0~" + key + "@" + p.text.length);
    assert.ok(q && paths.has(q.href.split("#")[0]), key);
    visited.add(p.unit);
  }
  assert.ok(visited.size > 600);
  const keys = sequence.filter(key => key.startsWith("3-3-") || key.startsWith("3-3:"));
  assert.ok(quotation(keys[0] + "@0~" + keys[510] + "@1"));
  assert.equal(quotation(sequence[0] + "@0~" + keys[510] + "@1"), undefined);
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

test("preview reports cover legacy and local metrics without mixing production", async () => {
  const { previewAnalytics, previewReading, canPreviewReports } = await import("../../lib/metrics/demo");
  const period = { startDate: "2026-12-01", endDate: "2026-12-07", key: "custom" } as const;
  const report = previewAnalytics(period);
  assert.equal(canPreviewReports(), process.env.VERCEL_ENV === "preview" && process.env.NEXT_PUBLIC_ANALYTICS_ENV === "preview");
  assert.equal(report.ga4.state, "ok");
  assert.equal(report.ga4.data.daily.length,7);
  assert.equal(report.comments?.daily.length,7);
  for (const list of [report.ga4.data.topPages,report.ga4.data.topSections,report.ga4.data.topChapters,report.ga4.data.countries,report.ga4.data.sources,report.ga4.data.rawSources]) assert.ok(list.length);
  const local = previewReading(period);
  assert.equal(local.series.length,7);
  assert.ok(local.quotes.length > 7);
  assert.equal(local.totals.selection,local.quotes.reduce((sum,q)=>sum+q.amount,0));
  assert.ok(Object.values(local.totals).every(Number.isFinite));
});

test("author review: calendar, audience totals, all levels and phase consistency",async()=>{
  const {previewAnalytics,previewReading}=await import("../../lib/metrics/demo");
  const period={key:"custom",startDate:"2026-11-26",endDate:"2026-12-25"} as const;
  const {comments,ga4}=previewAnalytics(period);
  assert.equal(ga4.state,"ok");
  const ga=ga4.data;
  assert.ok(comments);
  assert.equal(comments.total,comments.approved+comments.pending+comments.rejected);
  assert.equal(comments.submittedInPeriod,comments.daily.reduce((s,d)=>s+d.value,0));
  for (const r of [...ga.audience.map(a=>a.rows),ga.sources,ga.rawSources]) assert.equal(r.reduce((s,d)=>s+d.value,0),ga.overview.sessions);
  assert.equal(new Set(ga.audience.map(a=>a.rows[0].value)).size,6);
  assert.ok(ga.daily.some(d=>!d.activeUsers));
  const report=previewReading(period);
  assert.equal(report.previous.lt,period.startDate);
  assert.equal(report.previous.gte,"2026-10-27");
  assert.deepEqual(report.books.map(b=>b.num).sort(),["1","2","3","4","5","6","7"]);
  for (const rows of [report.books,report.pages,report.sections]) {
    assert.equal(new Set(rows.map(r=>r.num)).size,rows.length);
    for(const k of ["active","selection","full","seen","jump"]) assert.equal(rows.reduce((s,r)=>s+(r.counts[k]??0),0),report.totals[k]);
  }
  for(const c of report.campaigns.filter(c=>c.info)) {
    const window=report.sourceWindows.find(w=>w.source===c.source && w.start===c.info?.start && w.end===c.info?.end);
    assert.ok(window);
    assert.equal(Object.values(window.phases).reduce((a,b)=>a+b,0),report.sources.find(s=>s.key===c.source)?.counts.visit);
    assert.ok(c.costVisit);
  }
  const changes=Object.keys(report.totals).map(k=>Math.sign(report.totals[k]-report.prior[k]));
  assert.deepEqual(new Set(changes),new Set([-1,0,1]));
});

test("search only accepts approved IDs or the anonymous bucket",async()=>{
  const {validateMetric}=await import("../../lib/metrics/store");
  const {bookIndex}=await import("../../lib/metrics/book");
  const {termCode}=await import("../../lib/metrics/terms");
  const input={kind:"search",edition:bookIndex().edition,id:crypto.randomUUID()};
  assert.equal(termCode("name@example.test"),"other");
  assert.ok(validateMetric({...input,span:"other"}));
  assert.equal(validateMetric({...input,span:"name@example.test"}),undefined);
  assert.equal(validateMetric({...input,kind:"searchOpen",span:""}),undefined);
});
