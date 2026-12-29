import { sessionReady } from "./session-measurement";
export const consentKey = "asl.analytics.v1";
export const localEnabled = process.env.NEXT_PUBLIC_READING_METRICS === "1";
export const gaEnabled = process.env.NEXT_PUBLIC_GA_OPT_IN === "1" && !!process.env.NEXT_PUBLIC_ANALYTICS_ENV;

export function publicPath(path: string) {
  return /^\/(?:[0-8](?:\/(?:[1-7]-(?:\d+|z)|pre-[012]|post-0))?|toc|subject-index|method|author|limits|how-to-read|about-project|cite)?$/.test(path);
}

export function preference() {
  try {
    return localStorage.getItem(consentKey) ?? "";
  } catch {
    return "none";
  }
}

export function allowed(kind: "local" | "google") {
  if (!sessionReady() || !navigator.onLine) return false;
  const value = preference();
  return (value === kind || value === "both") && publicPath(location.pathname);
}
