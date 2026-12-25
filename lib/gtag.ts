import { measurementId } from "./analytics-environment";
import { allowed, gaEnabled } from "./measurement";

export function destination() {
  return measurementId(process.env.NEXT_PUBLIC_ANALYTICS_ENV, location.hostname, process.env.NEXT_PUBLIC_PREVIEW_GA4_ID);
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackEvent(event: string, parameters?: Record<string, unknown>) {
  if (typeof window === "undefined" || !gaEnabled || !destination() || !allowed("google")) return;
  if (!["page_view", "chapter_open", "pdf_download", "comment_button_click", "form_submit"].includes(event)) return;
  const path = location.pathname;
  const source = parameters?.campaign_source;
  const medium = parameters?.campaign_medium;
  const campaign = parameters?.campaign_name;
  const sources = ["facebook","instagram","google","bing","zenodo","whatsapp","telegram","youtube"];
  const media = ["social","paid_social","cpc","organic","referral","email","unknown"];
  window.gtag?.("event", event, {
    send_to: destination(),
    ...(event === "page_view" && typeof source === "string" && sources.includes(source) ? {
      campaign_source: source,
      campaign_medium: typeof medium === "string" && media.includes(medium) ? medium : "unknown",
    } : {}),
    ...(event === "page_view" && typeof campaign === "string" && /^[a-z0-9_-]{1,48}$/.test(campaign) ? { campaign_name: campaign } : {}),
    page_location: location.origin + path,
    page_referrer: "",
    page_title: "أصل الوجود",
    ...(event === "chapter_open" && { chapter_id: path.slice(1) }),
    ...(event === "pdf_download" && { file_name: "asl-al-wojoud.pdf" }),
  });
}
