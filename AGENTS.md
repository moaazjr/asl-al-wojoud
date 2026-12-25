<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project: أصل الوجود (Asl Al-Wujud)

An Arabic, right-to-left reading site for the book «أصل الوجود» by منذر الصبّاغ: 7 books (أبواب) plus front and back matter, 717 reading units (the previous 715 IDs plus the unnumbered prelude and conclusion), about 335,000 words. Production: https://asl-al-wojoud.io, deployed by Coolify from the `main` branch of https://github.com/moaazjr/asl-al-wojoud.

Most work in this repository is **scientific revision of the book text**, requested by the author. Treat the author's text as authoritative: apply it exactly, change nothing else, and never publish.

## Commands

| Purpose | Command |
| --- | --- |
| Install | `npm ci` then `npx prisma generate` (Node version in `.nvmrc`, npm from package-lock) |
| Cloud setup (Codex) | `bash scripts/codex-setup.sh` |
| Read a section | `npm run content:show -- 5.9.2` (add `--children` for a whole chapter, `--json` for raw) |
| Search the book | `npm run content:search -- "حضر أحدكم الموت"` (`--exact`, `--book 5`, `--limit 20`) |
| Edit the book | `npm run content:edit -- edits/<name>.json` (`--dry-run` first) |
| Regenerate content + search index | `npm run parse` |
| Validate content | `npm run content:validate` (compares with `origin/main`; `--base <ref>`, `--content-only`, `--allow-structure`, `--no-base`) |
| All checks | `npm run check` (content:validate + typecheck + lint) |
| Build | `npm run build` |
| Dev server | `npm run dev` |
| Lint / types | `npm run lint` / `npm run typecheck` |
| Database (only with a local DB) | `docker compose up -d` → `npm run db:migrate` → `npm run db:seed` |

There is no unit-test suite. "Tests" for this project are `npm run content:validate`, `npm run typecheck`, `npm run lint` and `npm run build`; CI (`.github/workflows/ci.yml`) runs all four on every pull request.

## Directory structure

- `source/أصل الوجود — النسخة المحسنة.docx` — **the single source of truth for the book text.** Every other `source/*` file is an archive and is not read by anything.
- `scripts/parse-docx.ts` — turns the DOCX into the site's content files (`npm run parse`).
- `scripts/content/` — `show.ts`, `search.ts`, `edit.ts`, `validate.ts` and their shared `lib.ts`.
- `data/generated/` — generated, never edited by hand: `toc.json` (tree), `book-0.json` … `book-8.json` (sections with their blocks), `index.json` (flat list with word counts and prev/next), `lastmod.json` (per-section content hash and date for the sitemap).
- `public/search-docs.json` — generated search corpus loaded by the site's FlexSearch index.
- `فهرس_الموضوعات.json` — the subject index (`/subject-index`), maintained by hand; its `num` fields must point at existing sections.
- `app/` — Next.js routes and API routes; `lib/content.ts` reads the generated JSON (server-only) and computes the site statistics (books, sections, words) at runtime.
- `features/`, `components/`, `services/`, `repositories/`, `interfaces/` — UI, comments, discussions, dashboard (see Architecture).
- `prisma/` — database schema and migrations (comments, users, questions, contact messages).

## How the DOCX becomes the site

`scripts/parse-docx.ts` reads `word/document.xml` paragraph by paragraph (empty paragraphs are ignored):

1. Everything up to the last table-of-contents line (a line containing a tab and starting with a number) is skipped.
2. Content ends immediately before the Heading 1 paragraph «فهرس الموضوعات». The preceding «خاتمة الكتاب» and all its paragraphs belong to the book body.
3. **A paragraph whose text starts with a number such as `5.9.2` (optionally followed by `-`, `–`, `—` or `:`) becomes a section heading.** The rest of the line is the section title. If the same number has a genuine Word Heading 2, 3 or 4 paragraph in the body, that heading takes precedence over ordinary numbered paragraphs. Otherwise the first occurrence wins; later repeats are ignored.
4. Special headings: «بين يدي الباب …» → section `N.0`; «خاتمة الباب …» → `N.z`; «مقدمة الكتاب» → `pre.0`; «تنويه» → `pre.1`; top-level Heading 1 «تمهيد» → `pre.2` in group 0; Heading 1 «خاتمة الكتاب» → `post.0` in internal back-matter group 8 (not an eighth باب). The two restored headings are shown without their internal identifiers in the general index, reader, sidebar and search results. «الباب الأول» … «الباب السابع» set the current book and give its title (with the following line).
5. Every other paragraph belongs to the current section as a block:
   - `list` — consecutive Word list paragraphs (numbered if they carry a numbering id).
   - `callout` — a paragraph containing a citation like `[البقرة: 133]`; the site shows it as a Quran callout.
   - `paragraph` — everything else. **Sub-headings inside a section are ordinary paragraphs** (they are only short lines).
