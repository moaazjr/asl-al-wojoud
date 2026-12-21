import { allowed, gaEnabled } from "./measurement";

export const GA4_MEASUREMENT_ID = "G-C83FD7LGXN";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackEvent(event: string, parameters?: Record<string, unknown>) {
  if (typeof window === "undefined" || !gaEnabled || !allowed("google")) return;
  if (!["page_view", "chapter_open", "pdf_download", "comment_button_click", "form_submit"].includes(event)) return;
  const path = location.pathname;
  window.gtag?.("event", event, {
    send_to: GA4_MEASUREMENT_ID,
    page_location: location.origin + path,
    page_referrer: "",
    page_title: "أصل الوجود",
    ...(event === "chapter_open" && { chapter_id: path.slice(1) }),
    ...(event === "pdf_download" && { file_name: parameters?.file_name }),
  });
}
