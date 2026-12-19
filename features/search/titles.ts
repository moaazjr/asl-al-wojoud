import { encodeArabicSearch } from "../../lib/arabic";
import { openingLength } from "../../lib/reading";
import type { SearchDoc } from "./types";

export function indexTitles(docs: SearchDoc[]) {
  const titles = new Map<string, SearchDoc[]>();
  for (const doc of docs) {
    const labels = [doc.t];
    if (openingLength(doc.n)) {
      labels.push(doc.bt, ...doc.bt.split(": "));
    }
    for (const label of labels) {
      const key = encodeArabicSearch(label).join(" ");
      if (!key) continue;
      const matches = titles.get(key) ?? [];
      if (!matches.includes(doc)) matches.push(doc);
      titles.set(key, matches);
    }
  }
  return titles;
}

export function rankResults(exact: SearchDoc[], hits: SearchDoc[], limit: number) {
  return [...new Set([...exact, ...hits])].slice(0, limit);
}