6. Word counts, reading time, the search corpus and `lastmod.json` are computed from those blocks. Book statistics on the site are computed from them at runtime.

Word or PDF files are **not** generated. The downloadable PDF is `public/downloads/asl-al-wojoud.pdf`, served through `/download/full-book` (`FULL_BOOK_PDF_URL` overrides it). It is replaced by hand with the author's approved file, so any text change leaves the PDF behind; say so in the pull request.

## URLs, anchors and links

- Section slug = its number with dots replaced by dashes (`5.9.2` → `5-9-2`).
- A chapter page is a top-level node of a book's tree: `/5/5-9`. Deeper sections are anchors on their chapter page: `/5/5-9#5-9-2`. `content:show` prints the URL of each section.
- References to other sections inside the text («انظر المبحث 3.2.1») are plain text, not links. Never start a paragraph with such a number (rule 3 above).
- Renumbering sections changes URLs, anchors, the subject index and the sitemap. Do it only when the author asks, and pass `--allow-structure` to the validator deliberately.

## Numbering rules

- Numbers are hierarchical (`5`, `5.9`, `5.9.2`); siblings run 1, 2, 3 … without gaps or repeats (`N.0` intros start at 0).
- A section's parent must exist; sections appear in numeric order.
- New numbered sections are created only by adding a numbered heading paragraph, and only on the author's request. The author approved restoring the two existing unnumbered book boundaries above without renumbering; no other structural additions are authorized by that exception.

## Arabic text rules

- Apply the author's text **verbatim**: same letters, hamzas (أ إ آ ء ؤ ئ), ى/ي, ة/ه, tatweel, punctuation and quotation marks (“ ” « » " ").
- Never remove, add or "fix" tashkeel, especially inside Quranic quotations `﴿ … ﴾`. Quranic text is copied exactly as supplied; never retype a verse from memory.
- Keep citations in the book's form, e.g. `﴿…﴾ (البقرة: 133)` or `[البقرة: 133]`. Remember the bracket form turns the paragraph into a callout.
- One paragraph = one array item in an edit file. No line breaks or tabs inside a paragraph.
- Spelling or grammar corrections are made only where the author asked, with `op: "fix"`.
- All files are UTF-8. Never round-trip the DOCX through another tool; use `npm run content:edit`.

## Editing workflow for scientific revisions

1. `git fetch origin && git switch -c codex/scientific-revision-NNN origin/main` (or another `codex/…` name). Never commit to `main`.
2. Locate the place: `npm run content:search -- "<words>"`, then `npm run content:show -- <section>`. Note the block number `[n]` (list items are `[n.m]`).
3. Write the edit file, for example `edits/2026-12-18-5-9-2.json` (kept in the branch as the record of the change):

```json
{
  "reason": "طلب المؤلف: إضافة فقرة جديدة وتصحيح فقرة في المبحث 5.9.2",
  "edits": [
    { "op": "insert-after", "section": "5.9.2", "block": 10,
      "paragraphs": ["<sub-heading line>", "<new paragraph>"] },
    { "op": "replace", "section": "5.9.2", "target": "<the full current text of the paragraph>",
      "paragraphs": ["<new paragraph 1>", "<new paragraph 2>"] },
    { "op": "insert-before", "section": "1.1.3", "block": 0, "paragraphs": ["…"] },
    { "op": "fix", "section": "5.9.2", "block": 1, "find": "محكم", "replace": "مُحكَم" }
  ]
}
```

   - Address the existing paragraph with `block` (from `content:show`) or `target` (its exact full text), not both.
   - `replace` swaps one paragraph for one or more; `insert-before` / `insert-after` add paragraphs next to it; `fix` replaces one exact string that occurs once in that paragraph.
   - New paragraphs get the book's standard body formatting. Insert a sub-heading as its own short paragraph, as the book does.
