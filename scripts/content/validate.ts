import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import FlexSearchModule from "flexsearch";
import { encodeArabicSearch, normalizeArabic } from "../../lib/arabic";
import { sectionHash, type LastmodMap } from "../../lib/content-lastmod";
import { BACK_MATTER_BOOK, countWords, generateContent, serializeContent } from "../parse-docx";
import {
  DOCX_REL,
  ROOT,
  countDiacritics,
  gitRefExists,
  loadSections,
  parseArgs,
  quranQuotes,
  sectionParagraphs,
  stripDiacritics,
  type Section,
} from "./lib";

const { flags } = parseArgs(process.argv.slice(2));
const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => warnings.push(m);
const lf = (s: string) => s.replace(/\r\n/g, "\n");

const CONTENT_FILES = [
  ...Array.from({ length: BACK_MATTER_BOOK + 1 }, (_, n) => `data/generated/book-${n}.json`),
  "data/generated/toc.json",
  "data/generated/index.json",
  "data/generated/lastmod.json",
  "public/search-docs.json",
];
const CONTENT_SCOPE = (f: string) =>
  f === DOCX_REL || f.startsWith("data/generated/") || f === "public/search-docs.json" || f.startsWith("edits/");

function step(title: string) {
  console.log(`- ${title}`);
}

step("UTF-8 encoding and Arabic text integrity");
const decoder = new TextDecoder("utf-8", { fatal: true });
for (const rel of [...CONTENT_FILES, "فهرس_الموضوعات.json"]) {
  let text: string;
  try {
    text = decoder.decode(readFileSync(resolve(ROOT, rel)));
  } catch {
    err(`${rel}: not valid UTF-8`);
    continue;
  }
  if (text.includes("�")) err(`${rel}: contains the replacement character U+FFFD (broken encoding)`);
  if (/[ØÙ][\u0080-¿]|Ã[\u0080-¿]/.test(text)) err(`${rel}: looks like mis-decoded Arabic (mojibake)`);
  try {
    JSON.parse(text);
  } catch {
    err(`${rel}: invalid JSON`);
  }
}

