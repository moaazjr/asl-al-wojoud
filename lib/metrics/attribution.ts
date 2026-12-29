const sources = ["facebook", "instagram", "google", "bing", "zenodo", "whatsapp", "telegram", "youtube"];
const media = ["paid_social", "social", "organic", "referral", "cpc", "email"];

export function sourceKey(value: string, codes: string[]) {
  const [campaign, source, medium, ...extra] = value.split("|");
  if (extra.length || (campaign && (!/^[a-z0-9_-]{1,48}$/.test(campaign) || !codes.includes(campaign)))) return "";
  if (source === undefined) return campaign;
  if (!sources.includes(source) || !(media.includes(medium) || medium === "unknown")) return "";
  return value;
}

export function landing(search: string, referrer: string, host: string, codes: string[]) {
  const params = new URLSearchParams(search);
  const fields = ["utm_campaign", "utm_source", "utm_medium"];
  if (fields.some(k => params.has(k))) {
    if (fields.some(k => params.getAll(k).length > 1)) return "";
    const [name, raw, medium] = fields.map(k => (params.get(k) ?? "").trim().toLowerCase());
    const source = raw === "fb" ? "facebook" : raw === "ig" ? "instagram" : raw;
    const campaign = codes.includes(name) && /^[a-z0-9_-]{1,48}$/.test(name) ? name : "";
    return sources.includes(source) ? [campaign, source, media.includes(medium) ? medium : "unknown"].join("|") : campaign;
  }
  if (!referrer) return null;
  try {
    const domain = new URL(referrer).hostname;
    if (domain === host) return null;
    const source = sources.find(s => {
      const root = s + (s === "zenodo" ? ".org" : ".com");
      return domain === root || domain.endsWith("." + root);
    });
    return source ? "|" + source + "|referral" : "";
  } catch {
    return "";
  }
}

export function attributionLabel(key: string) {
  const [campaign, source, medium] = key.split("|");
  return [campaign || "غير منسوب لحملة", source, medium].filter(Boolean).join(" · ");
}
