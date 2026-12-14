# Sanket: Progress

## Current state

- Release: MVP (v0.1 → v0.2). Nothing outside this release is in progress.
- Phase: 0 Setup
- Last completed task: **0.1** Next.js + TypeScript (strict) + Tailwind + shadcn/ui
- App root: this repository
- `pnpm lint` and `pnpm typecheck` pass. `pnpm test` is not defined until task 0.3.
- Next task: **0.2** ESLint, Prettier, Husky + lint-staged, and the remaining npm scripts

## Session log

### 2026-12-15 — Task 0.1

- Started with docs only: no git repository and no `PROGRESS.md`.
- Scaffolded Next.js 16.5.1 (App Router, `src/`, strict TypeScript, Tailwind 4) and ran `shadcn init -d` (preset `base-nova`). See ADR-015.
- Root layout uses an explicit `children` prop so typecheck does not need generated `.next` route types.
- `pnpm lint` passed. `pnpm typecheck` passed. `pnpm test` has no script yet (task 0.3).
- Assumption: the existing docs folder is the app root, so `docs/` stays where ARCHITECTURE.md puts it.
