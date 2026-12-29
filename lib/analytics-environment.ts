export const official = "asl-al-wojoud.io";


export function measurementId(mode: string | undefined, hostname: string, testId?: string, liveId = process.env.NEXT_PUBLIC_GA4_ID) {
  if (!liveId || !/^G-[A-Z0-9]{6,20}$/.test(liveId)) return "";
  if (hostname === official) return mode === "production" ? liveId : "";
  return mode === "preview" && testId && /^G-[A-Z0-9]{6,20}$/.test(testId) && testId !== liveId ? testId : "";
}

export function analyticsMode(mode: string | undefined, vercel: string | undefined, origin: string | undefined) {
  if (mode === "production" && origin === "https://" + official && (!vercel || vercel === "production")) return "production";
  if (mode === "preview" && origin && URL.canParse(origin) && new URL(origin).hostname !== official && vercel !== "production") return "preview";
  return "off";
}
