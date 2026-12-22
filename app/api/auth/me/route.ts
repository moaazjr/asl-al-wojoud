import { cookies } from "next/headers";
import { json, getCurrentUser } from "@/lib/api-helpers";
import { SESSION_COOKIE } from "@/lib/server-auth";

export async function GET() {
  const user = await getCurrentUser();
  const response = json({ user }, !user && (await cookies()).has(SESSION_COOKIE) ? 401 : 200);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
