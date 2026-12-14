# Sanket: Decision Log (ADR-lite)

> One entry per significant decision. Newest at the bottom.
> Format: ID · Date · Decision · Why · Alternatives considered · Consequences

---

### ADR-001 · Dec 2026 · Product name "Sanket"
- **Decision:** Name the product Sanket ("signal / early indication"); tagline "Climate risk signals for Indian finance".
- **Why:** Captures the early-warning value; Indian, short, memorable.
- **Alternatives:** Ritu ("season"), Kshetra ("region / field").
- **Consequences:** Run a trademark / domain check before any external or commercial use.

### ADR-002 · Dec 2026 · District level for MVP, pincode later
- **Why:** Open climate data resolution (0.25°–1°) and boundary availability make districts reliable; pincode adds false precision at MVP stage.
- **Consequences:** Some intra-district variation lost (e.g., coastal vs inland parts of one district).

### ADR-003 · Dec 2026 · Precompute hazard offline; ship static JSON
- **Why:** CMIP6 / IMD processing is heavy; free hosting cannot run it; static files are fast and cheap.
- **Alternatives:** Server-side processing (cost); live data APIs (limits, latency).
- **Consequences:** Data refresh = re-run Colab pipeline and commit new versioned files.

### ADR-004 · Dec 2026 · Scoring engine runs in the browser
- **Why:** ₹0 compute; strongest privacy story (portfolio never leaves the machine); simple deployment.
- **Consequences:** Large enterprise books (millions of rows) will need server-side compute in v1.

### ADR-005 · Dec 2026 · Next.js + Vercel Hobby + Open-Meteo + free-tier LLM (superseded for the LLM part by ADR-012)
- **Why:** Free, fast to build with Claude Code, adequate for a personal non-commercial prototype.
- **Consequences:** Non-commercial terms apply; enterprise use requires a different hosting and data licence setup. Free-tier LLM and Vercel Hobby content may be used by providers, hence synthetic / aggregated data only.

### ADR-006 · Dec 2026 · NGFS scenarios proxied by CMIP6 SSPs
- **Mapping:** Net Zero 2050 → SSP1-2.6; Delayed Transition → SSP2-4.5; Current Policies → SSP3-7.0.
- **Why:** NEX-GDDP provides downscaled SSP data; NGFS physical-risk outputs are not district-level for India.
- **Consequences:** Approximation, flagged in UI (assumption A-09).

### ADR-007 · Dec 2026 · Synthetic data only on public deployment; BYOD in browser
- **Why:** Privacy, IP and provider terms.
- **Consequences:** Real-data demos happen only via local upload or a private enterprise deployment.

### ADR-008 · Dec 2026 · Multiplicative PD uplift with cap
- **Decision:** `PD_climate = PD_base × min(3.0, 1 + Σ β·h)`.
- **Why:** Simple, explainable, monotonic; cap prevents unrealistic compounding across perils.
- **Alternatives:** Logit shift (more realistic at high PD, harder to explain); per-peril max.
- **Consequences:** Revisit when calibrating on real data (v0.3).

### ADR-009 · Dec 2026 · Backtest Lab with real hazard timing and synthetic DPD
- **Decision:** Demo backtests use real IMD hazard data for 2024 heat and Dec 2023 floods, with a synthetic DPD panel containing a planted effect; real DPD only via BYOD or private deployment.
- **Why:** Shows the method credibly without real customer data; makes the "ask" for anonymised DPD concrete.
- **Consequences:** Demo results must be labelled as a method demo, never as evidence. Point-in-time leakage tests are mandatory.

### ADR-010 · Dec 2026 · Business case built in-app, exported to Excel with live formulas
- **Decision:** ROI calculator is a module fed by engine outputs; Excel export carries formulas.
- **Why:** One source of truth; finance can audit and edit in their own tool.
- **Alternatives:** Standalone spreadsheet (drifts from engine numbers).

### ADR-011 · Dec 2026 · India NBFC-sector focus; generic public build
- **Decision:** Design for Indian financial groups and the NBFC sector first; public build uses generic entity labels (NBFC, HFC, GI).
- **Why:** Clear wedge market; avoids using any real institution's name, data or branding publicly.

### ADR-012 · Dec 2026 · Pluggable LLM layer, open models first
- **Decision:** All LLM calls go through an OpenAI-compatible adapter with provider fallback. Defaults: Groq free tier (open model) → OpenRouter free (DeepSeek V3) → Gemini free; Ollama for local; self-hosted open weights (DeepSeek / Qwen / Llama / gpt-oss) for enterprise.
- **Why:** ₹0 for the demo; no vendor lock-in; free-tier limits change often so fallback is essential; the enterprise privacy story is strongest when an open-weight model runs inside the organisation's own cloud.
- **Not chosen:** DeepSeek's own hosted API (data leaves to an external jurisdiction; Indian government guidance has flagged confidentiality risks with such AI apps); Grok (current models paid-only; released open weights are very large, under restrictive or dated terms, and impractical to self-host for free).
- **Consequences:** Must maintain an evaluation question set; tool-calling quality varies by model, so the adapter supports a context-mode fallback.

