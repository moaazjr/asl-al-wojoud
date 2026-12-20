import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const DEFAULT_SOURCE_URL = "/downloads/asl-al-wojoud.pdf";

const SOURCE_URL = process.env.FULL_BOOK_PDF_URL?.trim() || DEFAULT_SOURCE_URL;

export async function GET() {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: SOURCE_URL, "Cache-Control": "no-store" },
  });
}
