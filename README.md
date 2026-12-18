# Sanket

**Climate risk signals for Indian finance.**

Sanket is a district-level climate risk engine for retail-heavy financial groups. It turns heat, extreme rain and cyclone hazard into climate-adjusted credit losses, a forward-looking view of insurance exposure, and group-level correlated risk across lending and insurance, with an event simulator, backtest and business case.

> ⚠️ Illustrative prototype. Runs on synthetic data. Coefficients are not validated. Not regulatory, credit or investment advice.

## Why

Climate risk in Indian finance arrives through millions of small borrowers and policyholders, district by district. Global tools are built for sovereigns and large corporates, and each entity in a group sees only its own book. Sanket shows the combined picture and turns it into decisions. See [`docs/BRIEF.md`](docs/BRIEF.md).

## Features (MVP)

- District hazard map: heat, rain, cyclone; baseline, 2030, 2050 under NGFS-proxy scenarios
- Entity scorecards: climate PD, LGD, ECL overlay, expected claims
- Group overview: correlated exposure, concentration, hotspots
- Event simulator: "cyclone hits the coast → group impact → suggested actions"
- Editable assumptions with sensitivity view
- Backtest Lab: "would have flagged X% of stressed districts, Y weeks ahead" (point-in-time, on the 2024 heatwave and Dec 2023 Chennai floods)
- Business Case: annual value, payback and 3-year ROI, exported to Excel with live formulas
- Bring-Your-Own-Data: upload your portfolio; processed in your browser only
- Insurance exposure layer: sum insured in high-hazard districts today vs 2030 / 2050
- Regulatory mapping (RBI, IRDAI, BRSR Core, IFRS S2, Ind AS 109); PDF and Excel exports
- Coming in V1: 7-day early warning, NatCat output import, crop insurance exposure map
- Ask Sanket: plain-language Q&A on aggregated results, using a swappable open model (Groq, DeepSeek via OpenRouter, Gemini, local Ollama, or self-hosted in enterprise)

## Quick start

```bash
pnpm install
pnpm dev
```

## Demo script (2 minutes)

The five-part narrative from [`docs/BRIEF.md`](docs/BRIEF.md) §9, then the ask. Run it on the demo data (DEMO · synthetic data in the header). Every figure is illustrative.

| # | Part | Where | Do | Say |
|---|---|---|---|---|
| 1 | **Problem** | Overview, then Hazard Map | Show the group KPIs and the hotspot table; open the map on heat. | "Each entity sees only its own book. The same districts drive risk in lending and insurance at once." |
| 2 | **Insurance shift** | Entities → GI | Read sum insured in Red districts today, then switch the header to 2050 · hothouse. | "The exposure in high-hazard districts grows on today's book, before any growth." |
| 3 | **Event** | Event Simulator | Run the preset "Odisha coast cyclone". | "One event: group loss across NBFC, HFC and GI, the split by district, and suggested actions." |
| 4 | **Proof** | Backtest Lab | Keep "North India heatwave 2024". Compare the two methods; open the hits / misses map; Export slide. | "Point-in-time: each flag uses only data available on its date. This is a method demo on synthetic DPD (see the banner), not evidence." |
| 5 | **Money** | Business Case | Choose Conservative; walk through the levers; Export Excel. | "Annual benefit, payback and 3-year ROI at conservative assumptions. The workbook has live formulas, so your team can replace every input." |
| 6 | **Ask** | — | — | "Share anonymised district-level DPD history and NatCat outputs by district for a real pilot. The Backtest Lab and Data page take your files in the browser; nothing is uploaded." |

Before the meeting: open each page once so the data is loaded, and keep the header on Baseline for parts 1 and 3 to 5.

## Docs

| Doc | Purpose |
|---|---|
| [PROMPT](PROMPT.md) | Prompts for building with Cursor and Claude Code, including handover |
| [PROGRESS](docs/PROGRESS.md) | Session log and current state |
| [SECURITY](docs/SECURITY.md) | PR and release security / privacy checklist |
| [RELEASE-PLAN](docs/RELEASE-PLAN.md) | MVP, V1, V2, V3 scope and gates |
| [BRIEF](docs/BRIEF.md) | Problem statement, UVP, goals, metrics |
| [PRD](docs/PRD.md) | Modules, user stories, acceptance criteria |
| [METHODOLOGY](docs/METHODOLOGY.md) | Every formula and assumption |
| [DATA](docs/DATA.md) | Sources, schemas, pipeline, data modes |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Stack, structure, reliability, scalability |
| [RULES](docs/RULES.md) | Product, data, engineering and AI rules |
| [TESTING](docs/TESTING.md) | Test strategy, golden tests, E2E |
| [ROADMAP](docs/ROADMAP.md) | Phased task checklist |
| [DECISIONS](docs/DECISIONS.md) | Decision log |
| [GLOSSARY](docs/GLOSSARY.md) | Terms |

## Data attribution

India Meteorological Department (IMD) gridded rainfall and temperature · World Bank Climate Change Knowledge Portal: Copernicus ERA5 and CMIP6 (CC BY-SA 4.0) · NOAA IBTrACS (public domain) · District boundaries: LGD / Bharatmaps, Government of India, via DataMeet (CC0) · GHSL population 2020, European Commission JRC (CC BY 4.0), for the synthetic demo book · NGFS scenario names (proxies only). Full list with URLs, dates and licences: `public/data/manifest.json`. Open-Meteo (CC BY 4.0) will be credited when the V1 7-day forecast goes live.
