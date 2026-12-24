import { siteConfig } from "../data/site";

export function buildCitation(title: string) {
  return `${siteConfig.author}، «${title}»، ${siteConfig.workTitle}، ${siteConfig.attributionPlace} ${siteConfig.attributionYear}.${siteConfig.doi ? `\n${siteConfig.doi}` : ""}`;
}

export function researchReference(title: string, page: string, slug: string) {
  return buildCitation(title) + "\nhttps://asl-al-wojoud.io" + page + "#" + slug;
}
