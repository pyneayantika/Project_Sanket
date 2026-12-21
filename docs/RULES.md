# Sanket: Rules

> Non-negotiable rules for anyone (human or AI agent) working on this repo.
> If a task would break a rule, stop and flag it instead of working around it.

---

## 1. Product and data rules

1. **No real customer data in the repo, in fixtures, in screenshots, or on the public deployment.** Synthetic data only.
2. **No personal data fields** anywhere in schemas or templates: no names, phone, email, PAN, Aadhaar, addresses, account numbers, dates of birth.
3. **Portfolio data never leaves the browser** in public mode. No `fetch` / API call may include loan- or policy-level data.
4. **Never claim compliance.** Use "supports", "mapped to", "aligned with". Never "RBI-compliant", "IFRS S2-compliant", "validated", "certified".
5. **Every number shown must be traceable** to a formula in `METHODOLOGY.md` and a function in `src/engine/`.
6. **Assumptions are always visible.** Data mode and `custom assumptions` state appear on every page and every export. The methodology version appears on every export, not on screen (PO, ADR-084).
7. **Disclaimer on every export and the footer:** "Illustrative prototype. Coefficients not validated. Not regulatory, credit or investment advice."
8. **No references to any real institution's data, logo or branding** in the public build. Entities are generic: NBFC, HFC, GI.
9. **Map of India** must use boundaries consistent with the official depiction of India; record the source in `manifest.json`.
10. **Attribution** for every external data source on the About / footer, matching `DATA_ATTRIBUTION` in `src/config/exports.ts` and the sources in `public/data/manifest.json`: IMD gridded data, World Bank CCKP (Copernicus ERA5 and CMIP6, CC BY-SA 4.0), NOAA IBTrACS, LGD / Bharatmaps boundaries via DataMeet (CC0), GHSL population (CC BY 4.0) and NGFS scenario names. Open-Meteo (CC BY 4.0) is added when V1 early warning ships.

## 2. Methodology rules

1. `METHODOLOGY.md` is the source of truth. Code follows the document, not the other way round.
2. **No hard-coded coefficients** in engine or UI code. All values come from `src/config/*` merged with user overrides.
3. Any change to a formula, threshold or default coefficient requires: doc update → version bump → `DECISIONS.md` entry → golden test update.
4. Internal units: rupees as numbers; probabilities and rates as decimals [0, 1]. Convert only at the display layer.
5. Clamp everything that has a natural bound (PD ≤ 0.99, LGD ≤ 1, scores 0–100). ΔECL must never be negative.
6. When data is missing, **exclude and report**, never silently impute in the engine. (Imputation happens only in the pipeline and is flagged via `confidence`.)

## 3. Engineering rules

1. **TypeScript strict mode.** No `any` (use `unknown` + Zod). No `@ts-ignore` without a comment explaining why.
2. **`src/engine/` is pure:** no React, no DOM, no `fetch`, no `Date.now()` (pass time in), no randomness.
3. **Every engine function has tests** (unit; golden where a worked example exists; property tests for monotonicity and bounds).
4. **Small, focused changes.** One task per commit/PR. Conventional commits: `feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`, `data:`.
5. **New dependency** → justify in `DECISIONS.md` (size, licence, maintenance). Prefer what is already in the stack.
6. **No secrets in code.** Keys only in environment variables; never `NEXT_PUBLIC_` for secrets.
7. **Components:** server components by default; client components only where interaction needs them. Keep files under ~300 lines; extract otherwise.
8. **Naming:** `camelCase` functions/variables, `PascalCase` components/types, `SCREAMING_SNAKE` constants, segment codes exactly as in METHODOLOGY.md.
9. **Formatting of money:** use `formatCrore()` from `src/lib/format.ts` everywhere; Indian digit grouping where rupees are shown.
10. **Accessibility:** every chart and the map has a table alternative; colour is never the only signal (add labels / icons for RAG).
11. **Performance budgets:** route JS < 250 KB gzipped (excluding map tiles); scoring 100k rows < 3 s.
12. **Errors:** user-facing messages say what happened and what to do; technical detail goes to the console without row data.

## 4. AI feature rules (Ask Sanket)

1. Sends **aggregates only**; enforce in code with a schema on the request body.
2. Answers must be grounded in engine outputs via tool calls; the model must not invent numbers.
3. Must refuse: compliance verdicts, credit decisions about individuals, investment advice.
4. Off by default in `YOUR DATA` mode; requires explicit opt-in per session.
5. Show the user which data was sent, and which provider and model answered.
6. **Model-agnostic code:** call LLMs only through `src/lib/llm/adapter.ts`. No provider SDK or model ID anywhere else; model IDs come from env vars.
7. **No DeepSeek-hosted API or app**, and no provider that stores or trains on data outside the approved list, for anything beyond synthetic demo data. DeepSeek *open weights* are allowed when served by an approved host (Groq, OpenRouter for demo; self-hosted in enterprise).
8. **Enterprise mode uses `selfhosted` only.** Code must refuse external providers when `NEXT_PUBLIC_DEPLOYMENT=enterprise`.
9. Every provider must pass the same guard (`guard.ts`) and evaluation set before being enabled by default.

## 5. Working rules for Claude Code / Cursor

1. Before a task, read `CLAUDE.md`, the relevant section of `PRD.md`, and `METHODOLOGY.md` if numbers are involved.
2. **Plan first** for any task touching more than one file; list files to change and tests to add.
3. Write or update tests **before** or **with** the code, never after "done".
4. Run `pnpm lint && pnpm typecheck && pnpm test` before declaring a task complete.
5. Tick the task in `ROADMAP.md`; add a line to `DECISIONS.md` for any non-trivial choice.
6. Never delete or weaken a failing test to make CI pass; fix the cause or flag it.
7. If a requirement is ambiguous, choose the simplest option consistent with these docs and note the assumption in the PR / commit message.
