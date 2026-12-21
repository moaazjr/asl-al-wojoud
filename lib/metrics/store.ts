import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "../prisma";
import { todayIso } from "../../interfaces/analytics";
import { bookIndex, quotation } from "./book";

const kinds = new Set(["visit", "reader", "open", "active", "engaged", "seen", "unitEngaged",
  "finish", "quarter", "half", "threeQuarter", "next", "prev", "downloadClick",
  "selection", "reference", "full", "toc", "subject", "sidebar", "search", "noResults"]);

export function campaignKey(input: unknown) {
  if (typeof input !== "string" || !/^[a-z0-9_-]{1,48}$/.test(input)) return "";
  return process.env.METRIC_CAMPAIGNS?.split(",").includes(input) ? input : "";
}

export function validateMetric(raw: unknown, download = false) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const fields = raw as Record<string, unknown>;
  if (Object.keys(fields).some(k => !["id","edition","kind","unit","campaign","span","amount"].includes(k))) return;
  const { id, edition, kind, unit = "", campaign = "", span = "", amount = 1 } = fields;
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) return;
  if (typeof kind !== "string" || (download ? kind !== "downloadRequest" : !kinds.has(kind))) return;
  if (typeof unit !== "string" || typeof span !== "string" || span.length > 120 || campaignKey(campaign) !== campaign) return;
  const index = bookIndex();
  if (edition !== index.edition) return;
  const meta = index.units.get(unit);
  if (unit && !meta) return;
  if (!unit && !["visit","reader","downloadClick","downloadRequest","toc","subject","sidebar","search","noResults"].includes(kind)) return;
  if (kind === "selection" ? quotation(span)?.unit !== unit : !!span) return;
  if (campaign && ["selection","reference","full"].includes(kind)) return;
  if (["open","engaged","finish","quarter","half","threeQuarter","next","prev","reference"].includes(kind) && meta?.page !== unit) return;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1 || amount > (kind === "active" ? 30 : 1)) return;
  return { id, day: todayIso(), edition, kind, unit, campaign, span, amount };
}

export async function recordMetric(event: NonNullable<ReturnType<typeof validateMetric>>) {
  const { id, amount, ...key } = event;
  const digest = createHash("sha256").update(event.kind + ":" + id).digest("hex");
  await prisma.$transaction(async tx => {
    const result = await tx.metricReceipt.createMany({ data: [{ digest, day: key.day }], skipDuplicates: true });
    if (!result.count) return;
    await tx.readingMetric.upsert({
      where: { day_edition_kind_unit_campaign_span: key },
      create: { ...key, amount }, update: { amount: { increment: amount } },
    });
  });
}
