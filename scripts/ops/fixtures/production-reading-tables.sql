CREATE TABLE "ReadingMetric" (
  "day" TEXT NOT NULL,
  "edition" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "campaign" TEXT NOT NULL,
  "span" TEXT NOT NULL,
  "amount" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ReadingMetric_pkey" PRIMARY KEY ("day", "edition", "kind", "unit", "campaign", "span")
);
CREATE TABLE "MetricReceipt" (
  "digest" TEXT NOT NULL,
  "day" TEXT NOT NULL,
  CONSTRAINT "MetricReceipt_pkey" PRIMARY KEY ("digest")
);
CREATE INDEX "MetricReceipt_day_idx" ON "MetricReceipt" ("day");
