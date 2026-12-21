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
| groq | `openai/gpt-oss-120b` (live, 2026-12-21) | 1.4 s (12 answers, §5) | 12 of 12 after ADR-082 fixes | **Yes (public)** |
| openrouter | `OPENROUTER_MODEL` | — | — | Fallback |
| gemini | `GEMINI_MODEL` | — | — | Fallback |
| ollama | `OLLAMA_MODEL` | — | — | Local dev |
| selfhosted | `SELFHOSTED_MODEL` | — | — | Enterprise only |

## 5. Live end-to-end check on the public site (2026-12-21, ADR-081 / ADR-082)

Six questions asked through the real page at `sanket-ashen.vercel.app/ask` (demo data, baseline · delayed), 20 s apart. Ground truth comes from the aggregates the page actually sent (the gzip request body, unzipped), never from the model. An answer passes when it is HTTP 200, names every expected district, contains every expected number (to 0, 1 or 2 decimals) and has a link to an in-app screen.

| ID | Question | Expected (from engine) | Tool the model called |
|---|---|---|---|
| Q1 | Which three districts carry the most group climate risk, and what is the group climate risk score? | Puducherry, Chennai, Chengalpattu; 39.59 | seed summary |
| Q2 | What is the group ΔECL in crore? | ₹38.26 crore | seed summary |
| Q3 | How much group exposure sits in Red districts? | ₹1,207.3 crore | seed summary |
| Q4 | Which NBFC MSME districts have the highest heat hazard score? Top three. | Adilabad, Yavatmal, Kumuram Bheem Asifabad | `getTopDistricts` (heat, NBFC_MSME) |
| Q5 | How exposed is Pune? | Pune; ₹52.35 crore | `getDistrictDetail` (by name) |
| Q6 | Which three districts have the largest climate-driven credit loss (ΔECL)? | Chennai, Ganjam, Cuddalore | `getTopDistricts` (sort `delta_ecl`) |

| Build | Passed | What failed |
|---|---|---|
| Before ADR-082 (first live answer) | Q1 wrong | Ranked from the hotspot list: missed Puducherry, bare codes, no group score, table shown as pipes |
| Prompt + seed + rendering (`5bb2066`) | 3 of 6 | Q1 no group score; Q4–Q6 "busy" (cause not logged yet) |
| + failure logging, glossary (`de90158`) | 5 of 6 | Q1 no group score. Log then showed groq `400 tool_use_failed`: `/band: expected string, but got null` |
| + group-score wording (`d5f8782`) | 5 of 6 | Q4 the same `tool_use_failed` |
| + null allowed on optional tool arguments, one retry (`8e5beaa`) | **12 of 12** (two rounds) | none; no provider errors logged |

Limits: one provider (groq), six questions, demo data and one view. Groq's free tier caps tokens per minute, so a fast burst of questions can still return "busy".

## 4. Decision log

| Date | Decision |
|---|---|
| 2026-12-21 | Default remains **Groq** for public demo; CI validates aggregate ground truth without calling providers. |
| 2026-12-21 | Live check on the public site: 12 of 12 after ADR-082 (§5). Keep `openai/gpt-oss-120b` on groq. |