4. `npm run content:edit -- edits/<file>.json --dry-run`, then without `--dry-run`. The tool refuses to write when the generated files are out of date, when a target is missing or ambiguous, when new text would create a section heading, when brackets ﴿ ﴾ are unbalanced, or when any section other than the named ones would change. On success it updates the DOCX, runs `npm run parse` and prints a change summary.
5. `npm run content:validate -- --content-only` and read its report: the changed sections with before/after text, duplicate and overlap warnings, diacritics checks, search checks, and files changed outside the book content. Fix every error. Report every overlap warning to the author; do not reword the author's text to remove it.
6. `git diff --stat` and `git diff -- data/generated` to show exactly what changed (the DOCX diff is binary; the generated JSON is the readable diff).
7. `npm run typecheck && npm run lint && npm run build`.
8. Commit the DOCX, `data/generated/*`, `public/search-docs.json` and the edit file with a message that names the sections and the reason. Open a **draft** pull request only when the user allows it; paste the change summary and the validation result into its description and mention that the PDF is not updated.
9. Never merge, never enable auto-merge, never push to `main`, never deploy. Publishing happens only when the author approves and merges.

## Operations (backups, environments, deploys)

- `docs/ops/` is the source of truth for infrastructure: backups and restore, environments and access, deploy and rollback checklist, security review, and the PR 7 migration reconciliation.
- Databases: production is the Neon branch `production`; Vercel previews use the Neon branch `preview` (schema only, no real user data). Never point a local or preview environment at production, and never use `prisma db push`.
- Migrations must be additive. The PR 7 tables `ReadingMetric` and `MetricReceipt` existed on production without a migration record until 2026-12-25, when they were found dropped (they were empty). Before deploying PR 7, re-check production read-only: if the tables are absent and `_prisma_migrations` has no `20261221000000_reading_metrics` row, apply it with plain `prisma migrate deploy`; only if they exist again use `migrate resolve --applied`. See `docs/ops/pr7-migration-reconciliation.md`.
- Before any deploy or production migration, run the "Database backup" workflow manually and follow `docs/ops/deploy-rollback.md`.
- Branch ownership: `codex/*` belongs to Codex, `ops/*` to Claude Code. Do not commit to another agent's branch; propose changes in a PR comment or a separate branch.

## Safety rules for agents

- Do not use production secrets. The build needs only the placeholder variables in `.env.example` and CI (`NEXT_PUBLIC_DATA_BACKEND=prisma`, `NEXT_PUBLIC_SITE_URL`, a dummy `DATABASE_URL`). Never ask for or store tokens or passwords in the repository or in chat.
- Do not run database migrations, seeds or scripts against a real database.
- Do not edit `data/generated/*` or `public/search-docs.json` by hand; they must equal what `npm run parse` produces (the validator checks this).
- Keep each pull request to one coherent set of author-approved changes.
- When a requested change is unclear, or the target paragraph cannot be found exactly, stop and ask instead of guessing.

## Architecture

- RTL Arabic (`dir="rtl" lang="ar"`), manuscript theme (paper/ink/gold), Amiri / Reem Kufi / Noto Naskh fonts; dark/light via `next-themes` (class strategy).
- Routes: `/` (landing), `/[bab]` (book), `/[bab]/[chapter]` (reader, sections as anchors), `/toc`, `/subject-index`, `/contact`, `/ask`, `/dashboard` (admin).
- **Full-text search**: FlexSearch with the Arabic normalizer in `lib/arabic.ts`; corpus `public/search-docs.json`; Ctrl+K palette in `features/search/`.
- **Auth + discussions**: repository pattern — `interfaces/` (contracts), `services/` (business logic + permissions), `repositories/` (LocalStorage adapters, or REST adapters in `repositories/rest/`). UI goes through React contexts (`features/auth`, `features/notifications`) → services → repositories. Roles: `user` and `admin`.
- **PostgreSQL backend**: `NEXT_PUBLIC_DATA_BACKEND=prisma` makes `services/container.ts` use the REST adapters, which call `app/api/**`. API routes use Prisma 7 + `@prisma/adapter-pg` + cookie sessions (`lib/server-auth.ts`, scrypt hashing). Server-side permission checks reuse `services/permissions.ts`; identity comes from the session cookie only. Prisma 7: the datasource URL lives in `prisma.config.ts`; `PrismaClient` needs a driver adapter.
- **Visitor comments, questions and contact messages** are stored in the database and moderated in `/dashboard`; email notifications go through Gmail SMTP (`lib/email.ts`).

## Code style

- DO NOT add comments unless explicitly requested.
- Server Components by default; mark interactive islands with `"use client"`.
- React 19 hook rules are strict; avoid `setState` inside `useEffect`.
- `lib/content.ts` is server-only (reads generated JSON via `fs`).

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
