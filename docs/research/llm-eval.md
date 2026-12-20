# Ask Sanket — LLM evaluation (ROADMAP 6.2b)

> **Default provider (public demo):** `groq` first in `LLM_FALLBACK_ORDER`, per `ARCHITECTURE.md` §9.5.  
> **Enterprise:** `selfhosted` only when `NEXT_PUBLIC_DEPLOYMENT=enterprise`.

## 1. Question set

Twenty fixed questions live in `src/lib/llm/eval-questions.ts`. They mirror executive-style prompts (EWCRS, hotspots, entity splits, heat filters, cyclone exposure, business case availability).

**Ground truth** is **not** from the LLM. Each question runs the aggregate query API (`getGroupSummary`, `getTopDistricts`, …) on the **committed demo portfolio** with app defaults:

- Mode: chronic  
- Horizon: baseline  
- Scenario: delayed  

CI proves every question passes in `src/lib/llm/__tests__/eval-questions.test.ts`.

## 2. What we measure before release

| Check | Automated | Notes |
|---|---|---|
| Cited numbers match aggregate tools | Yes (eval-questions test) | LLM must use tools / context mode |
| No row-level fields in payloads | Yes (guard + privacy tests) | |
| Refusal (compliance / credit / investment advice) | Yes (`guard.ts` + unit tests) | |
| Provider fallback on 429 | Yes (`fallback.test.ts`) | E-14 UI uses mocked `/api/ask` |
| Enterprise blocks external APIs | Yes (`env.test.ts`, E-15) | |

## 3. Live provider runs (optional, PO machine)

Do **not** run in CI. Requires real keys in `.env.local`.

```bash
node scripts/llm-eval.mjs
# or
RUN_LLM_EVAL=1 pnpm vitest run src/lib/llm/__tests__/eval.live.test.ts
```

This runs the first five questions per configured provider and appends a markdown table to `docs/research/llm-eval-live-appendix.txt` (gitignored) for you to paste here.

Record manually:

| Provider | Model (env) | Avg latency (5 Q) | Numeric accuracy (spot check) | Default? |
|---|---|---:|---|---|
| groq | `GROQ_MODEL` | — | — | **Yes (public)** |
| openrouter | `OPENROUTER_MODEL` | — | — | Fallback |
| gemini | `GEMINI_MODEL` | — | — | Fallback |
| ollama | `OLLAMA_MODEL` | — | — | Local dev |
| selfhosted | `SELFHOSTED_MODEL` | — | — | Enterprise only |

## 4. Decision log

| Date | Decision |
|---|---|
| 2026-12-21 | Default remains **Groq** for public demo; CI validates aggregate ground truth without calling providers. |