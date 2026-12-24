import { requireAdmin } from "@/lib/api-helpers";
import { resolvePeriod } from "@/interfaces/analytics";
import { readingReport } from "@/lib/metrics/report";
import { workbook } from "@/lib/metrics/xlsx";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(req: Request) {
  const user = await requireAdmin();
  if (!user) return new Response(null, { status: 403 });
  if (process.env.READING_METRICS !== "1") return new Response(null, { status: 404 });
  if (!rateLimit("report:" + user.id, 30, 60000).ok) return new Response(null, { status: 429 });
  const params = new URL(req.url).searchParams;
  const period = resolvePeriod("custom", params.get("start"), params.get("end"));
  if ("error" in period) return new Response(null, { status: 400 });
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const report = await readingReport(period);
    return Response.json({ ...report, excel: workbook(report).toString("base64") }, { headers });
  } catch {
    return new Response(null, { status: 503 });
  }
}
