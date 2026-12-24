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
  window.gtag?.("event", event, {
    send_to: destination(),
    ...(event === "page_view" && parameters?.campaign_source ? {
      campaign_source: parameters.campaign_source,
      campaign_medium: parameters.campaign_medium,
    } : {}),
    ...(event === "page_view" && parameters?.campaign_name ? { campaign_name: parameters.campaign_name } : {}),
    page_location: location.origin + path,
    page_referrer: "",
    page_title: "أصل الوجود",
    ...(event === "chapter_open" && { chapter_id: path.slice(1) }),
    ...(event === "pdf_download" && { file_name: parameters?.file_name }),
  });
}
