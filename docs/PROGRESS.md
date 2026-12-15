# Sanket: Progress

## Current state

- Release: MVP (v0.1 → v0.2). Nothing outside this release is in progress.
- Phase: 1 Data
- Last completed task: **1.0** Pipeline environment and download estimate
- App root: this repository
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass. The shell is on every route.
- **0.8** (Vercel preview) is still open. **1.1** (district boundaries) is still open.
- IMD rain and Tmax for **1991–2024** are in `pipeline/cache/` (gitignored). 68 files, about 871 MB. No years missing.
- Next task: **1.1** District boundaries. Checklist **1.2** (hot-day counts per district) stays open.

## Session log

### 2026-12-15 — Task 0.1

- Started with docs only: no git repository and no `PROGRESS.md`.
- Scaffolded Next.js 16.5.1 (App Router, `src/`, strict TypeScript, Tailwind 4) and ran `shadcn init -d` (preset `base-nova`). See ADR-015.
- Root layout uses an explicit `children` prop so typecheck does not need generated `.next` route types.
- `pnpm lint` passed. `pnpm typecheck` passed. `pnpm test` has no script yet (task 0.3).
- Assumption: the existing docs folder is the app root, so `docs/` stays where ARCHITECTURE.md puts it.

### 2026-12-15 — Tasks 0.2 and 0.3

- ESLint was already present from 0.1. Added Prettier, Husky with a lint-staged pre-commit, and the scripts `test`, `test:coverage`, and `test:e2e`.
- Added Vitest, Testing Library, fast-check, Playwright (Chromium), and axe. One passing check each: class-name join, a rendered paragraph, integer addition, the home heading, and an axe scan of `/`.
- `pnpm lint` passed. `pnpm typecheck` passed. `pnpm test` 3 passed. `pnpm test:coverage` ran. `pnpm test:e2e` 2 passed.
- Product docs other than this file and the roadmap ticks were left unchanged. `eslint-config-prettier`, `jsdom`, and `@vitest/coverage-v8` were added so the named tools could run.

### 2026-12-15 — Tasks 0.4, 0.5, and 0.6

- GitHub Actions runs install, lint, typecheck, coverage, and build on every push and pull request. Playwright and axe run on pull requests. Lighthouse runs on pushes to `main`.
- Added the ARCHITECTURE.md §3 folders. Route pages and API handlers are stubs. Engine, LLM, data, store, and worker files do not implement formulas. Zustand, Zod, and Comlink were not added.
- `src/config/` holds the methodology coefficients. `src/config/methodology-values.test.ts` locks them. Rates are decimals and business-case money is rupees (ADR-016). A-17 is not in METHODOLOGY.md, so no scaling factors were added. Insurance segments still have no β.
- `.gitignore` lists `.env.local`, `pipeline/cache/`, `pipeline/raw/`, and `pipeline/.venv/`. `.env.example` was already present and was left as-is.
- `pnpm lint` passed. `pnpm typecheck` passed. `pnpm test` 11 passed. `pnpm build` passed.

### 2026-12-15 — Task 0.7

- Header shows the demo data-mode banner, methodology v0.1, assumption state, horizon and scenario selectors, and an Export link on every page.
- Sidebar lists every PRD §1 module. Early Warning is marked V1. Overview is `/`.
- Footer uses the RULES.md §1.7 disclaimer, source attributions, a labelled RAG legend, and `formatCrore()` for the display unit.
- Baseline disables the scenario selector because baseline is observed climatology. Shell state is React context, not a new package. Default scenario, once a future horizon is chosen, is delayed.
- `pnpm test` 17 passed. Playwright axe on the home page passed.

### 2026-12-15 — Task 1.0

- Added a Python 3.11.9 virtualenv at `pipeline/.venv` (gitignored, about 560 MB) and pinned the named packages in `pipeline/requirements.txt`.
- `imdlib` 0.4.0 is the IMD client. `imddata` requires Python ≥ 3.12, so it is not installed. Mapshaper is the simplifier, invoked later with npx.
- `pipeline/README.md` lists each DATA.md §2 script, its inputs, outputs, order, runtime, and disk use, plus the download estimate. No climate request was made.
- `pipeline/tests/test_toolchain.py`: 3 passed. ESLint ignores `pipeline/.venv`.
- Waiting for approval before the first fetch (about 0.9–1.0 GB, about 71 calls). NEX-GDDP-CMIP6 is estimated and not included.

### 2026-12-15 — IMD fetch trial (checklist 1.2 is still the hot-day metric)

- Added `pipeline/01_fetch_imd.py`. It uses `imdlib`, skips a year that is already cached, logs each year, and stops after 3 consecutive failures. `imddata` was not used: it requires Python ≥ 3.12.
- Downloaded 2020 only. Rain `25,495,560` bytes. Tmax `1,406,904` bytes. A second run skipped both files.
- Saved 15 June 2020 maps to `pipeline/qa/imd_rain_20200615.png` and `pipeline/qa/imd_tmax_20200615.png`.
- Pipeline tests: 7 passed. The remaining 33 years were not requested.

### 2026-12-15 — IMD archive 1991–2024

- Ran `pipeline/01_fetch_imd.py --start 1991 --end 2024`. Exit code 0. 2020 was skipped. The other 66 files downloaded. No repeated-error stop.
- Rain: 34 files, 865,107,540 bytes. Tmax: 34 files, 47,738,636 bytes. Total 912,846,176 bytes. Files stay in `pipeline/cache/archive/` and are not committed.
