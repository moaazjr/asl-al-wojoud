import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sectionHash } from "../../lib/content-lastmod";
import { generateContent, numRe, citationRe } from "../parse-docx";
import {
  DOCX_PATH,
  ROOT,
  bodyParagraphXml,
  escapeXml,
  loadDocx,
  loadSections,
  paragraphsOf,
  parseArgs,
  type Section,
} from "./lib";

type Op = "replace" | "insert-before" | "insert-after" | "fix";

interface Edit {
  op: Op;
  section: string;
  target?: string;
  block?: string | number;
  paragraphs?: string[];
  find?: string;
  replace?: string;
}

interface EditFile {
  reason: string;
  edits: Edit[];
}

const SPECIAL_LINE_RE =
  /^(الباب\s+(الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع)|خاتمة\s+الباب\s+\S+|بين يدي الباب\s+\S+|مقد[ّ]?مة الكتاب|"?تنويه"?|خاتمة الكتاب|التعريف بالنشر|بسم الله الرحمن الرحيم)$/;

function fail(message: string): never {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function checkNewText(text: unknown, where: string): string {
  if (typeof text !== "string") fail(`${where}: paragraph must be a string`);
  const t = text.trim();
  if (!t) fail(`${where}: empty paragraph`);
  if (t !== text) fail(`${where}: remove leading/trailing whitespace`);
  if (/[\n\r\t]/.test(t)) fail(`${where}: no line breaks or tabs inside a paragraph; use one array item per paragraph`);
  if (numRe.test(t)) fail(`${where}: a paragraph starting with a number like 1.2.3 becomes a new section heading; reword the start`);
  if (SPECIAL_LINE_RE.test(t)) fail(`${where}: this exact line is a structural heading of the book`);
  const open = (t.match(/﴿/g) ?? []).length;
  const close = (t.match(/﴾/g) ?? []).length;
  if (open !== close) fail(`${where}: unbalanced Quranic brackets ﴿ ﴾ (${open} vs ${close})`);
  if (citationRe.test(t)) console.log(`note: ${where} contains a [سورة: آية] citation, so the site renders it as a Quran callout`);
  return t;
}

function resolveTargetText(section: Section, edit: Edit, where: string): string {
  if (edit.target !== undefined && edit.block !== undefined) fail(`${where}: give target or block, not both`);
  if (edit.target !== undefined) {
    const matches = section.blocks.flatMap(paragraphsOf).filter((p) => p === edit.target);
    if (matches.length === 0) fail(`${where}: target text not found in section ${section.num}; copy it exactly from content:show`);
    return edit.target;
  }
  if (edit.block === undefined) fail(`${where}: give target (exact paragraph text) or block (number from content:show)`);
  const [b, item] = String(edit.block).split(".").map(Number);
  const block = section.blocks[b];
  if (!block) fail(`${where}: block ${edit.block} does not exist in section ${section.num}`);
  if (block.items) {
    if (item === undefined || !block.items[item]) fail(`${where}: block ${b} is a list; address an item as "${b}.N"`);
    return block.items[item];
  }
  if (item !== undefined) fail(`${where}: block ${b} is not a list`);
  return block.text;
}

const { positional, flags } = parseArgs(process.argv.slice(2));
const file = positional[0];
if (!file) {
  console.error("Usage: npm run content:edit -- <edits.json> [--dry-run]");
  process.exit(2);
}

const spec = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8")) as EditFile;
if (!spec.reason || typeof spec.reason !== "string") fail('the edit file needs a "reason"');
if (!Array.isArray(spec.edits) || spec.edits.length === 0) fail('the edit file needs a non-empty "edits" array');

const sections = loadSections();
const docx = loadDocx();
const current = generateContent(DOCX_PATH);
const currentHashes = new Map(current.allSections.map((s) => [s.slug, sectionHash(s)]));
for (const s of sections) {
  if (currentHashes.get(s.slug) !== sectionHash(s)) {
    fail(`data/generated is out of sync with the DOCX (section ${s.num}). Run "npm run parse" and commit before editing.`);
  }
}

const docxContent = docx.paragraphs.slice(docx.contentStart);
const generatedOrder = sections.flatMap((s) => s.blocks.flatMap(paragraphsOf).map((text) => ({ num: s.num, text })));

interface Planned {
  edit: Edit;
  where: string;
  section: Section;
  before: string;
  paraIndex: number;
  paragraphs: string[];
}

const planned: Planned[] = spec.edits.map((edit, i) => {
  const where = `edits[${i}]`;
  if (!["replace", "insert-before", "insert-after", "fix"].includes(edit.op)) {
    fail(`${where}: op must be replace, insert-before, insert-after or fix`);
  }
  const section = sections.find((s) => s.num === String(edit.section));
  if (!section) fail(`${where}: section "${edit.section}" not found`);
  const before = resolveTargetText(section, edit, where);

  const genHits = generatedOrder.filter((p) => p.text === before);
  const docHits = docxContent.map((p, idx) => ({ p, idx })).filter(({ p }) => p.text === before);
  if (genHits.length !== docHits.length) {
    fail(`${where}: the target text also appears outside the book sections; cannot locate it safely`);
  }
  const inSection = genHits.map((h, k) => ({ h, k })).filter(({ h }) => h.num === section.num);
  if (inSection.length !== 1) fail(`${where}: the target text appears ${inSection.length} times in section ${section.num}; use a different paragraph`);
  const paraIndex = docx.contentStart + docHits[inSection[0].k].idx;

  let paragraphs: string[] = [];
  if (edit.op === "fix") {
    if (typeof edit.find !== "string" || !edit.find || typeof edit.replace !== "string") {
      fail(`${where}: fix needs "find" and "replace"`);
    }
    const count = before.split(edit.find).length - 1;
    if (count !== 1) fail(`${where}: "find" must occur exactly once in the paragraph (found ${count})`);
    paragraphs = [checkNewText(before.replace(edit.find, edit.replace), where)];
  } else {
    if (!Array.isArray(edit.paragraphs) || edit.paragraphs.length === 0) fail(`${where}: "paragraphs" must be a non-empty array`);
    paragraphs = edit.paragraphs.map((t, j) => checkNewText(t, `${where}.paragraphs[${j}]`));
  }
  return { edit, where, section, before, paraIndex, paragraphs };
});

const replacedOnce = new Set<number>();
for (const p of planned) {
  if (p.edit.op === "replace" || p.edit.op === "fix") {
    if (replacedOnce.has(p.paraIndex)) fail(`${p.where}: another edit already replaces this paragraph`);
    replacedOnce.add(p.paraIndex);
  }
}

function fixParagraphXml(xml: string, find: string, replacement: string): { xml: string; merged: boolean } {
  const tRe = /(<w:t(?:\s[^>]*)?>)([^<]*)(<\/w:t>)/g;
  const escapedFind = escapeXml(find);
  let hits = 0;
  xml.replace(tRe, (_m, _o, body: string) => {
    hits += body.split(escapedFind).length - 1;
    return "";
  });
  if (hits === 1) {
    return {
      xml: xml.replace(tRe, (m, open: string, body: string, close: string) =>
        body.includes(escapedFind)
          ? `${open.includes("xml:space") ? open : open.replace("<w:t", '<w:t xml:space="preserve"')}${body.replace(escapedFind, escapeXml(replacement))}${close}`
          : m,
      ),
      merged: false,
    };
  }
  return { xml: "", merged: true };
}

let xml = docx.xml;
const notes: string[] = [];
const bySplice = [...planned].sort((a, b) => {
  const pa = docx.paragraphs[a.paraIndex].start;
  const pb = docx.paragraphs[b.paraIndex].start;
  if (pa !== pb) return pb - pa;
  const rank = (op: Op) => (op === "insert-after" ? 0 : op === "insert-before" ? 2 : 1);
  return rank(a.edit.op) - rank(b.edit.op);
});

for (const p of bySplice) {
  const para = docx.paragraphs[p.paraIndex];
  const newXml = p.paragraphs.map(bodyParagraphXml).join("");
  if (p.edit.op === "insert-after") {
    xml = xml.slice(0, para.end) + newXml + xml.slice(para.end);
  } else if (p.edit.op === "insert-before") {
    xml = xml.slice(0, para.start) + newXml + xml.slice(para.start);
  } else if (p.edit.op === "replace") {
    xml = xml.slice(0, para.start) + newXml + xml.slice(para.end);
  } else {
    const fixed = fixParagraphXml(para.xml, p.edit.find!, p.edit.replace!);
    const out = fixed.merged ? bodyParagraphXml(p.paragraphs[0]) : fixed.xml;
    if (fixed.merged) notes.push(`${p.where}: the text spans several formatting runs; the paragraph was rewritten as one plain run`);
    xml = xml.slice(0, para.start) + out + xml.slice(para.end);
  }
}

const tmp = mkdtempSync(join(tmpdir(), "asl-edit-"));
const tmpDocx = join(tmp, "book.docx");
try {
  docx.zip.updateFile("word/document.xml", Buffer.from(xml, "utf8"));
  docx.zip.writeZip(tmpDocx);
  const next = generateContent(tmpDocx);

  const beforeNums = current.allSections.map((s) => (s as unknown as Section).num).join("|");
  const afterNums = next.allSections.map((s) => (s as unknown as Section).num).join("|");
  if (beforeNums !== afterNums) fail("the edit would add, remove or renumber sections; nothing was written");

  const targeted = new Set(planned.map((p) => p.section.num));
  const changed = next.allSections
    .filter((s) => currentHashes.get(s.slug) !== sectionHash(s))
    .map((s) => (s as unknown as Section).num);
  const unexpected = changed.filter((n) => !targeted.has(n));
  if (unexpected.length) fail(`the edit would also change sections ${unexpected.join(", ")}; nothing was written`);

  for (const n of notes) console.log(`note: ${n}`);
  console.log(`Sections changed: ${changed.join(", ") || "none"}`);

  if (flags["dry-run"]) {
    console.log("Dry run: nothing was written.");
  } else {
    writeFileSync(DOCX_PATH, readFileSync(tmpDocx));
    execFileSync(process.execPath, ["--import", "tsx", "scripts/parse-docx.ts"], { cwd: ROOT, stdio: "inherit" });
    console.log("DOCX updated and site content regenerated.");
  }

  console.log("\n--- Change summary (paste into the PR) ---\n");
  console.log(`**Reason:** ${spec.reason}\n`);
  for (const p of planned) {
    console.log(`- **${p.section.num} — ${p.section.title}** · \`${p.edit.op}\``);
    console.log(`  - Before: ${p.before.length > 200 ? `${p.before.slice(0, 200)}…` : p.before}`);
    if (p.edit.op === "fix") console.log(`  - Fix: «${p.edit.find}» → «${p.edit.replace}»`);
    else p.paragraphs.forEach((t) => console.log(`  - New: ${t.length > 200 ? `${t.slice(0, 200)}…` : t}`));
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
