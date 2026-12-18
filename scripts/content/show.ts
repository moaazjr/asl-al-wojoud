import {
  chapterSlugByNum,
  findSection,
  loadSections,
  loadToc,
  parseArgs,
  sectionUrl,
  type Section,
} from "./lib";

const { positional, flags } = parseArgs(process.argv.slice(2));
const query = positional.join(" ").trim();

if (!query) {
  console.error('Usage: npm run content:show -- <section number | slug | exact title> [--json] [--children]');
  process.exit(2);
}

const sections = loadSections();
const section = findSection(sections, query);
if (!section) {
  console.error(`Section not found: ${query}`);
  process.exit(1);
}

const targets: Section[] = flags.children
  ? sections.filter((s) => s.num === section.num || s.num.startsWith(`${section.num}.`))
  : [section];

if (flags.json) {
  console.log(JSON.stringify(flags.children ? targets : section, null, 2));
  process.exit(0);
}

const chapters = chapterSlugByNum(loadToc());
for (const s of targets) {
  console.log(`# ${s.num} — ${s.title}`);
  console.log(`book ${s.bookNumber} · ${s.wordCount} words · ${s.blocks.length} blocks · ${sectionUrl(s, chapters)}`);
  console.log("");
  s.blocks.forEach((b, i) => {
    const tag = b.type === "paragraph" ? "" : ` (${b.type}${b.citation ? `: ${b.citation.surah} ${b.citation.ayah}` : ""})`;
    if (b.items) {
      console.log(`[${i}]${tag}`);
      b.items.forEach((item, j) => console.log(`  [${i}.${j}] ${item}`));
    } else {
      console.log(`[${i}]${tag} ${b.text}`);
    }
    console.log("");
  });
}