### ADR-013 · Dec 2026 · MVP scope: lending in depth, insurance as exposure layer, group view
- **Decision:** MVP builds the full lending engine; insurance shows exposure and climate-shifted exposure (SI in Red today vs 2030 / 2050) with illustrative claims only; the group view combines both.
- **Why:** Insurance already runs NatCat / CAT models and has an IRDAI mandate; rebuilding catastrophe modelling would duplicate existing work and look weaker. Lending has no existing tool. The cross-entity view is the unique value.
- **Alternatives:** Lending only (loses the insurance mandate pull); insurance only (competes with NatCat, high complexity).
- **Consequences:** V1 must import NatCat outputs; claims figures in MVP are always labelled illustrative.

### ADR-014 · Dec 2026 · Release path MVP → V1 → V2 → V3 with decision gates
- **Decision:** Releases defined in RELEASE-PLAN.md; early warning moves from MVP to V1; crop (PMFBY) exposure map in V1, crop module in V2; health in V2; life in V3.
- **Why:** Keep the MVP buildable part-time in 6–8 weeks; tie later scope to real data, a sponsor and interview evidence.

---

### ADR-015 · Dec 2026 · App scaffold on Next.js 16 and shadcn base-nova
- **Decision:** The app root is this repository. Task 0.1 uses Next.js 16.5 (App Router, `src/`, TypeScript strict, Tailwind 4) and `shadcn init -d` (preset `base-nova`, Base UI). Root layout props are typed as `{ children: ReactNode }` so `tsc --noEmit` does not depend on generated `.next` route types.
- **Why:** ARCHITECTURE.md specifies the current stable Next.js and shadcn/ui. The shadcn CLI default in Dec 2026 is base-nova, which avoids pinning the older Radix preset. CI runs typecheck before a production build, so layout props cannot rely on files Next generates into `.next/`.
- **Alternatives:** Radix preset (`--base radix`); keep the template's `LayoutProps` and generate types before typecheck.
- **Consequences:** UI primitives come from `@base-ui/react`. Switching to Radix later means re-initialising components.

### ADR-016 · Dec 2026 · Config units and CI gates for the scaffold
- **Decision:** Coefficients live in `src/config/`. Rates from the methodology are stored as decimals (an 8% damage ratio is `0.08`; 0.5 pp is `0.005`; 12% is `0.12`). Business-case money is stored in rupees. Assumption ids stop at A-16. Insurance segments have no β. Regulatory clause rows stay empty until the methodology lists them. CI runs the TESTING.md §8 steps. The 95% engine and 70% overall coverage gates, and Lighthouse score thresholds, are not failing checks until scoring code and the app shell exist. Lighthouse runs via `npx lighthouse@12` on pushes to `main`, not as a package dependency. Playwright with axe runs on pull requests.
- **Why:** RULES.md requires decimal rates and rupee amounts inside the engine, while METHODOLOGY.md prints some of those same inputs as percents, percentage points, and crore. A-17 is not in the methodology. Enforcing the coverage percentages on the scaffold would fail every commit before Phase 2.
- **Alternatives:** Store the printed percents and convert at each call site. Add Lighthouse as a devDependency. Fail CI on the 70% coverage gate now.
- **Consequences:** Call sites must not treat damage ratios as percents. The insurance composite score is still unspecified, so no insurance β was added.

### ADR-017 · Dec 2026 · Pipeline toolchain on Python 3.11
- **Decision:** The offline pipeline uses a Python 3.11 virtualenv and `imdlib` for IMD grids. `imddata` is not used. District simplification uses `npx mapshaper`. Climate downloads wait for an approved volume estimate; the first proposed fetch is boundaries, LGD codes, IMD rain and Tmax for 1991–2024, and the IBTrACS North Indian CSV. ERA5, NGFS bulk files, and Open-Meteo are not in that fetch. NEX-GDDP-CMIP6 waits until task 1.6 and a model count.
- **Why:** ARCHITECTURE.md requires Python 3.11. `imddata` 0.2 requires Python ≥ 3.12. The methodology’s baseline is 1991–2020, with 2023–2024 needed for the synthetic DPD panel, and a whole-file NEX ensemble is terabytes.
- **Alternatives:** `imddata` on Python 3.12. The `topojson` npm package instead of mapshaper. Downloading every NEX-GDDP global file.
- **Consequences:** IMD access goes through `imdlib`’s public yearly files. If those endpoints require a portal login, stop and ask before creating an account.

<!-- Template
### ADR-0XX · <date> · <title>
- **Decision:**
- **Why:**
- **Alternatives:**
- **Consequences:**
-->
