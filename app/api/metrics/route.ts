import { permitsMeasurement } from "@/lib/server-auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { recordMetric, validateMetric } from "@/lib/metrics/store";

export async function POST(request: Request) {
  const headers = request.headers;
  if (process.env.READING_METRICS !== "1") return new Response(null, { status: 404 });
  if (headers.get("origin") !== new URL(process.env.NEXT_PUBLIC_SITE_URL || request.url).origin ||
      headers.get("sec-fetch-site") !== "same-origin" || headers.get("x-asl-consent") !== "v1") {
    return new Response(null, { status: 403 });
  }
  if (!headers.get("content-type")?.startsWith("application/json") ||
      !(Number(headers.get("content-length")) > 0 && Number(headers.get("content-length")) <= 1024)) {
    return new Response(null, { status: 413 });
  }
  if (!rateLimit("metrics:" + clientIp(request), 180, 60000).ok) return new Response(null, { status: 429 });
  const metric = validateMetric(await request.json().catch(() => null));
  if (!metric) return new Response(null, { status: 400 });
  try {
    if (!(await permitsMeasurement())) return new Response(null, { status: 403 });
    if (await recordMetric(metric) === "unmatched") return new Response(null, { status: 409 });
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
