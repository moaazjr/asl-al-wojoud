import { buildSearchRegex, extractSnippet } from "../../lib/arabic";
import { loadSections, paragraphsOf, parseArgs } from "./lib";

const { positional, flags } = parseArgs(process.argv.slice(2));
const query = positional.join(" ").trim();
const limit = Number(flags.limit ?? 50);
const exact = Boolean(flags.exact);

if (!query) {
  console.error('Usage: npm run content:search -- "<words or verse>" [--exact] [--limit 50] [--book 5]');
  process.exit(2);
}

const book = flags.book !== undefined ? Number(flags.book) : undefined;
const regex = exact ? null : buildSearchRegex(query);
let hits = 0;
let sectionsHit = 0;

for (const section of loadSections()) {
  if (book !== undefined && section.bookNumber !== book) continue;
  const found: string[] = [];
  const titleMatch = exact ? section.title.includes(query) : (regex!.lastIndex = 0, regex!.test(section.title));
  if (titleMatch) found.push(`  title: ${section.title}`);
  section.blocks.forEach((block, i) => {
    paragraphsOf(block).forEach((text, j) => {
      const match = exact ? text.includes(query) : (regex!.lastIndex = 0, regex!.test(text));
      const label = block.items ? `${i}.${j}` : `${i}`;
      if (match) found.push(`  [${label}] ${extractSnippet(text, exact ? "" : query, 160)}`);
    });
  });
  if (found.length === 0) continue;
  sectionsHit++;
  hits += found.length;
  if (sectionsHit <= limit) {
    console.log(`${section.num} — ${section.title}`);
    found.forEach((line) => console.log(line));
    console.log("");
  }
}

console.log(`${hits} match(es) in ${sectionsHit} section(s)${sectionsHit > limit ? `, first ${limit} shown` : ""}.`);
console.log("[n] is the block number and [n.m] a list item, as printed by content:show.");
