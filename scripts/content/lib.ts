import AdmZip from "adm-zip";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BOOK_COUNT, DOCX_PATH, findTocEnd, paragraphText } from "../parse-docx";

export const ROOT = resolve(import.meta.dirname, "..", "..");
export const DOCX_REL = "source/أصل الوجود — النسخة المحسنة.docx";
export { DOCX_PATH };

export interface Block {
  type: "paragraph" | "callout" | "list";
  text: string;
  items?: string[];
  citation?: { surah: string; ayah: string };
}

export interface Section {
  num: string;
  slug: string;
  title: string;
  level: number;
  bookNumber: number;
  blocks: Block[];
  wordCount: number;
  readingTime: number;
}

export function bookFile(n: number): string {
  return `data/generated/book-${n}.json`;
}

export function readRepoFile(rel: string, ref?: string): string {
  if (!ref) return readFileSync(resolve(ROOT, rel), "utf8");
  return execFileSync("git", ["show", `${ref}:${rel}`], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

export function gitRefExists(ref: string): boolean {
  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], {
      cwd: ROOT,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

export function loadSections(ref?: string): Section[] {
  const out: Section[] = [];
  for (let n = 0; n <= BOOK_COUNT; n++) {
    out.push(...(JSON.parse(readRepoFile(bookFile(n), ref)) as Section[]));
  }
  return out;
}

export function paragraphsOf(block: Block): string[] {
  return block.items ?? [block.text];
}

export function sectionParagraphs(section: Section): string[] {
  return section.blocks.flatMap(paragraphsOf);
}

export function findSection(sections: Section[], query: string): Section | undefined {
  const q = query.trim();
  return (
    sections.find((s) => s.num === q) ??
    sections.find((s) => s.slug === q) ??
    sections.find((s) => s.title.trim() === q)
  );
}

interface TocNode {
  num: string;
  slug: string;
  children: TocNode[];
}

interface TocBook {
  number: number;
  sections: TocNode[];
}

export function loadToc(ref?: string): TocBook[] {
  return JSON.parse(readRepoFile("data/generated/toc.json", ref)) as TocBook[];
}

export function chapterSlugByNum(toc: TocBook[]): Map<string, string> {
  const map = new Map<string, string>();
  const walk = (node: TocNode, root: string) => {
    map.set(node.num, root);
    node.children.forEach((c) => walk(c, root));
  };
  toc.forEach((book) => book.sections.forEach((root) => walk(root, root.slug)));
  return map;
}

export function sectionUrl(section: Section, chapters: Map<string, string>): string {
  const chapter = chapters.get(section.num) ?? section.slug;
  return chapter === section.slug
    ? `/${section.bookNumber}/${chapter}`
    : `/${section.bookNumber}/${chapter}#${section.slug}`;
}

export const DIACRITICS_RE =
  /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭ]/g;

export function countDiacritics(text: string): number {
  return text.match(DIACRITICS_RE)?.length ?? 0;
}

export function quranQuotes(text: string): string[] {
  return text.match(/﴿[^﴾]*﴾/g) ?? [];
}

export function stripDiacritics(text: string): string {
  return text.replace(DIACRITICS_RE, "").replace(/ـ/g, "");
}

export interface DocxParagraph {
  start: number;
  end: number;
  xml: string;
  text: string;
}

export interface DocxModel {
  zip: AdmZip;
  xml: string;
  paragraphs: DocxParagraph[];
  contentStart: number;
}

export function loadDocx(path: string = DOCX_PATH): DocxModel {
  const zip = new AdmZip(path);
  const xml = zip.readAsText("word/document.xml", "utf8");
  const paragraphs: DocxParagraph[] = [];
  const re = /<w:p[ >].*?<\/w:p>/gs;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    const text = paragraphText(m[0]);
    if (text.length > 0) {
      paragraphs.push({ start: m.index, end: m.index + m[0].length, xml: m[0], text });
    }
  }
  return { zip, xml, paragraphs, contentStart: findTocEnd(paragraphs) + 1 };
}

export function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function bodyParagraphXml(text: string): string {
  return `<w:p><w:pPr><w:rPr><w:rtl/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:cs="Arial"/><w:rtl/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

export function parseArgs(argv: string[]) {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else flags[key] = true;
    } else positional.push(a);
  }
  return { positional, flags };
}