const sections = loadSections();
const all = (s: Section) => [s.title, ...sectionParagraphs(s)];
for (const s of sections) {
  for (const t of all(s)) {
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(t)) err(`${s.num}: control character in text`);
    if (/&(amp|lt|gt|quot|apos|#\d+);/.test(t)) err(`${s.num}: undecoded XML entity in text`);
  }
}

step("Generated files match the DOCX source");
const generated = generateContent();
for (const [rel, body] of Object.entries(serializeContent(generated))) {
  if (lf(readFileSync(resolve(ROOT, rel), "utf8")) !== body) {
    err(`${rel} is out of date with ${DOCX_REL}; run "npm run parse" and commit the result`);
  }
}
const lastmod = JSON.parse(readFileSync(resolve(ROOT, "data/generated/lastmod.json"), "utf8")) as LastmodMap;
for (const s of generated.allSections) {
  if (lastmod[s.slug]?.hash !== sectionHash(s)) err(`lastmod.json: entry for ${s.slug} is stale; run "npm run parse"`);
}

step("Section numbering, tree, index and search docs agree");
const toc = JSON.parse(readFileSync(resolve(ROOT, "data/generated/toc.json"), "utf8")) as {
  number: number;
  sections: { num: string; slug: string; children: unknown[] }[];
}[];
const tocNums: string[] = [];
const walk = (n: { num: string; slug: string; children: unknown[] }) => {
  tocNums.push(n.num);
  (n.children as typeof n[]).forEach(walk);
};
toc.forEach((b) => b.sections.forEach(walk));
const index = JSON.parse(readFileSync(resolve(ROOT, "data/generated/index.json"), "utf8")) as {
  num: string;
  slug: string;
  wordCount: number;
  prev?: { slug: string };
  next?: { slug: string };
}[];
const searchDocs = JSON.parse(readFileSync(resolve(ROOT, "public/search-docs.json"), "utf8")) as {
  n: string;
  s: string;
  t: string;
  c: string;
}[];
const nums = sections.map((s) => s.num);
if (new Set(nums).size !== nums.length) err("duplicate section numbers");
if (new Set(sections.map((s) => s.slug)).size !== sections.length) err("duplicate section slugs");
if (tocNums.join() !== nums.join()) err("toc.json and book-*.json differ in order or sections");
if (index.map((x) => x.num).join() !== nums.join()) err("index.json order or sections differ from book-*.json");
if (searchDocs.map((d) => d.n).join() !== nums.join()) err("search-docs.json sections differ from book-*.json");

const numSet = new Set(nums);
const numeric = (n: string) => /^\d+(\.\d+)+$/.test(n);
const children = new Map<string, number[]>();
for (const s of sections) {
  if (s.slug !== s.num.replace(/\./g, "-")) err(`${s.num}: slug ${s.slug} does not match its number`);
  if (!numeric(s.num)) continue;
  const parts = s.num.split(".");
  const parent = parts.slice(0, -1).join(".");
  if (parts.length > 2 && !numSet.has(parent)) {
    err(`${s.num}: parent section ${parent} does not exist`);
  }
  const list = children.get(parent) ?? [];
  list.push(Number(parts.at(-1)));
  children.set(parent, list);
}
for (const [parent, list] of children) {
  const sorted = [...list].sort((a, b) => a - b);
  const first = sorted[0] === 0 ? 0 : 1;
  if (sorted.some((v, i) => v !== i + first)) {
    err(`${parent}.x: numbering gap, jump or repeat (${sorted.join(", ")})`);
  }
  const inOrder = list.every((v, i) => i === 0 || v > list[i - 1]);
  if (!inOrder) err(`${parent}.x: sections out of order (${list.join(", ")})`);
}

index.forEach((x, i) => {
  if (i > 0 && x.prev?.slug !== index[i - 1].slug) err(`index.json: wrong prev link on ${x.num}`);
  if (i < index.length - 1 && x.next?.slug !== index[i + 1].slug) err(`index.json: wrong next link on ${x.num}`);
});

step("Statistics and search index match the content");
const byNum = new Map(sections.map((s) => [s.num, s]));
for (const s of sections) {
  const words = countWords(s.blocks);
  if (s.wordCount !== words) err(`${s.num}: wordCount ${s.wordCount} should be ${words}`);
  if (s.readingTime !== Math.max(1, Math.round(words / 180))) err(`${s.num}: readingTime is stale`);
  if (index.find((x) => x.num === s.num)?.wordCount !== s.wordCount) err(`index.json: wordCount differs for ${s.num}`);
}
for (const d of searchDocs) {
  const s = byNum.get(d.n);
  if (!s) continue;
  const content = s.blocks.map((b) => (b.items ? b.items.join(" ") : b.text)).join(" ");
  if (d.c !== content || d.t !== s.title || d.s !== s.slug) err(`search-docs.json: entry for ${s.num} does not match the section`);
}
const totalWords = sections.reduce((a, s) => a + s.wordCount, 0);

step("Subject index titles, order and links match existing sections");
const subjects = JSON.parse(readFileSync(resolve(ROOT, "فهرس_الموضوعات.json"), "utf8")) as {
  num?: string;
  title?: string;
  level?: number;
  link?: string;
}[];
const subjectNumbers = new Set<string>();
let previousSubjectPosition = -1;
for (const e of subjects) {
  if (!e.num) continue;
  const section = byNum.get(e.num);
  if (!section) {
    err(`فهرس_الموضوعات.json: entry ${e.num} has no matching section`);
    continue;
  }
  if (subjectNumbers.has(e.num)) err(`فهرس_الموضوعات.json: duplicate entry ${e.num}`);
  subjectNumbers.add(e.num);
  const position = nums.indexOf(e.num);
  if (position <= previousSubjectPosition) err(`فهرس_الموضوعات.json: entry ${e.num} is out of order`);
  previousSubjectPosition = position;
  if (e.level !== section.level) err(`فهرس_الموضوعات.json: level for ${e.num} differs from source`);
  if (e.title !== section.title) err(`فهرس_الموضوعات.json: title for ${e.num} differs from source`);
  const parts = e.num.split(".");
  const chapter = parts.slice(0, 2).join("-");
  const path = `/${parts[0]}/${chapter}`;
  const anchors = parts.length > 2
    ? [`${path}#${section.slug}`, `${path}#toc-${section.slug}`]
    : [path];
  if (!e.link || !anchors.includes(e.link)) err(`فهرس_الموضوعات.json: invalid destination for ${e.num}`);
}

step("Book boundary sections and navigation");
const prelude = byNum.get("pre.2");
const conclusion = byNum.get("post.0");
if (!prelude || prelude.title !== "تمهيد" || prelude.bookNumber !== 0 || !prelude.blocks.length ||
    nums.indexOf("pre.2") !== nums.indexOf("pre.1") + 1) err("missing or misplaced book prelude");
if (!conclusion || conclusion.title !== "خاتمة الكتاب" || conclusion.bookNumber !== BACK_MATTER_BOOK ||
    !conclusion.blocks.length || nums.at(-1) !== "post.0") err("missing or misplaced book conclusion");

step("Quran quotation brackets");
for (const s of sections) {
  for (const p of sectionParagraphs(s)) {
    if ((p.match(/﴿/g) ?? []).length !== (p.match(/﴾/g) ?? []).length) {
      err(`${s.num}: unbalanced ﴿ ﴾ in a paragraph`);
    }
  }
}

let baseRef = typeof flags.base === "string" ? flags.base : undefined;
if (!baseRef && !flags["no-base"] && gitRefExists("origin/main")) baseRef = "origin/main";

if (baseRef) {
  if (!gitRefExists(baseRef)) {
    err(`base ref ${baseRef} not found (fetch it first: git fetch origin main)`);
  } else {
    step(`Changes compared with ${baseRef}`);
    const base = loadSections(baseRef);
    const baseByNum = new Map(base.map((s) => [s.num, s]));
    const added = nums.filter((n) => !baseByNum.has(n));
    const removed = base.map((s) => s.num).filter((n) => !numSet.has(n));
    if (added.length || removed.length) {
      const msg = `sections added: [${added.join(", ")}], removed: [${removed.join(", ")}]`;
      const restoredBookBoundaries = removed.length === 0 && added.length === 2
        && added.includes("pre.2") && added.includes("post.0")
        && byNum.get("pre.2")?.title === "تمهيد"
        && byNum.get("post.0")?.title === "خاتمة الكتاب";
      if (restoredBookBoundaries || flags["allow-structure"]) warn(msg);
      else err(`${msg} (pass --allow-structure if this is intended)`);
    }

    const changed = sections.filter((s) => {
      const b = baseByNum.get(s.num);
      return b && sectionHash(b) !== sectionHash(s);
    });

    const allHeadParas = sections.flatMap((s) => sectionParagraphs(s).map((t) => ({ num: s.num, t })));
    const normCount = new Map<string, number>();
    for (const { t } of allHeadParas) {
      const k = normalizeArabic(t);
      normCount.set(k, (normCount.get(k) ?? 0) + 1);
    }
    const baseNormCount = new Map<string, number>();
    for (const s of base) for (const t of sectionParagraphs(s)) {
      const k = normalizeArabic(t);
      baseNormCount.set(k, (baseNormCount.get(k) ?? 0) + 1);
    }

    const grams = (t: string) => {
      const w = normalizeArabic(t).split(/\s+/).filter(Boolean);
      const g = new Set<string>();
      for (let i = 0; i + 3 <= w.length; i++) g.add(w.slice(i, i + 3).join(" "));
      return g;
    };
    const overlap = (a: Set<string>, b: Set<string>) => {
      if (!a.size || !b.size) return 0;
      let n = 0;
      for (const x of a) if (b.has(x)) n++;
      return n / Math.min(a.size, b.size);
    };

    const newParagraphs: { num: string; t: string }[] = [];
    for (const s of changed) {
      const b = baseByNum.get(s.num)!;
      const headParas = sectionParagraphs(s);
      const baseParas = sectionParagraphs(b);
      const baseSet = new Set(baseParas);
      const headSet = new Set(headParas);
      const gone = baseParas.filter((p) => !headSet.has(p));
      const fresh = headParas.filter((p) => !baseSet.has(p));
      console.log(`\n  ${s.num} — ${s.title}: ${fresh.length} new/changed, ${gone.length} removed/replaced paragraph(s)`);
      const short = (p: string) => (p.length > 160 ? `${p.slice(0, 160)}…` : p);
      if (gone.length === fresh.length) {
        gone.forEach((a, i) => {
          const b = fresh[i];
          let pre = 0;
          while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
          let suf = 0;
          while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
          if (pre + suf > 40) {
            const ctx = (t: string) => `…${t.slice(Math.max(0, pre - 30), pre)}[${t.slice(pre, t.length - suf)}]${t.slice(t.length - suf, t.length - suf + 30)}…`;
            console.log(`    - ${ctx(a)}`);
            console.log(`    + ${ctx(b)}`);
          } else {
            console.log(`    - ${short(a)}`);
            console.log(`    + ${short(b)}`);
          }
        });
      } else {
        for (const p of gone) console.log(`    - ${short(p)}`);
        for (const p of fresh) console.log(`    + ${short(p)}`);
      }
      if (s.title !== b.title) console.log(`    title: «${b.title}» → «${s.title}»`);

      for (const p of fresh) {
        newParagraphs.push({ num: s.num, t: p });
        const k = normalizeArabic(p);
        if (k.length >= 40 && (normCount.get(k) ?? 0) > 1 && (normCount.get(k) ?? 0) > (baseNormCount.get(k) ?? 0)) {
          err(`${s.num}: a new paragraph duplicates existing text: «${p.slice(0, 80)}…»`);
        }
        const opens = (p.match(/﴿/g) ?? []).length;
        if (opens !== (p.match(/﴾/g) ?? []).length) err(`${s.num}: unbalanced ﴿ ﴾ in a new paragraph`);
        const g = grams(p);
        for (const other of headParas) {
          if (other === p) continue;
          const o = overlap(g, grams(other));
          if (o >= 0.5) {
            warn(`${s.num}: a new paragraph overlaps ${(o * 100).toFixed(0)}% with another paragraph in the same section: «${other.slice(0, 60)}…»`);
          }
        }
      }

      for (const p of gone) {
        const plain = stripDiacritics(p);
        for (const q of fresh) {
          if (stripDiacritics(q) === plain && countDiacritics(q) < countDiacritics(p)) {
            err(`${s.num}: diacritics were removed from a paragraph (${countDiacritics(p)} → ${countDiacritics(q)})`);
          }
        }
      }
      const headQuotes = new Set(headParas.flatMap(quranQuotes));
      for (const q of baseParas.flatMap(quranQuotes)) {
        if (headQuotes.has(q)) continue;
        const plain = stripDiacritics(q);
        const twin = [...headQuotes].find((h) => stripDiacritics(h) === plain);
        if (twin && countDiacritics(twin) < countDiacritics(q)) {
          err(`${s.num}: Quranic diacritics lost in ${q.slice(0, 50)}…`);
        }
      }
    }
    if (changed.length === 0) console.log("  no section content changed");

    if (newParagraphs.length) {
      step("New paragraphs are findable with the site search");
      const FlexSearch = FlexSearchModule as unknown as {
        Index: new (o: Record<string, unknown>) => { add(i: number, t: string): void; search(q: string, l: number): number[] };
      };
      const idx = new FlexSearch.Index({
        encode: encodeArabicSearch,
        tokenize: "forward",
        resolution: 9,
        fastUpdate: false,
        context: false,
      });
      searchDocs.forEach((d, i) => idx.add(i, `${d.t} ${d.t} ${d.c}`));
      for (const { num, t } of newParagraphs) {
        const words = normalizeArabic(t).replace(/[^\p{L}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 3);
        const query = words.slice(0, 5).join(" ");
        if (!query) continue;
        const limit = 50;
        const hits = idx.search(query, limit).map((i) => searchDocs[i]?.n);
        if (hits.includes(num)) continue;
        const queryTokens = encodeArabicSearch(query);
        const matchingSections = searchDocs.filter((d) => {
          const tokens = encodeArabicSearch(`${d.t} ${d.c}`);
          return queryTokens.every((q) => tokens.some((token) => token.startsWith(q)));
        }).length;
        if (matchingSections > limit) {
          const allHits = idx.search(query, searchDocs.length).map((i) => searchDocs[i]?.n);
          if (allHits.includes(num)) {
            console.log(`  ${num}: broad search query found with full result limit (${matchingSections} matching sections; query: ${query})`);
            continue;
          }
        }
        err(`${num}: new paragraph is not found by the site search (query: ${query})`);
      }
    }

    step("Files changed outside the content scope");
    const tracked = execFileSync("git", ["-c", "core.quotepath=false", "diff", "--name-only", baseRef], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const untracked = execFileSync("git", ["-c", "core.quotepath=false", "ls-files", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" });
    const files = [...new Set(`${tracked}\n${untracked}`.split("\n").map((f) => f.trim()).filter(Boolean))];
    const outside = files.filter((f) => !CONTENT_SCOPE(f));
    if (outside.length) {
      const msg = `files changed outside the book content: ${outside.join(", ")}`;
      if (flags["content-only"]) err(msg);
      else console.log(`  ${msg}`);
    }
  }
}

console.log("");
console.log(`Book: ${sections.length} sections, ${totalWords.toLocaleString("en-US")} words.`);
for (const w of warnings) console.log(`WARNING: ${w}`);
for (const e of errors) console.log(`ERROR: ${e}`);
console.log(errors.length ? `\nFAILED with ${errors.length} error(s).` : "\nAll content checks passed.");
process.exit(errors.length ? 1 : 0);
