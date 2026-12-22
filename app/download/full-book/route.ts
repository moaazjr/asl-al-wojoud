import { permitsMeasurement } from "@/lib/server-auth";
import { after, NextRequest, NextResponse } from "next/server";
import { recordMetric, validateMetric } from "@/lib/metrics/store";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const SOURCE_URL = process.env.FULL_BOOK_PDF_URL?.trim() || "/downloads/asl-al-wojoud.pdf";

export async function GET(request: NextRequest) {
  const response = new NextResponse(null, {
    status: 307,
    headers: { Location: SOURCE_URL, "Cache-Control": "no-store" },
  });
  const ticket = request.cookies.get("asl_request")?.value;
  if (ticket && ticket.length < 512 && request.method === "GET" &&
      process.env.READING_METRICS === "1" && request.headers.get("sec-fetch-site") === "same-origin" &&
      rateLimit("book-request:" + clientIp(request), 30, 60000).ok) {
    response.cookies.set("asl_request", "", { path: "/download/full-book", maxAge: 0 });
    after(async () => {
      try {
        const metric = validateMetric({ ...JSON.parse(ticket), kind: "downloadRequest" }, true);
        if (metric && await permitsMeasurement()) await recordMetric(metric);
      } catch {
        return;
      }
    });
  }
  return response;
}
