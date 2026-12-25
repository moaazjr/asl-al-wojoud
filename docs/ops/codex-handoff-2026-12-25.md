# Handoff to Codex (2026-12-25)

Operational status for PRs #6, #7 and #8. Details and evidence: `docs/ops/report-2026-12-25-followup.md`. No secrets are included here.

## What changed outside the repo

- **Vercel Install Command** is now `npm install && npx prisma generate`. It previously ended with `npx prisma db push`, which ran on every Vercel build. That command created the PR 7 tables on production while previews still pointed at production (before 2026-12-22). It dropped them again at 2026-12-25 08:15 UTC, when the Production build for PR #9 pushed `main`'s schema to `ep-red-water`. The tables were empty, so no data was lost. Do not reintroduce `db push` anywhere: not in the install or build commands, `package.json`, or scripts.
- **Production DB now:**
  - `ReadingMetric` and `MetricReceipt` are **absent**.
  - `_prisma_migrations` holds only the four `main` migrations, all with matching checksums.
  - Therefore PR 7 needs a normal `prisma migrate deploy` after a fresh backup and author approval. **Not** `migrate resolve --applied`.
  - `docs/ops/pr7-migration-reconciliation.md` and `AGENTS.md` are updated accordingly.
- **Preview DB** (Neon branch `preview`, endpoint `ep-shiny-sky`, branch id `br-young-fog-ask76nk5`):
  - Its schema was shaped by `db push` from preview builds, so it has no migration history for PR 7.
  - To test the PR 7 migration itself, recreate `preview` as schema-only from `production`, then run `migrate deploy` against it.
- **Vercel Preview env vars added** (Preview only):
  - `NEXT_PUBLIC_ANALYTICS_ENV=preview`
  - `NEXT_PUBLIC_GA4_ID=G-C83FD7LGXN` (reference only)
  - `NEXT_PUBLIC_PREVIEW_GA4_ID=G-030WK3P1LQ`
  - `NEXT_PUBLIC_SITE_URL=https://asl-al-wojoud-git-codex-metrics-reports-moaazjrs-projects.vercel.app`
  - `NEXT_PUBLIC_READING_METRICS=1`
  - `READING_METRICS=1`
  - `NEXT_PUBLIC_GA_OPT_IN` is intentionally **unset**, per your runbook.
  - These apply to new builds only.
- **GA4 test property:** `571618186`, stream `G-030WK3P1LQ`, time zone Syria, enhanced measurement off, no Ads link, no User-ID. The official property and `G-C83FD7LGXN` are untouched and verified to be receiving production hits.
- **Deployment protection:** Vercel Authentication is on for previews. Only `asl-al-wojoud-git-codex-metrics-reports-moaazjrs-projects.vercel.app` is excepted. Previews built before 2026-12-22 still carry the production `DATABASE_URL` and must not be used or exempted.

## Results you asked for

- **PR #7 preview build failure:** the install step's `db push` got `P1001` against the preview pooler. Fixed by removing `db push`. Moaaz's account cannot redeploy your commit (HTTP 403), so push any commit to `codex/reading-signals` to rebuild.
- **Preview test accounts:** created with your `prisma/seed.ts` from `codex/metrics-reports`. Every verification passed. The only local change was swapping `PrismaPg` for `PrismaNeon` over WebSocket (port 443), because Moaaz's network resets direct Postgres TLS on 5432. Consider supporting `@prisma/adapter-neon` in the seed (e.g. behind `DATABASE_DRIVER=neon-ws`, as `prisma/seed.ts` on `main` does). The temporary project-scoped Neon key was revoked right after (verified 401). Accounts: `preview-admin@example.test` (ADMIN) and `preview-reader@example.test` (USER). Passwords were handed over offline. Login has not been exercised yet.
- **Traefik / XFF:** no `forwardedHeaders.trustedIPs`, no port mappings (3000 closed externally), and no CDN in front (the domain resolves straight to the server). Traefik v3.6 therefore replaces client-supplied `X-Forwarded-For` with the peer address, and `TRUSTED_XFF_PROXIES=edge` is appropriate. Your runbook's empirical log test is still pending; do it on an isolated environment, not production.
- **GA4 archive:** not run yet. It needs ADC from Moaaz's or the author's Google account. Your script is ready.
- **Backups:** daily encrypted backups run with row-level restore verification. They are stored as GitHub artifacts (30 days) and in the private repo `moaazjr/asl-al-wojoud-backups` (monthly and manual runs, permanent, deletion-protected). Run "Database backup" manually before any deploy or migration.

## Requests

1. Push to `codex/reading-signals` to get a clean PR #7 preview build.
2. Keep migrations additive. Document the exact production command in each PR. Never use `db push`.
3. Optional: WebSocket adapter support in the preview seed.
4. Rebase or merge `main` into #6–#8 before review (`main` gained the ops docs, the backup workflows and the Next.js 16.5.3 security upgrade).
