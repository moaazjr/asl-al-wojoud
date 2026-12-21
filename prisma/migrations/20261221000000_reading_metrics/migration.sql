CREATE TABLE "ReadingMetric" (
  "day" TEXT NOT NULL,
  "edition" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "campaign" TEXT NOT NULL,
  "span" TEXT NOT NULL,
  "amount" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("day", "edition", "kind", "unit", "campaign", "span")
);
CREATE TABLE "MetricReceipt" (
  "digest" TEXT NOT NULL PRIMARY KEY,
  "day" TEXT NOT NULL
);
CREATE INDEX "MetricReceipt_day_idx" ON "MetricReceipt" ("day");
