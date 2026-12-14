# Sanket: Progress

## Current state

- Release: MVP (v0.1 → v0.2). Nothing outside this release is in progress.
- Phase: 0 Setup
- Last completed task: **0.7** App shell: header, sidebar, footer
- App root: this repository
- `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass. The shell is on every route.
- Next task: **0.8** Connect repo to Vercel; first preview deploy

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
