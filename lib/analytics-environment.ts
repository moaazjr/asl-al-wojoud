export const official = "asl-al-wojoud.io";
const liveId = "G-C83FD7LGXN";

export function measurementId(mode: string | undefined, hostname: string, testId?: string) {
  if (hostname === official) return mode === "production" ? liveId : "";
  return mode === "preview" && testId && /^G-[A-Z0-9]+$/.test(testId) && testId !== liveId ? testId : "";
}

export function analyticsMode(mode: string | undefined, vercel: string | undefined, origin: string | undefined) {
  if (mode === "production" && origin === "https://" + official && (!vercel || vercel === "production")) return "production";
  if (mode === "preview" && origin && new URL(origin).hostname !== official && vercel !== "production") return "preview";
  return "off";
}
