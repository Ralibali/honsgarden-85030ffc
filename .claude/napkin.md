# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-12-27] The full build cannot reach the database from a cloud session**
   Do instead: run lint, types and tests here, and read the build result on the pull request. `verify:seo` stops on `dist/blogg/index.html`.
2. **[2026-12-27] `npm ci` stops with 403 on cdn.sheetjs.com in a cloud session**
   Do instead: install with `xlsx` 0.18.5 from npm in `package.json` and the lock file, then restore both files before you commit.
3. **[2026-12-27] Vite fails with EAFNOSUPPORT on `::` in a cloud session**
   Do instead: start it with `--host 127.0.0.1`.

## Domain Behavior Guardrails
1. **[2026-12-27] A merge to `main` goes live at once**
   Do instead: merge only what Christoffer has approved.
2. **[2026-12-27] The flock planner finds a breed by its name in lower case**
   Do instead: link with `?ras=` + `breedName.toLowerCase()`, and add new breeds to `src/data/breedLayingRates.ts`.
