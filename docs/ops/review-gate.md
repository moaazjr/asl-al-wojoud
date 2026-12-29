# December 25 review gate

The catalog snapshot records the two empty tables at the morning inspection. The operator reports their absence in the 08:41 UTC backup after Vercel synced the older main schema at 08:15. This accounts for removal without a migration record. The original creation by pre-isolation previews is inferred. The snapshot alone cannot establish every intervening write. See report-2026-12-25-followup.md. Historical reconciliation instructions are superseded for this rollout.

Keep build and install independent of schema writes. Check Vercel project overrides on every configuration change. CI scans source and checks the pinned build commands. This cannot police external dashboards.

PR 6 has no production migration. PR 7, only after approval, fresh verified backup, direct target confirmation, matching first four checksums and absence of both tables and the fifth history row: npx prisma migrate deploy. Stop on any drift. PR 8 needs no further migration. Roll back application releases in reverse order with measurement disabled and preserve additive tables and history.

For isolated testing use a fresh empty database with no existing objects or an isolated database with verified migration history. Schema-only copies can have tables without history. Do not overwrite the current preview or rotate credentials to test migrations. For approved synthetic seeding on a verified Neon preview set DATABASE_DRIVER=neon-ws in the seed process only. Leave unset for local PostgreSQL. Never pass a production URL, even via DIRECT_URL.
