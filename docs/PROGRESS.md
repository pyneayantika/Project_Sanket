# Sanket: Progress Log (handover between Cursor and Claude Code)

> Updated at the **end of every working session**, whichever tool you used.
> The next session (in either tool) reads this first. Newest entry at the top.
> ROADMAP.md ticks say *what* is done; this log says *where we stopped and why*.

---

## Current state

| Field | Value |
|---|---|
| Release | MVP (v0.x) |
| Current phase / task | **UI design pass, tab by tab, per the Sanket design system** (ADR-083, ADR-084): Hazard Map, Event Simulator (ADR-085), Entities (ADR-086), Overview (ADR-087), Scenarios (ADR-088), Backtest Lab (ADR-089) and Business Case (ADR-090), Assumptions (ADR-091) and the simple pages (ADR-092) done; the UI pass is complete. Trial setup added (ADR-094). Next: then Scenarios, Backtest Lab, Business Case. 6.5 video after the pass. |
| Active branch | `main` (Cursor) and `claude/dreamy-gates-v8bhw0` (Claude Code), fast-forwarded into `main` |
| Last green CI commit | `2c0e011` on `main` (CI run 50833459205). |
| Data status | IMD rain and Tmax, 1991–2024, cached and gitignored. LGD master list committed. District crosswalk committed (provisional, ADR-025). `districts.topo.json`: 775 features (773 analysed, 2 outline only). CCKP 64 files cropped and cached. `hazard_raw` / `hazard_scores` v0.1: 792 records (790 master districts + Mahe, Yanam), heat, rain and cyclone. IBTrACS NI v04r01 cached (gitignored); `cyclone_index.v0.1.json` 792 records. |
| Blockers | Official LGD modifications report to replace the provisional crosswalk before any pilot (4 VERIFY rows, Sankoo). 0.8 (Vercel) still open. |

---

## Session log

### 2026-12-27 · Demo video (ADR-100)

- Shot an 86 s captioned demo of the live site (Overview → Hazard Map → Event Simulator → Scenarios → Backtest Lab → Business Case → Early Warning) and saved the script as `scripts/demo-video.mjs` (`pnpm demo:video [url]`; writes `.screens/sanket-demo.mp4`).
- ERA5 provisional fetch day 1: 340 of 773 districts (8,621 units); two more daily runs needed.

### 2026-12-26 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Data refresh v0.1.1 (ADR-099)
**Did (PO request):**
- IMD 2025 rain and Tmax cached (complete). 2026 not published by IMD; nothing partial cached.
- ERA5 gap fetcher (`06_fetch_era5_recent.py`) built and tested offline: resumable, within quota, every row `reanalysis, provisional`. **Not run yet**: `archive-api.open-meteo.com` is not allowed in the build environment.
- IBTrACS re-checked: byte-identical, cyclone index 0 differences. Storm catalogue built: 22 storms, 5 provisional.
- DATA.md §2.1, QA report and manifest updated; data version v0.1.1; no published file or score changed.
- No 2025–2026 presets (they wait for the acute method).

**Tests:** passing: pipeline pytest (123), lint, typecheck, unit tests (1067) and coverage gates, perf, build, e2e 23 of 23.

**Next:** allow the Open-Meteo host, then run the ERA5 fetch on three consecutive days (it resumes), then `90_manifest.py`. Then define the acute method (V1-PLAN A2).

### 2026-12-26 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Ask Sanket no-key preview (ADR-098)
**Did (PO request):** without an AI key, `/ask` shows a preview for visitors instead of a developer note:
- how it works;
- what leaves the browser and what never does;
- the examples, with links to the live pages;
- the admin steps folded away.

With a key (the live site), nothing changes.

**Tests:** passing: lint, typecheck, unit tests (1066, 2 new) and coverage gates; the build; e2e 23 of 23, including E-09 (no key) and axe. No phone overflow.

### 2026-12-25 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Early Warning V1 preview (ADR-097)
**Did (PO request):**
- `/alerts` is no longer blank: a dark-ground preview of V1 with:
  - why early warning comes next (Backtest Lab 0.9× vs 2.8×, with the demo caveat);
  - the forecast → detect → alert → act flow;
  - an empty alert-table layout;
  - the V1a and V1b feature lists with priorities;
  - links to the live tabs.
- Saved the PO's plan as `docs/V1-PLAN.md`. Lift corrected to 0.9× (engine value); "validated" became "tested".

**Tests:** passing: lint, typecheck, unit tests (1064, 5 new for the preview) and coverage gates; the build; e2e 23 of 23, including axe on every nav page. No phone overflow.

### 2026-12-25 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Overview map takes the width (ADR-096)
**Did (PO request):**
- The Overview map now uses the full right side (912 px wide at 1600 px, from about 380 px). The 16 hotspots sit under it as cards in a grid, all visible without scrolling a column.
- Picking a card when the map has scrolled away brings the map back into view.
- The map's space is held while it loads, so nothing jumps.

**Tests:**
- Passing: lint, typecheck, unit tests (1059) and coverage gates; the build.
- The CLS test passes (it caught the jump first and drove the fix).
- E2E: 22 of 23 in the full local run. E-01 took 3.17 s under parallel load; it passed twice on its own just before. This is the open E-01 question.

### 2026-12-23 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Map click ripple (ADR-095)
**Did (PO request):** clicking a district now shows a circular ripple from the click point instead of a rectangular focus box, on every map. The box was the focus ring around the clicked shape's bounding box; it is removed for map shapes only, which aren't in the tab order. The ripple is skipped with reduced motion.

**Tests:**
- Passing: lint, typecheck, unit tests (1058) and coverage gates; the build.
- E2E: 23 of 23 locally, axe and E-01 included.
- Two new map tests cover the ripple and reduced motion.

### 2026-12-23 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Horizon windows corrected in the docs
**Did (PO approval):** METHODOLOGY.md §2 and `pipeline/README.md` gave the future windows as 2021–2040 and 2041–2060. The pipeline, the data and METHODOLOGY §3.3 and §4 use the CCKP periods 2020–2039 and 2040–2059. Both documents now say so. This is a wording fix only: no score, formula or data change, and the methodology version stays v0.12, so the trial version freeze (ADR-094) is unaffected.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Business case document
**Did (PO request):** wrote `docs/BUSINESS.md`, the business case in plain words, built from BRIEF, CASE-STUDY, RELEASE-PLAN and METHODOLOGY §13. It covers:
- the problem, the product and how it works (with a flow diagram);
- why it is built this way;
- value by user and the five rupee levers, with the worked example;
- market models and where the MVP stands, including what is not proven;
- lessons and the V1 and V2 plans;
- the end goal;
- three ways to try it, risks and a plain-words glossary.

Linked from the README docs table. No code change.

**Tests:** unit tests pass, including the README contract test.

**Next:** unchanged; 6.5 demo video and the MVP gate interviews.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Trial setup (ADR-094)
**Did (PO request, before real-data trials):**
- **Pilot label:** a "Pilot" chip next to "Methodology v0.12" in the header.
- **Methodology page:** a read-only page at `/methodology`, built from METHODOLOGY.md. The header link and every ⓘ reference go there instead of GitHub; the ⓘ links land on their section.
- **Trial notes:** a "For trial participants" panel. It says this is a pilot model, that the version stays fixed during a trial (any change comes with a new version, a dated note and notice), and that users should quote the version in feedback.

**Tests:**
- Passing: lint, typecheck, unit tests (1056) and coverage gates; perf 4 of 4; the build.
- New tests:
  - parser and page tests, including that every ⓘ section has an anchor and that no links or HTML get through;
  - an e2e test that clicks the header link, follows a section link and runs axe.
- E2E: 22 of 23 in a full local run. E-01 (Overview within 3 s) missed under parallel load and passed twice on its own; this is the open E-01 question.

**Next:**
1. PO: before inviting trial participants, agree each trial window and don't change the methodology version during it without notice.
2. 6.5: the demo video (PO records it).
3. MVP gate interviews.

**Open questions / decisions needed:**
- Should E-01 run on its own? Still open from ADR-088; it missed again under load today.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Methodology label links to METHODOLOGY.md (ADR-093)
**Did (PO request):** the header's "Methodology v0.12" is now a link to `docs/METHODOLOGY.md` (new tab, same target as the ⓘ references). The label text is unchanged, as golden rule 7 requires.

**Tests:**
- Passing: lint, typecheck, unit tests and coverage gates; the build; e2e 22 of 22 locally.
- The shell test checks the link's target, new tab and `rel`.

**Next:**
1. 6.5: the demo video (PO records it), when the PO is ready.
2. MVP gate interviews.

**Open questions / decisions needed:**
- Should E-01 run on its own? Still open from ADR-088.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · UI design pass: the simple pages (ADR-092)
**Did (PO request):** Data, Regulatory, Ask Sanket and Export on the dark ground, as the design system asks ("panels on dash-ground, no map").
- Content sits in card panels and primary buttons use the accent.
- The amber Ask note and the "To verify" tag are now neutral.
- The board summary stays light for print.
- Fixed a phone overflow on Regulatory (screen-reader labels escaping the table's scroll box).
- No content or behaviour change.

**Tests:**
- Passing: lint, typecheck, unit tests and coverage gates; perf 4 of 4; the build.
- E2E: 22 of 22 locally, axe included.
- The theme test covers the four pages, and the board summary and Early Warning staying light.

**Next:**
1. PO reviews the live pages; the UI pass is complete.
2. 6.5: the demo video (PO records it).
3. MVP gate interviews.

**Open questions / decisions needed:**
- Should E-01 run on its own? Still open from ADR-088.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · UI design pass: Assumptions (ADR-091)
**Did (PO request):** the Assumptions page in the LendingScreen layout, with the lending accent.
- The header with status and reset.
- A figures strip (editable values, changed values, group ΔECL now, U_MAX).
- The input panels in two columns.
- The sensitivity panel with a ΔECL range chart above its table.
- The thresholds and the register in full-width panels.
- Wide tables scroll on a phone.
- No coefficient, limit or engine change.

**Tests:**
- Passing: lint, typecheck, unit tests and coverage gates; perf 4 of 4; the build.
- E2E: 22 of 22 locally, axe included.
- New tests: the figures strip counts the changed values; the sensitivity chart; Assumptions uses the lending accent.

**Next:**
1. PO reviews the live Assumptions page.
2. Optional: Data, Regulatory, Ask Sanket and Export in the dark look.
3. 6.5: the demo video (PO records it).
4. MVP gate interviews.

**Open questions / decisions needed:**
- Restyle the remaining four light pages too?
- Should E-01 run on its own? Still open from ADR-088.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · UI design pass: Business Case (ADR-090)
**Did (PO request):** the Business Case in the LendingScreen layout, with the lending accent.
- The header with the case switch, reset and Export Excel.
- A figures strip (annual benefit, net, payback, 3-year ROI).
- Two chart panels in the tab's one accent, with off levers and the build cost in grey.
- The levers ranked under the charts, then the lever inputs in two columns and the costs.
- No formula, default or export change. With this, all seven main tabs are in the design system.

**Tests:**
- Passing: lint, typecheck, unit tests and coverage gates; perf 4 of 4; the build.
- E2E: 22 of 22 locally, including E-01 and axe.
- New tests: the ranked lever table follows the levers; Business Case uses the lending accent.

**Next:**
1. PO reviews the live Business Case.
2. 6.5: the demo video (PO records it) now that the UI pass is done.
3. MVP gate interviews.

**Open questions / decisions needed:**
- Should the remaining light pages (Data, Assumptions, Regulatory, Ask, Export) also move to the dark look? The design system names Assumptions for LendingScreen.
- Should E-01 run on its own? Still open from ADR-088.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · UI design pass: Backtest Lab (ADR-089)
**Did (PO request):** the Backtest Lab in the GroupOverviewScreen layout, with the Overview accent.
- **Left:** the settings, then four outcome tiles (hits, misses, false alarms, all clear), the headline and four key metrics for the chosen method.
- **Centre:** the full-height dark outcome map, with the method switch and the legend floating over it.
- **Right:** the register of flagged or stressed districts.
- **Below:** the method cards, metrics, segments and the DPD upload.
- The printable slide stays light. No engine, metric or methodology change; the method-demo banner is unchanged.

**Tests:**
- Passing: lint, typecheck, 1,047 unit tests and coverage gates; perf 4 of 4; the build; e2e 22 of 22 locally, axe clean, CLS under 0.1.
- New tests: outcome tiles and dark colours; the tiles and key metrics follow the method switch and match the engine; the slide stays light.
- Fixed on the way: the register's keyboard access (axe) and a layout shift from the tiles.

**Next:**
1. PO reviews the live Backtest Lab.
2. Business Case in the design system (LendingScreen), on request; it is the last tab in the pass.

**Open questions / decisions needed:**
- Should E-01 run on its own (a separate Playwright project)? Still open from ADR-088.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · UI design pass: Scenarios (ADR-088)
**Did (PO request):** the Scenario Explorer in the HazardMapScreen layout.
- **Left rail:** the comparison summary (loss and score with their change vs baseline), the baseline line and the compact scenario × year matrix.
- **Map:** the full-height dark change map, with the comparison picker floating top left and the legend top right.
- **Below:** the biggest movers and the caveats.
- On the dark map, "little change" and "no exposure" take darker colours.
- Fixed a hydration error from a popover inside a paragraph.
- No engine, run or methodology change.

**Tests:**
- Passing: lint, typecheck, 1,044 unit tests and coverage gates; perf 4 of 4; the build.
- New tests: dark change colours, the picker and matrix setting the same comparison, and the comparison summary.
- E2E: 21 of 22 locally, axe clean.
- E-01 (3 s) misses here whenever a test runs beside it, on the previous commit too (3.29 s beside E-10), so it is machine load. CI decides.

**Next:**
1. PO reviews the live Scenarios tab.
2. Backtest Lab or Business Case in the design system, on request.

**Open questions / decisions needed:**
- Should E-01 run on its own (a separate Playwright project) so other tests can't slow its timing? This changes test setup only, not the 3 s limit.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · UI design pass: Overview (ADR-087)
**Did (PO request):** the Overview in the design system's GroupOverviewScreen layout ("Group risk command view").
- **Left:** indigo tiles: the headline figures, the band tiles with the hotspot count, bands by entity, and climate loss by horizon (three chronic side runs, started after the page's own figures).
- **Middle:** India shaded by group exposure, with hotspots in Red, grouped by state; groups, pins and register cards zoom to numbered pins, and "Show all India" zooms back out.
- **Right:** the numbered hotspot register.
- **Below:** the full entity × band chart and the hotspot table.
- **Fixed along the way:** phone overflow from hidden popovers and screen-reader tables (Entities was 29 px too wide).
- No engine, data or methodology change.

**Tests:**
- Passing: lint, typecheck, 1,041 unit tests and coverage gates; perf 4 of 4; the build.
- New tests: command-view helpers (with a property test), the map's groups, pins and "Show all India", the register, the band tiles and the horizon runs.
- E2E: axe clean. The smoke test now checks the new title.
- E-01 failed the first CI run (3.3 s). Fixes: the horizon runs now start 1.5 s after a page's own figures, on Overview and Entities, and E-01 leaves its warm-up page before the timed visit (limit unchanged). After the fixes, the full suite passed 22 of 22 twice locally.

**Next:**
1. PO reviews the live Overview.
2. Scenarios, Backtest Lab or Business Case in the design system, on request.

**Open questions / decisions needed:** none.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · UI design pass: Entities (ADR-086)
**Did (PO request):** `/entities` in the design system's LendingScreen layout: slate ground, lending accent, segmented entity switch, one KPI strip, then exposure by band, districts by average PD (base vs climate) and ΔECL by horizon (three chronic side runs in a worker), then the ranked districts and segments tables. No engine, data or methodology change; settings in `LENDING_CHARTS`.
**Tests:** lint, typecheck, 1,025 unit tests and coverage gates pass, plus perf 4 of 4 and the build. New: `lending-charts` helpers (with a property test), chart tables, the horizon runs and the switch. E2E 21 of 22 locally, axe clean. E-01 again missed 3 s on this machine (it is unchanged by this work; CI decides).
**Next:**
1. PO reviews the live Entities tab.
2. Overview in the GroupOverviewScreen layout, on request.
**Open questions / decisions needed:**
- General insurance keeps its existing scorecard on the new ground; the design system has no insurance screen yet.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · UI design pass: Event Simulator (ADR-085)
**Did (PO request):** `/simulator` rebuilt in the design system's EventSimulatorScreen layout, with the event accent. The map zooms to the footprint; presets, waterfall bars and key float over it; loss circles for the ten largest losses and arcs from the selected district. A side panel holds the selected district, Save and Back to chronic, and three views (Largest losses, Suggested actions, Event setup). Tables and comparison sit under the map. No engine, data or methodology change; display values in `MAP.eventDark`.
**Tests:** lint, typecheck, 1,016 unit tests and coverage gates pass, plus perf 4 of 4 and the build. New: `event-stage` helpers (with a property test), the side panel views, the per-tab accent. E2E: 21 of 22 locally; E-03 and axe passed 3 of 3 with no retries. E-01 (Overview within 3 s) ran at 3.0 to 3.3 s here on this change and on the code before it alike, as on the PR #1 branch. CI decides.
**Next:**
1. PO reviews the live Event Simulator.
2. Entities in the LendingScreen layout, on request.
**Open questions / decisions needed:**
- On phones every page still opens with the full sidebar list (the phone tab bar went with direction A). It could come back with the module rail of the design system.

### 2026-12-22 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · PR #1 conflict fixed; design system adopted (ADR-084)
**Did (PO request):** reverted the "direction A" UI pass (4 commits, code and docs) so `main` returned exactly to `8979be2`, PR #1's base; merged `p6/dark-hazard-map` with no conflicts; the result equals PR #1's tree. ADR-084 records that the Claude Design "Sanket" design system is the UI reference.
**Next:** remaining tabs in the design system's layouts, one per branch (ADR-083 order: Event Simulator, Entities, Overview, then Scenarios, Backtest Lab, Business Case).

### 2026-12-22 · Claude · branch `p6/dark-hazard-map` · UI design pass: Hazard Map (ADR-083)
**Did:** dark dashboard theme as a token scope (`.dash`, routes in `DASH_THEMES`); Hazard Map rebuilt with controls over the map, books beside it and a district search. Other tabs keep the light look. No change to the engine, data or methodology; display settings added in `src/config/map.ts`.
**Tests:** lint, typecheck, 1,001 unit tests, coverage gates and build pass (Google Fonts mocked locally: the sandbox cannot reach it). E2E: axe clean on every page; E-06 updated for the dark map's outline grey. E-01's 3 s limit was missed in the sandbox at 3.0 to 3.3 s, on this branch and on `main` alike; check it on CI.
**Stopped at:** branch pushed for PO review; not merged.
**Next:**
1. PO reviews the Vercel preview, then merge.
2. Event Simulator in the same look, on its own branch.
**Open questions / decisions needed:**
- None blocking. README screenshots to be retaken after the last tab.

### 2026-12-21 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Ask Sanket answer quality (ADR-082)
**Did:** new system prompt (glossary of data terms, rank with `getTopDistricts`, names, units, bands from config, answer every part, one in-app screen link, refusals kept); seed summary adds the top 5 districts by score with names, hotspots get names and a "not a ranking" definition; `getDistrictDetail` takes a district name (candidates when ambiguous); answers render a safe Markdown subset (tables, lists, bold, italics, in-app links only; no new dependency); one log line per failed provider attempt (status, code, short message; never prompt, data or key); optional tool arguments accept `null`; `tool_use_failed` retried once, then next provider.
**Found on the way:** questions needing a tool failed as "busy" about half the time. Once logged: groq `400 tool_use_failed` because the model sent `band: null` and our schema did not allow it; a 400 was final.
**Evidence:** lint, typecheck, 994 unit tests (coverage gates pass), build, e2e 22 of 22 (before the server-only changes). Live check on the public site, 6 questions, ground truth from the request the page sent: 12 of 12 over two rounds on `8e5beaa`, no provider errors logged (`docs/research/llm-eval.md` §5).
**Open:** groq free tier caps tokens per minute, so a fast burst can still return "busy" (no per-visitor limit either). Only groq has been checked live; Gemini fallback not exercised. Keys: still recommend rotating both.

### 2026-12-21 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Ask Sanket live fix (ADR-081)
**Found:** with keys set, the live Ask page stayed on "Thinking…". The browser sent 5.0 MB of aggregates (district, entity-district, segment-district tables and the full hazard file); Vercel refused it (413 `FUNCTION_PAYLOAD_TOO_LARGE`, 4.5 MB cap) before our code ran, and our guard (512 KB) would have refused it too. No rows were in it. Tests missed it: E-14 mocks the reply; the route test used two districts.
**Did (PO chose slim + compress):** browser slims the context (only what the tools read, 7 significant digits) and gzips it (`CompressionStream`, no dependency); server caps 1.5 MB on the wire and 8 MB unzipped, then runs the same guards; the page shows an error instead of hanging on a non-JSON reply. New tests: tool answers equal on slim vs full at demo scale (792 districts × 6 segments), size budget, oversize / zip bomb / corrupt gzip / row ids refused, E-16 real unmocked request on the keyed server. Mutation: server ignoring gzip fails 4 route tests.
**Evidence:** lint, typecheck, 959 unit tests (coverage gates pass), build, e2e 22 of 22 locally; CI run 50833459205 green on `2c0e011`; Vercel production `dpl_7RNd7hue…` READY. Live question: request 498 KB gzip, 200 in 2.1 s, `Provider: groq · Model: openai/gpt-oss-120b`, no console errors.
**Open (answer quality, not fixed):** asked for the top three districts, the model answered from the group hotspot list (a narrower §6.5 definition), so it left out the top district (600 Puducherry, 92.05), listed codes without names, and skipped the group score (39.6). Follow-up: add names to hotspot rows and steer the prompt to `getTopDistricts` for ranking questions; render markdown tables in answers.
**Keys:** PO reports both keys re-added as secrets; still recommend rotating them, since the earlier values appeared in tool output.

### 2026-12-21 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 0.8 Vercel
**Did (ADR-080, PO choices):** Vercel project `sanket` created through the Vercel connector and linked to the repo (production branch `main`). First deployment of `ec7ce29` READY. Production address **https://sanket-ashen.vercel.app** made public; previews and deployment URLs stay behind Vercel login. Node 24.x on Vercel and in `package.json` `engines`. Vercel env vars set: `GROQ_MODEL`, `LLM_FALLBACK_ORDER=groq`, `LLM_ENABLED=true`, `NEXT_PUBLIC_DEPLOYMENT=public`. README links the live demo.
**Evidence (fetched through the Vercel connector; this sandbox cannot reach vercel.app):** `/` 200 with DEMO banner and disclaimer; CSP `connect-src 'self'`, HSTS, `X-Frame-Options: DENY` and the other headers served; `/data/manifest.json` 200; `/api/ask` reports `configured: false` (no key yet). Lint, typecheck, 947 unit tests.
**Live check (anonymous, real browser, after the PO allowed the host):** `/` 200 without login, scoring finishes, KPIs shown; `/map` draws 775 districts; `/simulator`, `/backtest`, `/ask` load; axe clean on all; no console errors.
**Keys:** the PO added `GROQ_API_KEY` and `GEMINI_API_KEY` by editing two existing rows, so they are stored as plain (not Sensitive) and Vercel flags them "readable-secret"; their values also appeared in this session's tool output. `GROQ_MODEL`, `GEMINI_MODEL` and `LLM_FALLBACK_ORDER=groq,gemini` restored. **Action for the PO:** rotate both keys and re-add them as Sensitive.
**Watch:** Ask Sanket on a public URL has no per-visitor rate limit; anyone with the link can spend the Groq free-tier quota.

### 2026-12-21 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 6.5 (case study half)
**Did:** `docs/CASE-STUDY.md`, first person (PO choice): problem, users, what was built, 9 decisions with trade-offs, how I worked, results against BRIEF §8.1, what went wrong (v0.2.0 on a red build, flaky V-08, regulatory assumptions), what's next and the ask. Every figure traced to the repo or CI; unproven items labelled (synthetic data, method demo, interviews not started). Linked from the README docs table.
**PO decisions:** the demo video waits until after a UI design pass ("more advanced in product design, more presentable"); the video file's home is decided later. 6.5 stays unticked until the video exists.
**Evidence:** README contract test and 947 unit tests pass.
**Next:** UI design pass (PO to describe the changes), then the demo video; 0.8 Vercel; MVP gate interviews.

### 2026-12-21 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · README brought up to date
**Did:** README now says release v0.2.1; Ask Sanket row → Built (needs a server-side LLM key); Quick start explains the optional key (Groq default, fallbacks, enterprise = self-hosted only); commands add `pnpm test:perf` and list E2E E-01 to E-06 and E-08 to E-14; privacy section says Ask Sanket sends aggregates only, shows the data sent, and needs the share box for uploaded data (checked against `guard.ts` and `ask-view.tsx`); Disclaimers drop "when the Regulatory page lands" and add "Ask Sanket answers can be wrong".
**Evidence:** `readme.contract.test.ts` passes (it caught "validated" in a first draft); 947 unit tests; lint clean.

### 2026-12-21 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · E-14 now checks something on CI
**Found:** E-14 (Ask Sanket fallback UI) returned early and passed when the server had no LLM key, which is always so on CI; E-09 was skipped locally for the opposite reason.
**Did (ADR-079):** Playwright runs two servers: the dev server with every LLM key empty (all specs but `ask.spec.ts`) and a production server with a fake Groq key for E-14 (project `chromium-llm-key`). Skips removed from E-09 and E-14. TESTING E-09 and E-14 rows updated.
**Evidence:** e2e 21 of 21 locally and in CI mode, with E-09 and E-14 both executed. Mutations: keyed server without its key, and `/ask` decided at build time again, each fail E-14. Lint, typecheck, 947 unit tests.
**Note:** `pnpm test:e2e` locally now runs a production build first (about a minute).
**Merged:** 2026-12-21, `main` at `fbb0387`. CI run 50756287616 green on every step; Playwright 21 passed, none skipped (E-14 has no early exit any more, so a pass means its checks ran).

### 2026-12-21 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Fix the production build (after v0.2.0)
**Found:** CI on `main` failed at Build on every commit from `9b7ae33` (Ask Sanket) onwards, including the `v0.2.0` tag (`5c4bf71`): `export const runtime = "nodejs"` in `src/app/api/ask/route.ts` is not allowed with `cacheComponents`. So Playwright, axe and Lighthouse never ran on Phase 6 in CI. Once the build worked, two other faults showed:
- `/ask` was prerendered, so "is an LLM key configured" was frozen at build time. With a key set on the running server, `/api/ask` said configured but the page still said "Add an API key".
- E2E E-10 failed (Early Warning's link name is "Early Warning V1", so the exact-name lookup never matched). E-09 failed locally because the local dev server is given a fake key on purpose.
**Did:** removed the `runtime` export (the route stays dynamic); `/ask` reads the key status per request (`connection()` inside `Suspense`); E-10 finds links by `href`; E-09 skips when the server has a key (mirror of E-14).
**Evidence:** build passes (`/api/ask` dynamic, `/ask` partial prerender). Production probe: with a key, Ask button shown, no "add a key" banner, axe clean, no console errors; without a key, the banner shows. Lint, typecheck, 947 unit tests, coverage lines 94.71% (engine thresholds pass), `pnpm test:perf` 4 of 4. E2E locally 20 passed, 1 skipped (E-09, fake key); in CI mode (no key) E-09, E-10, E-14 pass.
**Then:** CI run 50742403709 on `1f3a251` built and ran Playwright for the first time since `9b7ae33`: axe found colour contrast 4.39:1 on the no-key banner of `/ask` (muted text on the amber tint; only shown without a key, as on CI). Fixed in `3af7177` (banner text uses the foreground colour).
**Merged:** 2026-12-21, `main` at `3af7177`. CI run 50743564636 green on every step: audit, lint, typecheck, 947 unit tests, Performance budgets, build, Playwright and axe, Lighthouse.
**Released:** 2026-12-21, the PO published release `v0.2.1` on GitHub at `f7ae886` (`main`: the fix in `3af7177` plus a PROGRESS note), after CI run 50743564636 passed. `v0.2.0` stays at `5c4bf71` (its build fails); use `v0.2.1`.
**Open:** E-14 returns early and passes without asserting anything when there is no key, which is always the case on CI, so it checks nothing there. It needs its own server with a fake key (decision for the PO). README still calls Ask Sanket a placeholder. Tags `v0.1.0` and `v0.1.5` still missing.

### 2026-12-21 · Cursor · branch `main` · ROADMAP 6.6 · release **v0.2.0**
**Did:** SECURITY.md §2 full check logged (§4). Ask guard tests; fixed `route.test.ts` Response.status. Tag **`v0.2.0`** on `main`.
**Tests:** lint, typecheck clean. `pnpm test`: **947 passed**. `pnpm audit --audit-level=high`: exit 0 (2 moderate noted). Secret regex scan: 194 commits, clean.
**Open:** ROADMAP **6.5** (demo video / case study), **0.8** Vercel.
**Methodology:** No formula changes.

### 2026-12-21 · Cursor · branch `main` · ROADMAP 6.2b + 6.4
**Did:** 20-question eval set (`eval-questions.ts`) with CI ground truth; `docs/research/llm-eval.md` and `scripts/llm-eval.mjs`. Enterprise LLM restriction (`NEXT_PUBLIC_DEPLOYMENT=enterprise` → selfhosted only). E2E: E-09 (`ask-unconfigured`), E-10 (`keyboard-nav`), E-14 (`ask` mocked fallback UI); E-15 in `route.test.ts`. Playwright passes empty `GROQ_API_KEY` on CI.
**Tests:** lint, typecheck clean. `pnpm test`: **944 passed**. E2E: run `pnpm test:e2e` (E-14 needs local fake key or skips on CI).
**Next:** 6.5 demo video / case study; 6.6 release `v0.2.0`.
**Methodology:** No formula changes.

### 2026-12-21 · Cursor · branch `main` · ROADMAP 6.2–6.3 Ask Sanket (M10)
**Did:** Pluggable LLM layer (`env`, `adapter`, `fallback`, `guard`, `ask` orchestration). `/api/ask` GET/POST server-side only. M10 UI: no-key banner + illustrative examples; live ask with provider/model, disclaimer, aggregate `dataSent` disclosure; YOUR DATA opt-in checkbox. Tests: env, mocked Groq, route, AskView; privacy allowlist for `/api/ask` fetch.
**Tests:** lint and typecheck clean. `pnpm test`: **938 passed** (89 files).
**Next:** 6.2b provider eval; 6.4 E2E E-09/10/14/15.
**Methodology:** No formula or METHODOLOGY.md changes.

### 2026-12-20 · Cursor · branch `main` · Windows Vitest fixes
**Did:** `.gitattributes` (`eol=lf` for text and JSON). Renormalised `public/data/*.json` and `docs/METHODOLOGY.md` (TopoJSON 2,875,174 B, under 3 MB cap). `methodology-refs.test.ts` splits on `/\r?\n/`. 30 s timeouts on heavy contract/integration tests (`synthetic`, `hazard-daily-events`, Odisha `alerts` preset).
**Tests:** lint, typecheck clean. `pnpm test`: **930 passed** (85 files).
**Next:** 6.2 LLM adapter (PO: providers and keys).
**Methodology:** No formula or METHODOLOGY.md content changes.

### 2026-12-20 · Cursor · branch `main` · ROADMAP 6.1
**Did:** `src/lib/aggregates-query.ts`: pure `getGroupSummary`, `getEntitySummary`, `getTopDistricts`, `getDistrictDetail`, `getEventResult`, `getBacktestSummary`, `getBusinessCase` over `EngineOutput` (aggregates only; optional hazard, event, backtest and business case). `src/lib/llm/tools.ts`: OpenAI-style tool definitions and `executeAggregateTool`. Four unit tests.
**Tests:** lint and typecheck clean. `pnpm test`: 928 passed; 2 existing failures unchanged (`map-layer.contract` topo 3 MB cap; `methodology-refs` §15 heading line endings).
**Next:** 6.2 LLM adapter (PO: providers and keys).
**Methodology:** No formula or METHODOLOGY.md changes.

### 2026-12-19 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · Handover (session end)
**Stopping point:** no work in progress. The working tree is clean and every commit is pushed to `claude/dreamy-gates-v8bhw0`. The branch is fast-forwarded into `main` (merge recorded below). Phases 0–5 are done except 0.8 (Vercel); 4.8 release check done; V-08 timing fix (ADR-078) done. Last task finished: V-08 timing fix. Nothing from Phase 6 has started.
**Next tasks (ROADMAP order):**
1. 6.1 Aggregates query API: tool functions over the engine output (pure, no network, no new dependency expected).
2. 6.2 `src/lib/llm/` adapter, providers, fallback and guard, plus the `/api/ask` route, with unit tests on mocked providers. Needs PO decisions first (below).
3. 6.2b evaluation set (about 20 questions) per provider, written to `docs/research/llm-eval.md`; pick the default.
4. 6.3 M10 UI with the "data sent" disclosure; 6.4 E2E E-09, E-10, E-14, E-15; 6.5 demo video and case study; 6.6 SECURITY.md §2 and release `v0.2.0`.
5. Still open from Phase 0: 0.8 connect the repo to Vercel and make the first preview deploy (needs the PO's Vercel login).
**Open decisions / actions for the PO:**
- Create tags `v0.1.0` and `v0.1.5` on GitHub at `a261c8b` (Releases → Draft a new release → target `a261c8b`). The cloud session cannot push tags, and its local copies are lost when the container is reclaimed.
- Before 6.2: which LLM providers to enable, API keys for them (saved as environment secrets, never in the repo), network hosts for those providers, and approval of any new dependency (ADR needed). The rules forbid calling a provider SDK directly or hard-coding a model ID.
- Two moderate `minimatch` advisories via write-excel-file: waiting on an upstream update (CI fails only on high or critical).
- IRDAI wording: the CG Regulations 2024 have no "climate risk self-assessment"; the mapping uses Reg 11(2) (Board climate risk framework). Confirm whether a separate self-assessment document exists (5.2).
- Mobile Lighthouse performance 63–92 (information only; the gate is desktop).
- Blocker before any pilot: the official LGD modifications report to replace the provisional crosswalk (4 VERIFY rows, Sankoo).
**Merged:** 2026-12-19, fast-forward of `main` to `8bfdd81` (this handover). CI run 50529125010 green on every step: audit, lint, typecheck, unit tests, Performance budgets, build, Playwright and axe, Lighthouse. The commit recording this line was pushed to both the branch and `main`, so they end the session identical.
**Test status:** no known failures. Locally: lint and typecheck clean, 926 unit tests pass, coverage lines 96.11% with engine thresholds met, `pnpm test:perf` 4 of 4, pytest 110. Last CI on `main` (`c651770`, run 50525342608) green on every step. History: V-08 failed on 2 of 7 `main` merges before ADR-078; it has not failed since.

### 2026-12-19 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · V-08 timing fix
**Did (PO choice: separate timing run):** the two 100k-row timing tests now run only in a new `pnpm test:perf` (no coverage, one file at a time), a CI step after the unit tests. Each takes one warm-up, then the median of 3 runs, budget still 3 s; helper `src/setup/median-timing.ts` with tests. `pnpm test` and `pnpm test:coverage` skip them. ADR-078; TESTING V-08 row and §8; CLAUDE.md commands.
**Evidence:** `pnpm test:perf` 4 of 4, four runs: upload 606–783 ms (was 1.3–2.2 s in the coverage suite locally, up to 3.41 s in CI), engine 866–1191 ms, worker round trip 903–1133 ms. Mutation: a 500 ms budget fails at 895 ms. Lint, typecheck, 926 unit tests (924 − 4 timing tests + 6 helper tests), coverage lines 96.11%, engine thresholds pass. No app code changed, so no build, e2e or Lighthouse run.
**Next:** merge on request (the first CI run on `main` shows the new step's timings); tags still with the PO; Phase 6 (v0.2).
**Merged:** 2026-12-19, fast-forward of `main` to `c651770`. CI run 50525342608 green on the first attempt: audit, lint, typecheck, 926 unit tests, new Performance budgets step 4 of 4 (upload 652 ms, engine 726 ms, worker round trip 809 ms; were up to 3.41 s inside the coverage run), build, Playwright and axe 18 of 18, Lighthouse gate passed.

### 2026-12-19 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.8 release check and tags
**Did:**
- SECURITY.md §2 full check (log in §4). gitleaks v8.30.1, built from source: no leaks in 182 commits on every ref; the 23 working-tree matches are all in the git-ignored `.next/` build output.
- CI: `pnpm audit --audit-level=high` step (PO choice). RULES §10 attribution list now matches the sources used (PO choice).
- Tags `v0.1.0` and `v0.1.5` for `a261c8b` (PO choice: both, same commit) made locally, but not on GitHub: pushing them was refused twice ("remote end hung up"), and the GitHub tag API returned 403 ("write access to this path is not permitted"). The PO creates them (Releases → Draft a new release → tag, target commit `a261c8b`).
**Evidence:** audit exit 0 (2 moderate, noted); the rest of §2 as in the log; last CI on `a261c8b` green with e2e 18 of 18 and Lighthouse.
**Open for the PO:** the two moderate `minimatch` advisories wait on a write-excel-file update; IRDAI "self-assessment" wording (5.2); mobile performance gap (information only).
**Next:** merge the release docs and CI step on request; Phase 6 (v0.2).
**Merged:** 2026-12-19, fast-forward of `main` to `f0d4ea8`. CI run 50520900030: attempt 1 failed on V-08 only (100,000 upload rows parsed in 3.41 s against the 3 s budget; no code changed in this merge, and the same test failed at 3.33 s after the 4.7 merge). The failed job was re-run once: attempt 2 green, V-08 at 2.26 s; new audit step passed (2 moderate), 924 unit tests, build, Playwright and axe 18 of 18, Lighthouse desktop performance 98 / 90 / 98 / 98 / 100, accessibility 100; mobile 63–86 (information only). V-08 has now failed on 2 of the last 7 main merges (4.7 and this one): decision for the PO.

### 2026-12-19 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 5.3 E2E E-06
**Did:** `e2e/scenario-switch.spec.ts`: Overview at Baseline → header to 2050 · Hothouse → KPIs equal the engine at each point and move in the expected direction; the Hazard Map (via the sidebar) keeps the choice, its colours match the hazard file before and after switching back and forth, and Barmer's panel shows the higher 2050 heat score.
**Evidence:** e2e 18 of 18 (was 17). Mutation: pinning the map's view to baseline makes E-06 fail. Lint, typecheck, 924 unit tests. No app code changed, so no new build or Lighthouse run locally.
**Note:** no ADR; a test only, following the E-01 and E-02 pattern.
**Next:** merge on request; then 4.8 and the v0.1.0 tag.
**Merged:** 2026-12-19, fast-forward of `main` to `a261c8b`. CI run 50510900689 green: lint, typecheck, 924 unit tests, build, Playwright and axe 18 of 18 (E-06 included), Lighthouse desktop performance 99 / 94 / 99 / 100 / 100 and accessibility 100 on every page; mobile performance 70–92 (information only).

### 2026-12-19 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 5.2 Regulatory mapping
**Found:** `/regulatory` was a placeholder. No mapping rows existed (ADR-020 kept them empty until the methodology listed them).
**Did:**
- Read the sources in the issuers' own text (PO approved network access): RBI draft disclosure framework 2024, RBI NBFC climate Directions 2025, IRDAI CG Regulations 2024 and Master Circular, IFRS S2, SEBI BRSR format 2023.
- METHODOLOGY §15: sources, 18 mapping rows, and what is not covered (no version bump; no formula change).
- `src/config/regulatory-map.ts` mirrors §15, with a contract test; `src/lib/regulatory.ts` (pure); `/regulatory` with three tabs: all frameworks, lenders (RBI), insurers (IRDAI).
- README status row: Regulatory mapping → Built.
**Evidence:**
- Gates: lint, typecheck, 924 unit tests, coverage 96.09% lines; pytest 110; build.
- Production build: axe 0 violations on all three tabs, no console or page errors on any page. The first probe found `heading-order` (h1 → h3) and a hydration error (an `InfoRef` `<details>` inside a `<p>`); both fixed, and the nesting test fails without the fix.
- e2e 17 of 17.
**For the PO:**
- The RBI NBFC Directions 2025 apply only to deposit-taking NBFCs and HFCs, and their operative paragraphs are about green deposits. Sanket maps only to their stated objective.
- The IRDAI "climate risk self-assessment" named in RELEASE-PLAN and PRD is not in the Regulations or the Master Circular; Regulation 11(2) (Climate Risk Management framework) is. Do you have another IRDAI document for it?
- The RBI disclosure framework is still a draft as far as found.
- Ind AS 109 para 5.5.17 is tagged "To verify" (source not reachable).
**Next:** merge on request; 5.3 E-06.
**Merged:** 2026-12-19, fast-forward of `main` to `251d486`. CI run 50508964061 green: lint, typecheck, 924 unit tests, build, Playwright and axe 17 of 17, Lighthouse desktop performance 99 / 91 / 99 / 99 / 100 and accessibility 100 on every page; mobile performance 66–91 (information only).

### 2026-12-19 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 5.1 Scenario Explorer
**Found:** `/scenarios` was a placeholder heading. The A-20 heat inversion was only described in METHODOLOGY, not counted.
**Did:**
- `/scenarios`: a matrix of group loss and score (baseline plus 3 scenarios × 2030 and 2050), a change map of the group district score, the 10 biggest movers with their driving peril, the A-20 note (computed from the hazard file), and caveats (A-08, A-09, today's book).
- Clicking a cell changes the comparison on this page only (PO choice); the header is untouched.
- `src/lib/scenario-explorer.ts` (pure, 15 tests including a fast-check property on the change bins), `src/config/scenario-explorer.ts`, 6 component tests, and methodology refs for §4 and §6.5.
- README status row: Scenario Explorer → Built.
**Evidence:**
- Gates: lint, typecheck, 903 unit tests, coverage 96.03% lines; pytest 110; build.
- Production build: 7 runs finish about 5 s after the page opens; axe 0 violations (the first pass found `label-content-name-mismatch` on the 6 cells; fixed by replacing the aria-label with visible text plus screen-reader text); no console errors.
- e2e 17 of 17 (axe-smoke covers `/scenarios`).
**For the PO (demo message):**
- On the demo book, Hothouse does not have the highest loss: at 2030 it is the lowest of the three scenarios, and at 2050 it is below Orderly. This fits A-20 (139 districts where 2050 hothouse heat is below orderly, by up to 28.4 points, mainly in UP, Bihar, WB and Jharkhand). The page says so, but expect the question in a demo.
- At 2050 · Hothouse no district's group score goes down; Thoothukkudi (+12.1, heat) and Barmer (+11.2) rise most.
**Next:** merge on request; 5.2 Regulatory; 5.3 E-06.
**Merged:** 2026-12-19, fast-forward of `main` to `19cfff0`. CI run 50494395977 green: lint, typecheck, 903 unit tests, build, Playwright and axe 17 of 17, Lighthouse desktop performance 99 / 91 / 98 / 99 / 100 and accessibility 100 on every page; mobile performance 65–91 (information only).

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.7 README
**Found:**
- The README already had the demo script and credits, but its disclaimer wording differed from RULES §7.
- It listed Scenario Explorer, Regulatory mapping and Ask Sanket as MVP features, though their pages are placeholders.
- It had no screenshots.
**Did:**
- README: exact disclaimer; a "What is built" status table; six screenshots following the demo script; quick start and commands; privacy and security; disclaimers.
- `scripts/readme-screenshots.mjs` retakes the screenshots from a production build.
- `src/config/readme.contract.test.ts`: disclaimer, credits, images, and no "compliant" or "validated".
**Evidence:**
- Gates: lint, typecheck, 882 unit tests, coverage 95.44% lines.
- The contract test fails on a planted banned word and a broken image link.
- No app code changed, so the e2e suite and the build were not re-run (both green at `023e304`).
**For the PO (demo message, not code):**
- On the demo book the insurance shift is small: sum insured in Red districts goes from ₹631 cr to ₹663 cr (+1.0% of SI) at 2050 hothouse, so part 2's "grows" line is true but modest.
- The Business Case shows 3-year ROI 1,531% and payback 1.0 month even in the Conservative case, because the §13.4 worked-example costs are small against the demo ΔECL. A finance audience may find that hard to believe.
**Next:** merge on request; Phase 5; then 4.8 and v0.1.0.
**Merged:**
- To main at `ed431da` on 2026-12-18. CI run 50385074103 **failed** in the unit step on two timing tests:
  - The 4.6 worker data-load test timed out at the 5 s default: it parsed the full 70,000-row demo data twice under coverage.
  - V-08 (upload budget) took 3.33 s against 3 s, likely slowed by that test's extra CPU.
- Fix `6ed31b5`: the worker test serves the demo CSVs cut to 500 rows and has a 30 s limit. The V-08 budget is unchanged.
- Main fast-forwarded to `6ed31b5`; CI run 50385852242 green: e2e 17 of 17; Lighthouse desktop 99 / 92 / 99 / 100 / 100, accessibility 100.
- Main was red for about 10 minutes.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.6 E2E, axe, Lighthouse
**Found:**
- CI ran Playwright only on pull requests, so no e2e test had run in CI; the 4.5.9 and 4.5.10 notes and SECURITY.md §4 are corrected.
- Axe on every page found two contrast failures: the sidebar "V1" badge, and the dimmed "Scoring the portfolio…" message.
- Lighthouse Performance was 47 to 70 (mobile profile), caused by the main-thread CSV and Zod parse of the 70,000-row demo portfolio and a layout shift of about 0.2.
- PO decisions: download Lighthouse 12; e2e on main; Lighthouse as a failing check.
**Did:**
- E-01 `e2e/overview.spec.ts` (KPIs equal the engine, visible within 3 s; plus a layout-shift test).
- E-02 `e2e/hazard-map.spec.ts` (peril toggle; map click and table click; panel equals `hazard_scores`).
- E-03 `e2e/event-simulator.spec.ts` (Odisha preset; KPIs, waterfall and actions equal the engine).
- Axe on every nav page and two action states.
- Start-up and Backtest Lab files are loaded in the engine worker; errors keep their `DataLoadError`.
- `<main>` is at least one screen tall; contrast fixes.
- `scripts/lighthouse-gate.mjs`; CI runs e2e on main, with the Lighthouse gate after it; job timeout 40 min.
**Evidence:**
- Gates: lint, typecheck, 878 unit tests, coverage 95.44% lines, pytest 110, build, e2e 17 of 17.
- Production probe: 15 pages, zero CSP violations, no errors, axe clean.
- Lighthouse gate (production, desktop median of 3): Performance 93 / 85 / 89 / 92 / 100, Accessibility 100 everywhere. Mobile (information only): 72 / 67 / 58 / 71 / 82.
- Mutation checks: without the fix, the layout-shift e2e reads 0.17 and fails; undimming only with results makes the new unit test fail.
**Decision to note:** the gate uses the desktop profile (PRD: desktop-first, read-only summary on mobile); mobile performance is a known gap (ADR-073).
**Next:** merge to main on request (first CI run with e2e and the Lighthouse gate), then 4.7 README or Phase 5.
**Merged:** to main at `023e304` (fast-forward), 2026-12-18. CI run 50382383539 green, checked step by step: Playwright and axe 17 of 17. Lighthouse gate passed: desktop Performance 100 / 92 / 99 / 99 / 100, Accessibility 100; mobile (information only) 75 / 75 / 69 / 74 / 94.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.10 SECURITY.md §2 (tag held)
**Found:** v0.1.0 was never tagged (4.6 to 4.8 open), and the Scenarios and Regulatory pages are placeholders. PO decisions: check now, tag later; add a CSP now (ADR-072).
**Did:**
- Ran the full §2 check; the record is in SECURITY.md §4.
- Added the CSP and hardening headers, with `connect-src 'self'`.
- Zod jitless, which removes the per-page eval violation.
- Footer and README attribution now match the manifest.
- Removed the unused `lucide-react`.
- Tests: header unit tests, a jitless test, a footer attribution test, and `e2e/security-headers.spec.ts` (headers on every page, no violation, off-site POST blocked).
**Evidence:**
- Gates: lint, typecheck, 870 unit tests, coverage 95.71% lines (engine 100%), pytest 110, build, e2e 12 of 12.
- Production probe: 15 pages, workers, the 67,800-row DPD upload, both Excel downloads and the map with zero CSP violations, no errors, axe clean.
- Secret scan: 163 commits, no match.
- `pnpm audit`: no high; 2 moderate (minimatch via write-excel-file, not in the browser build).
**Open:** run gitleaks or GitHub secret scanning at tag time (not reachable here); RULES §10 example list; `pnpm audit` in CI?
**Next:** PO to choose: 4.6, 4.7 or Phase 5, then the v0.1.0 / v0.1.5 tags.
**Merged:** to main at `d1f52eb` (fast-forward), 2026-12-18; CI run 50374962440 green. No tag. (Correction, 4.6: that run did not include any e2e test; CI ran Playwright on pull requests only until 4.6. The e2e suite passed locally.)

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.9 E2E E-11 to E-13 and README
**Did:**
- E-11 `e2e/backtest-lab.spec.ts`: on the heatwave preset, the page's headlines and every metric match the engine run in the test on the served files; banner, map legend; slide with banner, disclaimer and stamp, one landscape PDF page.
- E-12 `e2e/business-case.spec.ts`: for Conservative, Base and Optimistic, the export is read back with its formulas (`e2e/xlsx-reader.ts`). Calculations holds formulas; the file gives the page's figure, and R-01 to R-03 with the §13.4 ΔECL.
- E-13 `e2e/dpd-upload.spec.ts`: a template-format upload with marker exposures → YOUR DATA → the backtest runs → slide and Business Case (switch enabled); no leak, nothing stored, demo again after reload. The V-09 recorder moves to `e2e/leak-check.ts`.
- README: a 2-minute demo script (BRIEF §9: problem, insurance shift, event, proof, money, ask).
**Evidence:**
- Gates: lint, typecheck, 864 unit tests, coverage 95.7% lines (engine 100% lines), pytest 110, build, e2e 10 of 10.
- A deliberate formula error in the export builder made E-12 fail (ROI 16.5 instead of 13.318182).
**Next:** 4.5.10 SECURITY.md §2 and release v0.1.5.
**Merged:** to main at `ebe9ca6` (fast-forward), 2026-12-18; CI run 50371207634 green. (Correction, 4.6: that run did not include E-11 to E-13; CI ran Playwright on pull requests only until 4.6. They passed locally.)

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.8 Business Case Excel export
**Did:**
- "Export Excel" on `/business-case`. The workbook has Summary, Inputs (values, units, source tags) and Calculations (live formulas per METHODOLOGY §13), and is made in the browser. Every sheet carries the disclaimer and stamp (ADR-070).
- `SheetValue` typed cells and formula cells in `xlsx.ts`; new formats `croreExact` and `decimal`; `EXPORTS.businessCaseFileStem`.
- Tests:
  - a formula evaluator (test-only);
  - R-01 to R-03 from the formulas;
  - a liveness check (editing the case on Inputs changes Summary);
  - the n/a cases and link states;
  - a property test against `businessCase()` (200 runs);
  - component tests for the export and its error path.
  A deliberate formula error made them fail.
**Evidence:**
- Gates: lint, typecheck, 864 tests, coverage 95.7% lines (engine 100% lines, 98.92% branches), pytest 110, build, e2e 7 of 7.
- Production probe: the page shows ₹17.94 cr (Optimistic) and LibreOffice's recalculated Summary matches; no requests after the click; axe clean.
- After editing the file to ΔECL 20 cr, LibreOffice gives R-01 (10.5 / 10.3 / 0.582524 / 27.636364), R-02 (5.25, 13.318182) and R-03 (15.75).
**Next:** 4.5.9 E2E E-11 to E-13 and README.
**Merged:** to main at `6a1de99` (fast-forward), 2026-12-18; CI run 50363215910 green.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.7 Business Case UI
**Did:**
- PO decisions: user inputs start on the §13.4 worked example; the hit rate comes from the Lab's last run (ADR-069). The PRD M13 wording is aligned: exposed premium is a user input.
- `/business-case`:
  - case selector (Conservative, Base, Optimistic);
  - four KPIs: annual benefit, net, payback and 3-year ROI;
  - five lever cards with on/off, formula, inputs and source tags; the engine's chronic ΔECL is tagged "from engine";
  - one-time and annual cost inputs, including team time;
  - the hit-rate switch, disabled with the reason unless an early-warning hit rate from your own DPD is held;
  - SVG charts with table views, and "Reset all inputs".
- Store `businessCase` and `labRecall`; the Lab records its early-warning hit rate. View model in `src/lib/business-case-view.ts`; config in `src/config/business-case.ts`.
- Fixed during the probe: focus ring on the case buttons, contrast of the switch note, and the placement and sign of the negative chart label.

**Evidence:**
- Defaults with a ₹20 crore ΔECL reproduce R-01 (10.50 / 10.30 / 0.6 months / 2,763.6%). Conservative 5.25, Optimistic 15.75 (tests).
- Production probe on the demo (baseline ΔECL ₹38.26 crore): ₹11.96 crore, checked by hand.
- The switch:
  - before any Lab run: disabled, "No backtest has run yet";
  - after a demo Lab run: disabled, demo-data reason;
  - after uploading your own DPD: enabled; on, 20% × 72.8% ÷ 75% = 19.4%, and Optimistic gives ₹17.60 crore.
- Axe clean on `/business-case` (both states), `/backtest` and `/data`; no page errors.
- Lint and typecheck clean. 849 tests pass; coverage 95.7% lines, engine 100% / 98.92%. pytest 110; build OK; Playwright 7 / 7.

**Next:** 4.5.8 Excel export with live formulas (inputs, calculations and summary sheets; E-12).
**Merged:** to main at `6a1de99` (fast-forward), 2026-12-18; CI run 50363215910 green.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.6 business-case engine
**Did:**
- `src/engine/business-case.ts` implements METHODOLOGY §13:
  - levers B1 to B5;
  - the case multiplier on benefits only;
  - costs including internal team time;
  - net annual, payback (n/a when net ≤ 0), 3-year ROI and the cumulative years 0 to 3;
  - the recall link, only for early-warning recall on your own DPD (A-30), with the reason when it is unavailable.
- Link reasons are in `BUSINESS_CASE_LINK_TEXT` (config). The §13.4 example gains its blanket buffer (50 crore, so 30 crore freed). `"business-case"` is added to `ENGINE_MODULES`. The integrity check now requires R-01 to R-07.
- Golden R-01 to R-07, plus unit and property tests.
- No formula change: §13 and R-01 to R-07 settle every value. Assumptions are recorded in ADR-068.

**Evidence:**
- R-01: benefit 10.5 crore, net 10.3, payback 0.582524 months, ROI 27.636364.
- R-02: 5.25, ROI 13.318182. R-03: 15.75. R-04: 0, payback n/a. R-05: B3 = 0.
- R-06: 0.20, 0.266667, cap 0.50. R-07: unavailable for demo or chronic recall, B1 = ΔECL × 0.20.
- Lint and typecheck clean. 830 tests pass; coverage 95.5% lines, engine 100% / 98.92%. pytest 110; build OK; Playwright 7 / 7.

**Next:** 4.5.7 Business Case UI (levers, cases, costs, charts, source tags, recall-link switch).
**Merged:** to main at `6a1de99` (fast-forward), 2026-12-18; CI run 50363215910 green.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.5b DPD history upload
**Did:**
- PO decisions: upload on the Backtest Lab page; the Lab has its own data label (ADR-067).
- "Your DPD history" panel on `/backtest`: choose a file, match columns if needed, read the validation report, then use the history; clear it again.
- Checks in `validate-dpd.ts`:
  - percent rule;
  - row schema;
  - duplicates;
  - district codes not in the climate data are left out;
  - length rule V-12 to V-14;
  - a warning for each event window the file does not cover.
- Store `backtestUpload` and `selectBacktestDataMode`. The YOUR DATA notice replaces the method-demo banner on your data. The slide stamp follows the Lab. The Data page shows the DPD history and "Clear my data" clears it.
- **Bug fix:** the percent rule overflowed the call stack on long columns (`Math.max(...)`). This also affected large portfolio uploads with percent PDs. Regression test added.

**Evidence:**
- Production probe with the demo history converted to percentages (67,800 rows): report in about 1 s with the percent warning and 24 months (12 evaluated). Results equal the demo (73% / 60% / 2.8×), which confirms the conversion.
- No network request after the upload and empty browser storage. Axe clean on `/backtest` (your data), `/backtest/slide` and `/data`. Slide PDF is 1 page with the YOUR DATA stamp. A reload returns to DEMO.
- Lint and typecheck clean. 805 tests pass; coverage 95.5% lines, engine 100% / 98.84%. pytest 110; build OK; Playwright 7 / 7.

**Next:** 4.5.6 business-case engine (R-01 to R-07; the recall link only for early warning on your own DPD, A-30).
**Merged:** to main at f164dd1 on 2026-12-18; CI run 50340361928 green on the first try.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.5 Backtest Lab UI
**Did:**
- PO decisions: DPD upload split to a new 4.5.5b; one map with a method switch; print-page slide (ADR-066).
- `/backtest`: presets, stress settings (τ, window), both methods side by side with roles, flagging rules, cut-offs, headlines and confusion matrices; metrics table with the v0.12 definitions; hits / misses map with a switch, legend counts and a district list; segment breakdown; method-demo banner and synthetic line.
- `/backtest/slide`: one A4 landscape PDF page.
- Store slice (`loadBacktestData`, `backtestSettings`); worker method `engineApi.backtest`; `useBacktest`; `src/lib/backtest-lab.ts`; config limits, outcome colours and method labels.
- ROADMAP 4.5.5 ticked, 4.5.5b added; ARCHITECTURE §4 note.

**Evidence:**
- Production probe: results about 2 s after opening the page. Heat 2024 chronic 39.9% / 42.4% / 0.9×, early warning 72.8% / 60.1% / 2.8× (matches the engine). τ = 2 reruns (early warning lift 3.0×).
- Slide PDF is 1 page; axe clean on `/backtest`, `/backtest/slide` and `/data`; no console errors.
- Lint and typecheck clean. 782 tests pass; coverage 95.98% lines, engine 100% / 98.84%. pytest 110; build OK; Playwright 7 / 7.

**Next:** 4.5.5b DPD history upload (YOUR DATA backtest), then 4.5.6 business-case engine (R-01 to R-07).
**Merged:** to main at f164dd1 on 2026-12-18; CI run 50340361928 green on the first try.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.4 backtest golden and leakage tests
**Did:**
- `backtest.golden.test.ts`: B-01 to B-06 on the TESTING §2.1 fixture, through `evaluateBacktest`.
- `backtest.leakage.test.ts`: L-01 to L-03 as fast-check properties.
- Test-integrity check extended to the B and L IDs.
- TESTING note; ADR-065; ROADMAP 4.5.4 ticked.

**Evidence:**
- B-01 TP 15, FP 10, FN 5, TN 70. B-02 recall 0.75, precision 0.60. B-03 lift 9.0. B-04 median lead 4 weeks, negatives floored. B-05 lift n/a. B-06 headline exact.
- Planted look-ahead (acute reading 3 days ahead; chronic reading 2050 scores) failed L-01, L-03 and L-02 respectively; the engine was restored unchanged.
- Lint and typecheck clean. 757 tests pass; coverage 95.96% lines, engine 100% / 98.84%. pytest 110; build OK; Playwright 7 / 7.

**Next:** 4.5.5 M12 Backtest Lab UI: presets, both methods side by side with roles and definitions (v0.12), settings, metrics, hits / misses map, banner and synthetic line, slide export.
**Merged:** `main` fast-forwarded to `cff6a4e` on PO request, together with 4.5.3 and the v0.12 methodology update; CI run 50321346851 green on the first attempt.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · PO decision on the 4.5.3 finding, methodology v0.12
**Did:**
- PO accepted the chronic vs early-warning finding with changes (ADR-064). The message was cut off; the PO picked the recall-link rule and "document current rules" from options.
- METHODOLOGY v0.12:
  - §12.2 flagging rules in full (A-29);
  - §12.3 exposure and "≥ τ";
  - §12.4 definitions (districts counted, recall, precision, what lift is measured against);
  - new §12.6 reading the two methods, with the PO wording;
  - §13.1 recall link limited to acute recall on the user's own data (A-30).
- Config: `BACKTEST_TEXT.methodRoles`, `syntheticNote`, `definitions`; `BACKTEST_RECALL_LINK`. Register A-29 and A-30.
- PRD M12 and M13 criteria; TESTING R-07; ROADMAP 4.5.6 now R-01 to R-07.
- Data files, dictionary and manifest re-stamped v0.12 (version fields only).
- Guard test `src/config/backtest-text.test.ts`.

**Evidence:** Lint and typecheck clean. 736 tests pass; coverage 95.96% lines, engine 100% / 98.84%. pytest 110; build OK; Playwright 7 / 7 (the app loads the v0.12 data). One coverage run failed P-06 (`engine.property.test.ts`, random inputs, 1e-9 tolerance) once; the next 30 runs passed and the failing seed was not captured. Nothing in this change touches the engine or that test. Watch item: if it fails again, record the fast-check seed and counterexample before any change; never loosen the test to pass.

**Next:** 4.5.4 golden B-01 to B-06 and leakage L-01 to L-03; 4.5.5 Lab UI must meet the new M12 criteria; 4.5.6 must enforce A-30 (R-07).
**Merged:** `main` fast-forwarded to `cff6a4e` with 4.5.4; see that entry.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.3 backtest engine
**Did:**
- Added `src/engine/backtest.ts` (pure, METHODOLOGY §12):
  - point-in-time filter;
  - acute flags (each date decided from data on or before it);
  - chronic flags (baseline climatology only);
  - stress, confusion matrix, metrics and headline;
  - `runBacktest` with a per-segment breakdown and the cut-off.
- Presets and wording in `src/config/backtest.ts`.
- Loaders `loadHazardDailyEvents`, `loadDemoDpd` and `dpdFromCsv`.
- ADR-063 (four interpretations flagged for the PO). ROADMAP 4.5.3 ticked.

**Evidence:**
- Matches `pipeline/backtest_demo.py` exactly on the demo files:
  - heat 2024 acute: TP 227 / FP 151 / FN 85 / TN 314; recall 72.8%, precision 60.1%, lift 2.82, lead 2.29 weeks;
  - Chennai 2023 acute: TP 1 / FP 25 / FN 36 / TN 715.
- Chronic on heat 2024: recall 39.9%, precision 42.4%, lift 0.94.
- About 0.2 s per run.
- Lint and typecheck clean. 733 tests pass. Coverage 95.96% lines; engine 100% / 98.84% (`backtest.ts` 100% / 98.12%).
- pytest 110; build OK; Playwright 7 / 7.

**Next:** 4.5.4 golden B-01 to B-06 and leakage L-01 to L-03 (add to the test-integrity check), then 4.5.5 Backtest Lab UI.
**Merged:** `main` fast-forwarded to `cff6a4e` with 4.5.4; see that entry.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.2 synthetic DPD history
**Did:** Found 4.5.2 already delivered by 1.10 (ADR-031 / 032 / 033). Re-ran `21_synthetic_dpd.py` and `25_templates.py`: byte-identical outputs. Re-ran `22_calibrate_kappa.py`: reproduces the recorded demo backtest. Added `DATA_FILES.demoDpd` (Backtest Lab, lazy), checked against the manifest. ADR-062; ROADMAP 4.5.2 ticked. Note: this container no longer has the IMD archive cache; not needed for 4.5.2 (the generator reads the committed event file).
**Evidence:** DPD 67,800 rows, 777 districts × 4 segments × 24 months, rates 0–0.124; recall 72.8%, precision 60.1%, lift 2.82, median lead 2.29 weeks, 20 / 20 seeds in target; lint, typecheck clean; 693 tests pass; coverage 96.19% lines, engine 100% / 99.27%; pytest 110; build OK.
**Next:** 4.5.3 `src/engine/backtest.ts`: point-in-time loader, flag methods, stress, confusion matrix, metrics, headline (new code; golden B-01 to B-06 and leakage L-01 to L-03 follow in 4.5.4).
**Merged:** `main` fast-forwarded to `0735adc` on PO request (with 4.5.2). CI run 50314380216 failed once on the V-08 upload timing budget (3,307 ms against 3,000 ms; no upload code changed; earlier runs 1,828–2,811 ms). Re-running the failed job passed at 1,841 ms. The budget was not changed. Watch item: V-08 has little headroom on CI runners.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5.1 dated event-window hazard
**Did:** Found 4.5.1 already delivered by 1.8 (ADR-028): event-window file, monthly hot days and 1991–2020 climatology; excess hot days derived in `pipeline/synthetic.py` (§12.5, unit-tested). IMD archive already cached, so no download. Re-ran `13_event_windows.py`: byte-identical output, SHA-256 matches the manifest, seven QA checks pass. Added `DATA_FILES.hazardDailyEvents` (for the Backtest Lab, lazy) and a test that every DATA_FILES JSON / CSV is a manifest output. ADR-061; ROADMAP 4.5.1 ticked.
**Evidence:** re-run in 15 s, `cmp` identical; checks: Chennai 180.8 mm (3–5 Dec 2023), acute flag 4 Dec; Tirunelveli 394.9 mm, Thoothukkudi 298.3 mm (17–18 Dec 2023); Sawai Madhopur 48.0 °C, Mathura 47.8 °C, South West Delhi 46.9 °C (15 May – 20 Jun 2024); Wayanad control below Amber. lint, typecheck clean; 693 tests pass; coverage 96.19% lines, engine 100% / 99.27%; pytest 110; build OK.
**Next:** 4.5.2 synthetic DPD history: built in 1.10 (seed 7, ADR-031 / ADR-032); verify reproducibility and the template, then tick.
**Merged:** `main` fast-forwarded to `0735adc` together with 4.5.2; see that entry for the CI note.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.5 M11 board summary PDF + Excel
**Did:** PO decisions: write-excel-file (new dependency, ADR-060; pinned 4.1.17, as 4.1.18 is newer than pnpm's minimum release age and needed a supply-chain exception); board summary as a print page. `src/config/exports.ts` (`DISCLAIMER` in RULES §7 wording, now also used by the footer; data-mode labels; export settings); `src/lib/export/workbook.ts` + `xlsx.ts` (five sheets, crore and percent formats, footer on every sheet); `src/lib/export/board.ts`; `src/components/export/` (`ExportView` on `/export`, `BoardSummary` on `/export/board`); store `chronicInput`; shared `useSideRuns` hook (event comparison moved onto it); print CSS and `print:hidden` app chrome; E-08 Playwright spec. Fixed during the probe: blank third PDF page (break after the last page) and a prerender error from `new Date()` in render. ADR-060; ARCHITECTURE stack row and §4; CLAUDE.md stack line; ROADMAP 4.5 ticked.
**Evidence:** lint, typecheck clean; 692 tests pass (64 files); coverage overall 96.19% lines, engine 100% / 99.27%; pytest 110; build OK; Playwright 7/7 (new E-08); axe clean on `/export` and `/export/board`. Probe (production, demo baseline, Odisha running): Excel 115 KB with five sheets read back (disclaimer and stamp on each, GI event claims ₹6.08 cr); board PDF exactly 2 A4 pages, page 1 matches the Overview (₹7,318.51 cr, 39.6, 7.6%, ₹46.82 cr), page 2 the 4.2 / 4.3 figures; no console errors; no non-GET requests.
**Next:** Phase 4.5 "Proof and Money", task 4.5.1 pipeline: dated daily hazard for event windows (needs IMD downloads: PO approval).
**Merged:** `main` fast-forwarded to `4af2c89` on PO request (includes the write-excel-file 4.1.17 pin); CI run 50304959419 green.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.4 compare up to 3 events
**Did:** PO decisions: saved events in memory only; comparison re-runs each saved event on the current settings. Store `savedEvents`, `saveEvent` (refuses duplicates and a fourth), `removeSavedEvent`, `eventInput(event)`; `EVENT_COMPARE.maxSaved` = 3; `src/lib/event-compare.ts` (summary per event, side-by-side rows, largest marked); `src/components/simulator/event-comparison.tsx` (saved list with Run / Remove, comparison in a short-lived worker, status, table); "Save for comparison" in the simulator; `EventSimulator` takes an optional `createEngine` for tests. ADR-059; ARCHITECTURE §4; ROADMAP 4.4 ticked.
**Evidence:** lint, typecheck clean; 669 tests pass (61 files); coverage overall 96.25% lines, engine 100% / 99.27%; pytest 110; build OK; Playwright 6/6 (V-09 included); axe clean on `/simulator` with the comparison. Probe (production, baseline): three presets saved and compared in ≈ 2.4 s; group event loss Odisha ₹6.98 cr, Chennai ₹6.77 cr, heatwave ₹5.77 cr (as in 4.2); horizon 2050 re-runs (≈ 2.5 s, same losses by A-26); remove updates the list; no console errors, only same-origin GETs.
**Next:** 4.5 M11 PDF board summary + Excel export.
**Merged:** `main` fast-forwarded to `00f08d2` on PO request; CI run 50300250108 green.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.3 suggested actions
**Did:** METHODOLOGY §8 rules in `src/config/actions.ts`; pure `suggestedActions` and `redEventDistricts` in `src/engine/alerts.ts` (was an empty stub); engine roll-up `bySegmentDistrict`; `src/components/simulator/suggested-actions.tsx` in the event results panel (action, trigger, districts and exposure, reserve basis for insurance, "not advice" note, empty state). The panel now takes the event spec instead of the footprint. Assumption: "Red" = event intensity > 70 for the event's peril inside the footprint; hotspot rule = chronic group hotspots inside the footprint (ADR-058; no methodology change). ADR-058; ROADMAP 4.3 ticked.
**Evidence:** lint, typecheck clean; 654 tests pass (59 files); coverage overall 96.03% lines, engine 100% lines / 99.27% branches; pytest 110; build OK; Playwright 6/6; axe clean on `/simulator` with actions. Probe (production, baseline): Odisha → home loans 7 districts ₹72.98 cr, insurance ₹82.91 cr with reserve basis ₹6.08 cr (= 4.2 claims), hotspot 5 districts; Chennai → home loans, insurance (reserve ₹6.24 cr), hotspot 4 districts; heatwave → collections 105 districts ₹363.07 cr; no console errors.
**Next:** 4.4 compare up to 3 events side by side; save scenario to session.
**Merged:** `main` fast-forwarded to `6b67c9d` on PO request; CI run 50296658295 green.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.2 event results
**Did:** PO decisions: waterfall base = base ECL in the footprint; plain SVG. `src/lib/event-results.ts` (waterfall, entity / segment / district rows, shares, districts without exposure), `src/components/charts/event-waterfall.tsx`, `src/config/charts.ts` (Okabe–Ito colours), `src/components/simulator/event-results-panel.tsx` (KPIs, waterfall + table, three loss tables, top 10 districts / show all) replacing the 4.1 headline. ADR-057; ARCHITECTURE §4; ROADMAP 4.2 ticked.
**Evidence:** lint, typecheck clean; 636 tests pass (58 files); coverage overall 95.92% lines, engine 100% / 99.58%; pytest 110; build OK; Playwright 6/6; axe clean on `/simulator` with results. Probe (production, baseline): Odisha ₹1.20 + 0.90 + 6.08 = ₹8.18 cr, entity exposures sum to the 4.1 footprint figure (₹200.27 cr); Chennai ₹1.14 + 0.53 + 6.24 = ₹7.91 cr; heatwave ₹10.42 + 5.77 + 0 = ₹16.19 cr; no console errors.
**Next:** 4.3 suggested actions (rule-based, METHODOLOGY §8).
**Merged:** `main` fast-forwarded to `8c8ccb8` on PO request; CI run 50285449377 green.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 4.1 M5 footprint selection
**Did:** PO decisions: band + IMD-style labels (A-28, methodology v0.11, re-stamped per §14); presets as proposed; Run button. `src/config/events.ts`, `src/lib/event.ts`, `src/components/simulator/` (presets, peril, slider with label, state / district pickers, map click toggle, footprint chips and exposure, Run event / Clear footprint / Back to chronic, group event loss headline); store `ActiveEvent` with display `name`; header chip `calc-mode`. Map container `role="region"` (axe nested-interactive) and named `aside` landmarks (pre-existing on `/map`). Fixed `addToFootprint` letting repeated incoming codes through (caught by its test). ADR-056; TESTING G-11; ARCHITECTURE §4; ROADMAP 4.1 ticked.
**Evidence:** lint, typecheck clean; 623 tests pass (56 files); coverage overall 95.81% lines, engine 100% / 99.58%; pytest 110; build OK; Playwright 6/6; axe clean on `/simulator`, `/map`, `/` with maps loaded. Probe (production): Odisha preset 7 districts, 1,286 loans (₹117.36 cr EAD), 618 policies (₹82.91 cr SI); map click 7 → 6 → 7; run ≈ 0.9 s → ₹6.98 cr; heatwave 105 districts → ₹5.77 cr; Overview shows the same in event mode; no console errors.
**Next:** 4.2 event results (waterfall, entity / segment / district split).
**Merged:** `main` fast-forwarded to `8c8223d` on PO request; CI run 50258947166 **failed**: the test-integrity check requires every G-ID in TESTING.md to be registered and named by an engine test, and G-11 was only in `src/lib/event.test.ts` (the local run predated the docs commit). Fixed in `6ee35f3` (G-11 engine test in `index.test.ts`, integrity list G-01 to G-11); `main` fast-forwarded to `6ee35f3`, CI run 50259368801 green. Lesson: run the full suite after docs commits that touch TESTING.md.

### 2026-12-18 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 3.7 network-leak E2E test (V-09)
**Did:** `e2e/network-leak.spec.ts`: marker-carrying loans, policies and aggregated uploads; every nav page in YOUR DATA, re-run at 2050 / hothouse plus the ±50% sensitivity; all requests (page and workers) same-origin GET/HEAD, no body, no markers; no markers in websocket frames, console, web storage or cookies; no IndexedDB or Cache Storage; DEMO after reload; self-check test plants five kinds of leak and expects them caught. `src/security/privacy-surface.test.ts`: reviewed-uses list for network and storage APIs in browser code, `DATA_FILES` under `/data/`, no telemetry packages. Leaflet initial fit no longer animated (one unreproduced `_leaflet_pos` error). ADR-055; TESTING V-09 row; SECURITY checklist pointers; ROADMAP 3.7 ticked.
**Evidence:** lint, typecheck clean; 593 tests pass (54 files); coverage overall 96.23% lines, engine 100% / 99.58%; pytest 110; build OK; Playwright 6/6 on the dev server; V-09 spec also passes against `pnpm start` (production build).
**Next:** 4.1 M5 footprint selection. Open question for the PO: run Playwright on pushes to `main` as well (today pull requests only).
**Merged:** `main` fast-forwarded to `804583a` on PO request; CI run 50254239574 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 3.6 M2 Data page
**Did:** PO decisions: XLSX via read-excel-file (not SheetJS); unmapped columns block. `src/data/upload/` (read, columns, district-match, validate, session), upload worker over Comlink with transferred bytes, `/data` page: data in use + "Clear my data", template links, upload wizard (mapping screen, validation report, district confirmation, several files staged then "Use my data"). `UPLOAD_RULES.districtMatch` and `reportRowLimit` in config; `DATA_FILES.templates`. Tests: upload (36), perf (100k rows ≈ 0.7 s), worker (2), Data page (7), E-05/V-09 Playwright. Fixed the stale smoke e2e heading (Overview h1 changed in 3.2; Playwright runs only on PRs). ADR-054; ARCHITECTURE §1/§4; CLAUDE.md stack line; ROADMAP 3.6 ticked.
**Evidence:** lint, typecheck clean; 587 tests pass (53 files); coverage overall 96.23% lines, engine 100% lines / 99.58% branches; pytest 110 passed; build OK; Playwright 4/4 (E-04, E-05/V-09, smoke, axe). Probe (production build): 48k synthetic loans read and checked in ≈ 0.8 s, 48,000 accepted; uploading synthetic loans + policies reproduces the demo overview exactly (₹7,318.51 cr, EWCRS 39.6, CI10 7.6%, ₹46.82 cr); after upload only same-origin `/_next/static` GETs; no console errors.
**Next:** 3.7 widen V-09: every page in YOUR DATA mode, no `/api` calls carrying rows, nothing in localStorage / sessionStorage / IndexedDB.
**Merged:** `main` fast-forwarded to `da36c90` on PO request; CI run 50154517699 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 3.5 M8 Assumptions Panel
**Did:** PO decisions: thresholds shown read-only with the reason; sensitivity measured against the β in use. `/assumptions`: editable β, γ, U_MAX, k_ins, damage ratios (percent) and frequency scalars, checked on Enter or blur (ranges in `src/config/assumptions-panel.ts`, Amber ≤ Red), Escape restores; changed cells outlined with the default; Reset to defaults; header badge follows. "Run ±50% on all β": three engine runs in a short-lived worker, ΔECL for group and each lending entity, out-of-date flag. Read-only thresholds table. Register mirrors METHODOLOGY §9 (cell-by-cell test). `src/lib/assumptions.ts`; `METHODOLOGY_REFS.register`. E-04 Playwright spec. ADR-053; ARCHITECTURE §4 note; ROADMAP 3.5 ticked. Four commits.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test:coverage` 556 passed (18 new), gates met (engine 100% lines; overall 97% lines). `pnpm build` passes. E-04 passes in Chromium against the dev server (needs `launchOptions.executablePath` locally; CI installs its own browser). Production build in Chromium: sensitivity at baseline group ΔECL ₹19.88 / ₹38.26 / ₹54.82 cr (NBFC ₹17.20 / ₹34.27 / ₹49.51 cr; HFC ₹2.68 / ₹3.99 / ₹5.31 cr) in about 2 s; editing MSME β heat shows "Custom assumptions" and flags the sensitivity as out of date; only `/data/` requests; no console errors. Pipeline pytest 110 passed.
**Note:** Edits are held in memory only and lost on reload. The custom-assumptions mark on exports comes with the export tasks (4.x).
**Next:** 3.6 M2 Data page.

**Merged:** `main` fast-forwarded to `195b395` on PO request; CI run 50151098992 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 3.4b M3b Insurance exposure layer
**Did:** Engine: off-baseline rows carry `crsBaseline`; `Totals` adds `exposureByBandBaseline`; segment and entity roll-ups carry CI10; `climateShiftedExposure` (SI in Red baseline vs scenario, change in ₹ and % of SI); golden I-01 to I-04. `src/lib/insurance-scorecard.ts`. `/entities` GI tab: total SI, EWCRS, SI in Red baseline → scenario, AAL or event claims (illustrative label, no PML / EP / reinsurance), lines table with CI10, top 10 districts by AAL with drivers and partial flags; one figure at baseline. PO decision: `/map` gets an off-by-default "Show GI sum insured" box (circles at district centres, area ∝ SI) and a GI SI table column. ADR-052; ARCHITECTURE §4 note; ROADMAP 3.4b ticked. Five commits.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test:coverage` 538 passed (31 new), gates met (engine 100% lines, 99.6% branches; overall 97% lines). `pnpm build` passes. Production build in Chromium: GI 2050 delayed SI in Red ₹631.40 cr → ₹665.85 cr (+₹34.45 cr, +1.1% of SI); baseline shows one figure with no change columns; `/map` box off by default, 733 circles when ticked, GI SI column present; only `/data/` requests; no console errors. Pipeline pytest 110 passed.
**Note:** The bubbles show where GI sum insured sits, not insured loss. Claims remain illustrative until NatCat outputs (V1).
**Next:** 3.5 M8 Assumptions Panel.

**Merged:** `main` fast-forwarded to `6ac649d` on PO request; CI run 50142344699 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 3.4 M3 Lending scorecards
**Did:** PO decisions: average PD (and LGD) EAD-weighted as methodology v0.10, A-27 (ADR-050; data files, dictionary and manifest re-stamped, values unchanged); info icon = popover with section and formula plus a GitHub link; GI scorecard in 3.4b. Engine: lending rows carry PD and LGD base and climate; `Totals` adds `lendingExposure` and the four averages; output adds `byEntityDistrict` and `explainByEntity`. `src/config/methodology-refs.ts`, `src/lib/scorecard.ts`. `/entities`: NBFC / HFC / GI tabs; lending KPIs (EAD, EWCRS, ECL base and climate, ΔECL ₹ and % of EAD, average PD and LGD base → climate), sortable segment table, top 10 districts by ΔECL with contributions to the climate risk score and partial-hazard flags. District scores now shown to one decimal everywhere. ADR-050, ADR-051; ARCHITECTURE §4 note; ROADMAP 3.4 ticked. Six commits.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test:coverage` 507 passed (27 new), gates met (engine 100% lines; overall 96% lines). `pnpm build` passes. Production build in Chromium: NBFC EAD ₹1,565.95 cr, ΔECL ₹34.27 cr (2.19% of EAD), PD 3.90% → 7.44%; HFC ΔECL ₹3.99 cr, LGD 22.47% → 27.77%; tabs, sorting and popover work; only `/data/` requests; no console errors; ≈ 55 KB JS gzipped. Pipeline pytest 110 passed.
**Note:** The GitHub link follows `main`, so it can be ahead of an older deployment. GI tab shows a note until 3.4b.
**Next:** 3.4b M3b Insurance exposure layer.

**Merged:** `main` fast-forwarded to `2d9d93e` on PO request; CI run 50137893287 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 3.3 M4 Group Overview
**Did:** PO decisions: plain SVG chart (no Recharts yet), mini-map lazy-loaded below the KPIs (ADR-049). Engine: `exposureByBand` in every roll-up, banded by each row's own CRS (§6.6). `src/lib/overview.ts` (KPIs, entity × RAG bars, hotspot rows, mini-map fill). `/` is now the Group Overview: four KPIs (group exposure, EWCRS with band name, CI10, ΔECL + AAL with the illustrative label), exposure by entity × RAG band (SVG with table view), group hotspots with entity breakdown and top-decile ticks, hotspot mini-map linked to the table, "Board summary" link to Export. `LeafletMap` takes an optional fill, tooltip, height and label. Added `ENTITY_LABELS`, `ILLUSTRATIVE_CLAIMS_LABEL`, `formatPercent`, `selectOutput`. ADR-049; ARCHITECTURE §2 charts row and §4 note; ROADMAP 3.3 ticked. Four commits.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test:coverage` 480 passed (28 new), gates met (engine 100% lines; overall 96% lines). `pnpm build` passes. Production build in Chromium: demo at baseline shows exposure ₹7,318.51 cr, EWCRS 39.6 (Green), CI10 7.6%, ΔECL + AAL ₹46.82 cr, 16 hotspots (16 red districts on the mini-map); 2050 hothouse gives EWCRS 43.7 and ₹53.30 cr; row selection outlines the district; only `/data/` requests; no console errors; ≈ 64 KB JS gzipped. Pipeline pytest 110 passed.
**Note:** Board summary is a link to `/export` until the PDF lands with 4.5. The NBFC bar is mostly Green and Amber; NBFC still counts in most hotspots because its top decile is ranked among its own districts (A-24).
**Next:** 3.4 M3 Lending scorecards.

**Merged:** `main` fast-forwarded to `7a16abe` on PO request; CI run 50133090418 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 3.2 M1 Hazard Map
**Did:** PO decisions: Leaflet without react-leaflet (Hippocratic licence), topojson-client, no basemap tiles (ADR-047; ARCHITECTURE §2 updated). Added `leaflet` 1.9.4, `topojson-client` 3.1.0 and their types. `loadBoundaries` (TopoJSON → GeoJSON) and a store slice that loads them on the map page only. `src/lib/hazard-map.ts` (view scores, all perils = max, grey for no data, escaped tooltip, exposure by district). `/map`: Leaflet choropleth, peril toggle, RAG legend, side panel (scores, group score, exposure by entity, top segments), searchable table of 792 districts, attribution. ADR-048; ARCHITECTURE §4 note; ROADMAP 3.2 ticked. Seven commits.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test:coverage` 452 passed (30 new), gates met (overall 96% lines). `pnpm build` passes. Production build in Chromium: 775 shapes drawn, tooltip and panel work, header horizon / scenario recolour the map, only `/data/` requests, no console errors, ≈ 100 KB JS gzipped on `/map`. Pipeline pytest 110 passed.
**Note:** Exposure bubbles (optional in M1) not built. The app footer's attribution names Copernicus, NASA NEX-GDDP and NGFS, which the current data does not use: fix with 4.7.
**Next:** 3.3 M4 Group Overview.

**Merged:** `main` fast-forwarded to `644ed22` on PO request; CI run 50079618325 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 3.1 data loaders and app store
**Did:** Added `zustand` 5.1.0, `papaparse` 5.7.2 and `@types/papaparse` 5.5.3 (PO approved; ADR-045). `src/data/loaders.ts` (manifest, hazard scores, demo CSVs; Zod and version checks; `DataLoadError`), `src/config/data-files.ts`. `src/store/app-store.ts` (Zustand, per provider): data, demo / upload, horizon, scenario, chronic / event, assumptions, results; latest run wins; Clear my data. `provider.tsx`, `engine-host.tsx` (loads data, runs the worker on every change), `DataStatus` banner; header reads the store through `useShell`. Engine test helper reads CSVs through the loaders. ADR-046; ARCHITECTURE §4 note; ROADMAP 3.1 ticked. Five commits.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test:coverage` 422 passed (33 new: 11 loaders, 15 store, 7 host and banner), gates met (engine 100% lines; overall 96% lines, 97% branches). `pnpm build` passes. Production build in Chromium: only the four `/data/` files are fetched, the worker starts, no console errors, no banner. Pipeline pytest 110 passed.
**Note:** Commit `452ea4b` alone does not typecheck (the shell still imported the old provider); the next commit, `a78a17b`, fixes it. Nothing on screen shows results yet; pages read them from 3.2.
**Next:** 3.2 M1 Hazard Map.
**Merged:** `main` fast-forwarded to `a42a98b` on PO request; CI run 50060929907 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.9 Web Worker and benchmark
**Did:** Added `comlink` 4.4.2 (PO approved; ADR-043). `src/workers/`: `engine-api.ts` (exposed object), `engine.worker.ts` (`expose`), `engine-client.ts` (`wrapEngine`, `createEngineWorker`). 100k-row budget test `engine.perf.test.ts` (runs in CI) and `pnpm bench` (10k / 70k / 100k rows). Demo loader shared in `src/engine/__tests__/demo-data.ts`. `__bench__` kept out of coverage. ADR-044; ARCHITECTURE §4 worker note; TESTING performance row and V-08 note; CLAUDE.md `pnpm bench`; ROADMAP 2.9 ticked. Four commits (dependency, worker, budget and bench, docs).
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test:coverage` 389 passed (9 new: 6 worker, 3 performance), gates met (engine 100% lines, 99.5% branches; overall 95% lines, 98% branches). 100k rows: ≈ 0.27 s direct, ≈ 0.44 s through the worker round trip (budget 3 s). Pipeline pytest 110 passed.
**Note:** Parsing an upload (rest of V-08) comes with the 3.6 data layer. The pnpm peer-dependency warning on install (`@types/node`, `eslint` plugins) predates this task.
**Next:** 3.1 data loaders and Zustand stores (mode, scenario, assumptions, results).
**Merged:** `main` fast-forwarded to `b57d311` on PO request; CI run 50055251755 green, 100k-row budget test passed in CI.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.8 golden and property test sweep
**Did:** Audited G-01 to G-10 and P-01 to P-10 against TESTING.md: all present and asserting every expected value. Closed three gaps: coverage gate enforced in `vitest.config.mts` (engine ≥ 95% lines and branches, overall ≥ 70%, over every file in `src/`); engine-level property suite on random portfolios through `runEngine` (P-02, P-03, P-04, P-05, P-06, P-08, exclusions); `test-integrity.test.ts` guard (every G/P ID named by a test, nothing skipped or focused). P-10 tagged. No engine code or formula changed; methodology stays v0.9. ADR-042; TESTING §1 and §3 notes; ROADMAP 2.8 ticked. Four commits.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test:coverage` 380 passed (29 new: 7 engine properties, 22 integrity), gates met: engine 100% lines, 99.5% branches; overall 95% lines, 98% branches. Both gates checked to fail (forced threshold; temporarily skipped G-03). Pipeline pytest 110 passed.
**Next:** 2.9 Web Worker wrapper (Comlink) and benchmark (100k rows < 3 s).
**Merged:** `main` fast-forwarded to `df40334` on PO request; CI run 50051137934 green, with the new coverage gates.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.7 runEngine, methodology v0.9
**Did:** `src/engine/index.ts`: `EngineInput` / `EngineOutput`, `DEFAULT_ENGINE_ASSUMPTIONS`, `isCustomAssumptions`, `scoreExposures` (chronic and event, unknown districts excluded and counted), `runEngine` (roll-ups, district drivers, meta). PO decision: scores stay chronic in event mode (A-26) → methodology v0.9; data files, dictionary and manifest re-stamped. ARCHITECTURE §4 contract updated; ADR-041; ROADMAP 2.7 ticked. Five commits (v0.9 docs, types and assumptions, row scoring, runEngine, docs).
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 351 passed (19 new: 16 in `index.test.ts` incl. G-04 end to end; 3 in `engine.integration.test.ts` on the committed hazard file and 70k-row synthetic portfolio: P-04, P-05, P-08, A-25, A-26). Engine coverage 100% lines, 99.6% branches. Pipeline pytest 110 passed (version pin moved to v0.9).
**Note:** Average PD base vs climate and SI in Red (PRD M3 / M3b KPIs) come with 3.4 / 3.4b; aggregated uploads become Loan / Policy rows in the data layer (3.1, 3.6).
**Next:** 2.8 golden tests G-01 to G-10 and property tests P-01 to P-09 (sweep for gaps), then 2.9 Web Worker and benchmark.
**Merged:** `main` fast-forwarded to `c835348` on PO request; CI run 50048612197 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.6 explain, methodology v0.8
**Did:** `src/engine/explain.ts`: `perilContributions` (each peril's points w_p × H_p and share of the segment score), `combineDrivers` and `explainByDistrict` (exposure-weighted, add up to the group district score). PO decision: option A, score contributions (A-25) → methodology v0.8; UI label "Contribution to climate risk score" (points and %, not rupees) in `src/config/explain.ts` and PRD M3; V1 backlog row for rupee attribution by peril (RELEASE-PLAN §4.3). Fixed a 2.5 edge case in `totals()` (scored exposure now summed directly). ADR-040; TESTING P-10; ROADMAP 2.6 ticked. Six commits (v0.8 docs, segment contributions, aggregate fix, district drivers, docs).
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 332 passed (18 new: 17 explain, 1 aggregate regression). Engine coverage 99.7% lines, 99.5% branches (`explain.ts` 100%). Pipeline pytest 110 passed (version pin moved to v0.8).
**Next:** 2.7 `index.ts` (`runEngine(input): output`, ARCHITECTURE §4).
**Merged:** `main` fast-forwarded to `75469a1` on PO request; CI run 50046719458 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.5 aggregation, methodology v0.7
**Did:** `src/engine/aggregate.ts`: `totals` (exposure, ECL, ΔECL, insurance loss, group loss, EWCRS and band, unscored exposure), `districtScores` (group district score), `concentrationIndex` (CI10), `topDecileDistricts`, `groupHotspots`, `aggregate` (district, segment, entity and group roll-ups). PO decisions: group district score = exposure-weighted CRS (A-23); top decile among the entity's exposed districts, ceil, ties included (A-24) → methodology v0.7; data files, dictionary and manifest re-stamped (values unchanged). ADR-039; TESTING P-09 condition stated; ROADMAP 2.5 ticked. Committed in six small steps after the previous session stalled before committing (v0.7 docs, EWCRS, CI10, hotspots, roll-ups and G-04, docs).
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 313 passed (24 new: golden G-04 = 4.865844 cr; unit for EWCRS, CI10, top decile, hotspots; properties P-04, P-05, P-09, bounds). Engine coverage 99% lines, 98% branches (`aggregate.ts` 100% lines). Pipeline pytest 110 passed (version pin moved to v0.7).
**Next:** 2.6 `explain.ts`.
**Merged:** `main` fast-forwarded to `d5c056c` on PO request; CI run 50044440663 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.4 insurance layer
**Did:** `src/engine/insurance.ts`: damage ratio by band (Amber 40–70 inclusive, Red > 70, 0 below 40, heat 0), event claims (SI × DR inside the footprint, 0 outside), chronic AAL over rain and cyclone with a `partial` flag for missing scores, `illustrative: true` on every output. No formula change; methodology stays v0.6. ADR-038; ROADMAP 2.4 ticked.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 289 passed (25 new: golden G-03, G-09, G-10 and I-04; unit; bounds, monotonicity, determinism, SI scaling, P-08). Engine coverage 99% lines, 100% branches. Pipeline pytest 110 passed.
**Note:** I-01 to I-03 (SI in Red, baseline vs scenario) come with 3.4b; G-04 (group event loss) with 2.5.
**Next:** 2.5 `aggregate.ts` (district / segment / entity / group roll-ups, EWCRS, CI10, hotspots; G-04, P-04, P-09). Open from 2.2: which segment's CRS defines a group hotspot.
**Merged:** `main` fast-forwarded to `bc5f104` on PO request; CI run 49990522620 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.3 credit layer, methodology v0.6
**Did:** `src/engine/credit.ts`: PD uplift U (capped at 3), climate PD (capped at 0.99), climate LGD (secured loans in segments with γ, rain and cyclone only, insured collateral halves the haircut, capped at 1), ECL base and climate, ΔECL, cap flags and `partial` for missing perils. Same function for chronic and event mode. PO decision: climate PD never falls below the base PD (A-22) → methodology v0.6; METHODOLOGY §6.1, header and register, TESTING P-02, `METHODOLOGY_VERSION`, data files, dictionary and manifest re-stamped (values unchanged). ADR-037; ROADMAP 2.3 ticked.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 264 passed (39 new: golden G-01, G-02, G-05 to G-08 to 6 dp in ₹ crore; unit; properties P-01, P-02, P-03, P-05, P-06, P-07, P-08). Engine coverage 99% lines, 100% branches. Pipeline pytest 110 passed (version pin moved to v0.6).
**Note:** P-04 and P-09 (sums across district, segment, entity, group; loan vs aggregated input) need `aggregate.ts` and come with 2.5.
**Next:** 2.4 `insurance.ts` (damage ratios, event claims, AAL; golden G-03, G-09).
**Merged:** `main` fast-forwarded to `bcd4193` on PO request; CI run 49985518237 green.

### 2026-12-17 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.2 hazard layer, methodology v0.5
**Did:** `src/engine/hazard.ts`: peril scores by horizon and scenario (excluded perils absent, never 0), composite score with weights renormalised over perils with data and a `partial` flag, all-perils max, RAG bands, event-mode scores, h = H / 100, hazard index. PO decision: insurance composite weights = Red damage ratios (A-21, heat 0) → methodology v0.5; METHODOLOGY header, §3.4 and register, `METHODOLOGY_VERSION`, data files, dictionary and manifest re-stamped (values unchanged). ADR-036; ROADMAP 2.2 ticked.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 225 passed (41 new: unit, P-01/P-02 properties, all 792 districts × 6 segments × horizons × scenarios, only the 4 approved exclusions partial). Pipeline pytest 110 passed (version pin in `test_hazard_math.py` moved to v0.5).
**Note:** float drift at band edges (all perils at 40 → 39.999…, Green) fixed by clamping the weighted mean to the range of its inputs. Hotspot CRS (§6.5: which segment's score) is open for 2.5.
**Next:** 2.3 `credit.ts` (PD and LGD uplift, ECL, ΔECL; golden G-01, G-02, G-05 to G-08).
**Merged:** `main` fast-forwarded to `b42232d` on PO request; CI run 49982952748 green.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 2.1 types + Zod schemas
**Did:** PO approved `zod` 4.6.7 (pinned, MIT, no dependencies; ADR-035). New `src/data/schemas.ts`: upload row schemas for loans, policies, aggregated and DPD history (text cells, blank = missing never 0, strict numbers, `true`/`false`, digit-only LGD codes, amounts ≥ 0, rates in [0, 1], entity must hold the segment, district code or district + state name, `secured` blank → segment default, aggregated PD/LGD required for lending and blank for insurance) and file schemas for all 7 JSON files in `public/data/`; inferred types `Loan`, `Policy`, `DistrictHazard`, `HazardScoresFile`, `Manifest`, `EngineContext`, …. New `src/config/dimensions.ts` (perils, horizons, scenarios, confidence). `src/data/index.ts` exports the data module. DATA.md §3.1 (nulls for excluded perils, schema pointer), TESTING §6, ADR-035; ROADMAP 2.1 ticked.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 184 passed (34 in `schemas.test.ts`, 18 in `schemas.contract.test.ts`: every public JSON file, every synthetic CSV row, every template example row; fails if a new data file has no schema). Pipeline pytest 110 passed (no Python change).
**Decisions to confirm:** an insurance row in an aggregated upload that carries a PD or LGD is rejected, not ignored; `yes`/`no` and `1`/`0` are not accepted as booleans (template says true or false). Zod quirk handled: `.optional()` runs before an inner preprocess, so blanks are converted first.
**Merged:** fast-forward of `main` to `1456d03` (with the ADR-033 revision); CI run 49898517235 green.
**Next:** 2.2 `hazard.ts` (composite score, RAG, event-mode hazard).

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ADR-033 revision: upload rules
**Did:** Phase 1 merged to `main` (fast-forward to `b578b79`, CI green). PO revised ADR-033: (1) secured in a segment without γ → no haircut + warning "no collateral haircut defined for this segment"; (2) column-level percent detection for `pd_base`, `lgd_base`, `dpd30_rate` (all values in [0, 100] and one > 1 → ÷ 100 with warning; else outside [0, 1] rejected); (3) DPD history < 13 months (or no same-month-last-year pair) rejected, 13–23 warned, only months with last year's value evaluated and counted. New `src/data/upload-rules.ts` (`collateralHaircut`, `readRateColumn`, `dpdCoverage`), `UPLOAD_RULES` in `src/config/thresholds.ts`; template rule texts, `data_dictionary.md` and manifest regenerated; DATA.md §3, TESTING V-02 and new V-10 to V-15, ADR-033 revision.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 132 passed (15 new in `upload-rules.test.ts`); pipeline pytest 110 passed.
**Note:** a mixed column (0.45 and 65) is read entirely as percentages (0.45 → 0.0045), as the rule specifies; the warning names the column.
**Next:** 2.1 types + Zod schemas (uses `templates.ts` and `upload-rules.ts`).

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 1.12 QA run + data contract tests
**Did:** `pipeline/qa_checks.py` (17 pure checks: H-01–H-08 hazard, M-01–M-03 map/raw/sample points, E-01 events, S-01–S-04 synthetic, X-01 manifest) and `pipeline/30_qa.py` (runs them on committed files only, no cache; writes `pipeline/qa/qa_summary.md` with a PO review checklist and six plots in `pipeline/qa/review/`; exits non-zero on failure). `ts_config.score_bounds()`. New `src/data/map-layer.contract.test.ts` for `districts.topo.json`, `hazard_raw` and sample points (none had a contract test). TESTING.md §6, DATA.md §2 and §6, pipeline README, ADR-034. No data file changed.
**Result:** 17 of 17 checks pass. Planted effect visible: flagged districts' mean ΔDPD30 +0.52 pp in May 2024 vs +0.15 pp unflagged; share stressed peaks 31% vs 11%. July 2024 dips below 0 for flagged districts because June 2023 was hotter than June 2024 there (4.8 vs 4.0 excess hot days, real IMD) and DPD lags heat by one month.
**Tests:** `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 117 passed (8 new); pipeline pytest 110 passed (14 new, incl. one failing-fixture case per check and the committed data passing every check). CI does not run Python (ADR-034); the TS contract tests are the CI gate.
**PO review:** all six plots accepted (2026-12-16); ROADMAP 1.12 ticked, boxes ticked in `qa_summary.md`. Phase 1 complete.
**Next:** merge to `main` on request; then Phase 2 (2.1 types + Zod schemas). Open: 0.8 Vercel.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 1.11 BYOD templates + data dictionary
**Did:** Column spec `src/data/templates.ts` (loans, policies, aggregated, DPD history; `FORBIDDEN_COLUMN_TERMS`); `isForbiddenColumn` in `src/data/privacy.ts`; `securedByDefault` per lending segment in `src/config/segments.ts`; `pipeline/25_templates.py` writes `public/data/templates/` (4 templates with `EXAMPLE-` rows from the synthetic Chennai book, `district_codes.csv` 792 rows, generated `data_dictionary.md`); `ts_object` protects string contents; templates registered in the manifest. DATA.md §2–3, pipeline README, ADR-033; ROADMAP 1.11 ticked.
**Tests:** pipeline pytest 96 passed (2 new: regeneration is byte-identical; parser keeps colons in strings). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 109 passed (new `templates.contract.test.ts`, `privacy.test.ts` incl. V-05 cases).
**Next:** 1.12 QA script + plots reviewed by you; data contract tests (TESTING.md §6). Note for 3.6: warn on `EXAMPLE-` IDs.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 1.10 done, methodology v0.4
**Did:** WorldPop retried (empty reply again); PO-approved fallback GHSL GHS-POP 2020 1 km: host `jeodpp.jrc.ec.europa.eu` added to the environment, 14 tiles (47 MB) cached, `05_fetch_population.py` reprojects and sums per district → `pipeline/reference/district_population_ghsl2020.csv` (committed, 45 KB) and the `ghsl-pop-2020` manifest source (CC BY 4.0). Generated `public/data/synthetic/` (loans 48,000, policies 22,000, aggregated 4,208, DPD 67,800 rows, README label). PO decision: calibrate κ to targets, v0.4: `backtest_demo.py` (§12.2–12.4 metrics), `22_calibrate_kappa.py` → κ MSME 0.42, 2W 0.35, consumer 0.14, home 0.035 (λ = 3.5 × v0.3). Version v0.4 in config, METHODOLOGY (header, §12.3 unflagged window, §12.5, A-16), all data files re-stamped. `90_manifest.py` now covers sub-folders and CSVs (synthetic outputs labelled). ADR-032; ADR-031 updated; DATA.md §4, pipeline README; ROADMAP 1.10 ticked. Banner text unchanged.
**Results:** 2024 heatwave demo backtest (378 districts flagged, 777 with lending): recall 72.8%, precision 60.1%, lift 2.8, median lead 2.3 weeks (TP 227, FP 151, FN 85, TN 314); 20 of 20 other seeds in target. Population total 1,397.4 million. Clusters: Odisha coast 7 districts 2.7% of group exposure, Tamil Nadu coast 8 districts 7.3%, heat belt 71 districts 17.7%. Reports: `pipeline/qa/synthetic_portfolio_report.md`, `synthetic_dpd_report.md`, `kappa_calibration.md`.
**Tests:** pipeline pytest 94 passed (4 new in `test_backtest_demo.py`, incl. same seed → identical committed files and the TESTING.md B-fixture). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 74 passed (new `synthetic.contract.test.ts`; manifest test covers sub-folders; config and version tests expect v0.4).
**Next:** 1.11 BYOD templates + data dictionary; 1.12 QA script. Merge to `main` on request.
**Open questions:** Public data grows by 6.9 MB (loans 3.0 MB, DPD 2.9 MB); the app should load `aggregated` by default and the DPD file only in the Backtest Lab.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 1.10 synthetic portfolio and DPD (in progress)
**Did:** PO decisions: WorldPop 2020 for population; §12.5 demo values accepted (base DPD MSME 4 / 2W 5 / consumer 3 / home 1 pp, season ±0.3 pp, shocks +1.5–3.0 pp in 5% of district-months). Added `src/config/synthetic.ts` (+ test), `ts_config.ts_object` / `synthetic_config`, `pipeline/population.py`, `pipeline/synthetic.py`, `05_fetch_population.py`, `20_synthetic_portfolio.py`, `21_synthetic_dpd.py`. METHODOLOGY §12.5 values, DATA.md §4 rules, ADR-031, pipeline README. `data.worldpop.org` added to the environment's allowed hosts.
**Results:** Dry run with a stand-in population (scratch, not committed): 48,000 loans, 22,000 policies, 4,732 aggregated rows, 75,768 DPD rows (3.0 MB loans, 3.2 MB DPD); all checks pass. Planted signal: MSME districts whose May–June 2024 excess hot days rose ≥ 5 days are stressed (ΔDPD ≥ 1.5 pp in May–Jul) 18% of the time vs 13% for others; 2W 12% vs 14%.
**Tests:** pipeline pytest 90 passed (11 new in `test_synthetic.py`). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 61 passed (3 new).
**Blockers / open questions:**
- `data.worldpop.org` accepts the connection through the proxy but returns an empty reply (server side), so the population table and the real outputs are not generated yet.
- κ vs τ: with §12.5 κ and real 2024 hot days, the planted effect (≤ ≈ 1.2 pp) is below the 1.5 pp stress threshold, so the demo backtest barely separates hot districts. PO decision needed (methodology change if κ or τ changes).
**Next:** Generate outputs once WorldPop answers; register `public/data/synthetic/*` in `90_manifest.py` (make it recurse) with contract tests; tick 1.10.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · PO sign-off of the hazard QA report
**Did:** The PO approved `pipeline/qa/report.md` for 1.3, 1.4 and 1.7. Accepted: (1.3) ERA5 vs IMD hot days, correlation 0.884, IMD stays the baseline, gaps on the Gujarat coast / west Rajasthan (ERA5 higher) and Telangana / Chhattisgarh (IMD higher) kept as a documented limitation; (1.4) the 64 CCKP files as downloaded, including the different model sets per scenario (A-20); (1.7) the rx1day fallback for rare heavy-rain districts (144 published values) and the score maps. ROADMAP 1.3, 1.4, 1.7 ticked. No code or data changed.
**Next:** 1.10 synthetic portfolio and DPD.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 1.9 manifest
**Did:** Added `pipeline/90_manifest.py` (run last). `manifest.json` now has: one `imd-gridded` source (replaces `imd-event-windows`; URLs, 1991–2020 baseline, 2023–2024 events, resolution, citations, licence status), a licence or licence status on every source (`lgd-crosscheck`, `district-crosswalk` filled; crosswalk gains `compiled_on`), `outputs` for all 6 data files (bytes and SHA-256 over LF-normalised content, records, methodology version, producing step, last script commit, source ids), `toolchain` (Python 3.11.18 and 15 packages, no drift from `requirements.txt`; Node v22.23.5, pnpm 12.29.0, Prettier 3.10.2, mapshaper 0.8.23), `build` (HEAD commit, clean flag), `lgd_master_as_of`, `boundary_depiction`. ADR-030; DATA.md §1.1 and pipeline README updated; ROADMAP 1.9 ticked.
**Tests:** pipeline pytest 79 passed (5 new in `test_manifest.py`). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 58 passed (14 new in `src/data/manifest.contract.test.ts`: file list, per-file checksum, versions, sources' dates and licences, boundary source, IMD entry, district count ±2%, toolchain).
**Next:** 1.10 synthetic portfolio and DPD (its checksums go into `outputs` by registering the files in `90_manifest.py`).
**Open questions / decisions needed:**
- IMD gridded data: no licence is stated on the download pages. Recorded as "not stated; cite IMD". Confirm IMD terms before any pilot or commercial use.
- `lgd-crosscheck` licence not recorded (nothing from it is redistributed).

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · methodology v0.3: acute rule per peril
**Did:** PO decision: acute flag needs ≥ 1 day ≥ Amber for rain, ≥ 3 for heat (METHODOLOGY §12.2). `BACKTEST.acuteMinDays = { heat: 3, rain: 1 }`; `METHODOLOGY_VERSION` v0.3; pipeline reads the per-peril values; `13_event_windows.py` applies them and gains a pre-specified check (Chennai flags by 4 Dec 2023). All data files and the manifest re-stamped v0.3 (content verified identical otherwise). ADR-029; ADR-028 consequence updated.
**Results:** Flood window: 27 districts flag (AP 12, TN 10, Telangana 2, Puducherry 2, Kerala 1); Chennai on 2023-12-04. Heat window unchanged (376). All 7 event checks pass.
**Tests:** pipeline pytest 74 passed (1 new). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 44 passed (`methodology-values`, `shell` and the pipeline version test now expect v0.3; `acuteMinDays` expects `{ heat: 3, rain: 1 }`).
**Next:** Merged to `main` on PO approval (fast-forward). Then 1.9 manifest.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 1.8 event windows
**Did:** Downloaded IMD rain and Tmax 2023–2024 into this container (4 files, 54 MB, gitignored; task 1.2 scope). Added `pipeline/events.py` (daily district series, inheritance, monthly exceedance, §12.2 acute rule) and `pipeline/13_event_windows.py`; `ts_config.event_thresholds()` reads the hot-day, §7 and BACKTEST thresholds. Wrote `public/data/hazard_daily_events.v0.1.json` (1.15 MB; heat_2024 Tmax 153 days, chennai_floods_2023 rain 61 days, × 792 districts; monthly hot days 2023–2024 + 1991–2020 climatology), `pipeline/qa/events_report.md`, `events_heat_2024.png`, `events_rain_2023.png`. Manifest `imd-event-windows` entry; DATA.md §3.6 schema; ADR-028; `.prettierignore` entry for the file; ROADMAP 1.8 ticked.
**Results:** All pre-specified checks pass: Chennai 180.8 mm (3–5 Dec 2023, Amber 115.6); Tirunelveli 394.9 mm, Thoothukkudi 298.3 mm (17–18 Dec, Red 204.5); highest May–June 2024 Tmax: Sawai Madhopur 48.0, Mathura 47.8, Delhi South West 46.9 °C (Red 45); Wayanad max 35.8 °C. Σ monthly 1991–2020 hot days = annual baseline (max difference 0.0000 over 788 districts). Nulls only for the islands (Tmax 3, rain 4). Acute rule: 376 districts flag in the heat window (UP 73, MP 54, Rajasthan 41); **0** in the flood window.
**Tests:** pipeline pytest 73 passed (5 new in `test_events.py`). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 44 passed (6 new in `src/data/hazard-daily-events.contract.test.ts`, incl. the point-in-time filter).
**Next:** 1.9 manifest (complete IMD baseline entry, package versions, commit); 1.10 synthetic portfolio and DPD.
**Open questions / decisions needed:**
- Flood acute rule: resolved in the next session (v0.3, ADR-029).

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · methodology v0.2: cyclone ranked among exposed districts
**Did:** PO decision: cyclone scores rank among districts with index > 0, zeros stay 0 (METHODOLOGY §3.2), methodology bumped to v0.2. `hazard_math.baseline_scores` / `future_score` take `exposed_only`; `hazard_build` uses it for cyclone. `METHODOLOGY_VERSION` now `v0.2` in `src/config/version.ts`; the pipeline reads it (and the RAG bounds) via `ts_config.py`, so data files and the manifest carry v0.2. Regenerated `hazard_scores`, `hazard_raw`, `cyclone_index` (version stamp only), QA reports. ADR-027; ADR-026 consequence updated.
**Results:** Exposed districts score 24.6–100 (Green 58, Amber 106, Red 73 of 237); zeros 0. Spot-check: Puri 89.4, Ganjam 92.4, Chennai 94.9, Nellore 82.6, Jaipur 0, Bhopal 0. All other QA checks unchanged and passing; heat and rain scores unchanged.
**Tests:** pipeline pytest 68 passed (2 new). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 38 passed (`methodology-values.test.ts` and `shell.test.tsx` now expect v0.2).
**Next:** Merged to `main` on PO approval (fast-forward). PO review of QA to tick 1.3, 1.4, 1.7. Then 1.8 event windows.
**Open questions / decisions needed:**
- Data file names keep `.v0.1.json` (schema unchanged). Rename to `.v0.2.json` if the PO wants file names to track the methodology version.
- Heat has 208 zero districts (lowest non-zero heat score 27.0, Green); left ranking over all districts.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 1.6 cyclone merged into hazard_scores
**Did:** `hazard_build.py` computes the cyclone index at each own-polygon centroid via `ibtracs.district_indices` (same code and file as `04_fetch_ibtracs.py`), scores it by §3.2 (percentile rank over master own-polygon districts; zero → 0), future = baseline × `HAZARD.cycloneFutureMultiplier` (parsed by `ts_config.py`), inherited districts = parent mean. `hazard_scores`: `perils_included` heat/rain/cyclone, `raw.cyclone`; `hazard_raw`: `cyclone` block. QA report: cyclone spot-check on the published score, agreement with `cyclone_index.v0.1.json`, cyclone map `pipeline/qa/hazard_cyclone_scores.png`, limitation on the score cliff. Spot-check lists moved to `ibtracs.py` (shared). ADR-026; ROADMAP 1.6 ticked.
**Results:** All sanity checks pass: 0 of 16,604 scores outside 0–100; 0 unapproved nulls (28 approved); cyclone spot-check Puri 96.8, Ganjam 97.7, Chennai 98.4, Nellore 94.7, Jaipur 0, Bhopal 0; cyclone index agrees with `cyclone_index.v0.1.json` 792 of 792 (its data unchanged). Heat and rain unchanged.
**Tests:** pipeline pytest 66 passed (4 new in `test_cyclone_scores.py`). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 38 passed (4 new cyclone contract tests).
**Next:**
1. PO decision on the cyclone score cliff (below), then merge the branch to `main`.
2. PO review of `pipeline/qa/report.md` to tick 1.3, 1.4 and 1.7 (deliverables exist and pass QA).
3. 1.8 event windows.
**Open questions / decisions needed:**
- Cyclone score cliff: by §3.2 (rank over all districts) every exposed district scores > 70, including 58 with one cyclonic storm in 45 years (76.9). Options: keep (v0.1); rank among exposed districts only, zeros stay 0 (would give 25–100, 72 Red); or scale by the index. A change is a methodology change (v0.2).

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · district crosswalk applied (review item 2)
**Did:** Added `pipeline/crosswalk.py`, used by `00_boundaries.py` and `hazard_build.py`. Applied the PO-reviewed `pipeline/reference/district_crosswalk.csv` (28 rows + Sankoo → Kargil; aliases Sri Ganganagar = Ganganagar 100, Leh = Leh Ladakh 9). 10 abolished polygons dissolved into 9 parents and recomputed; 19 new districts inherit 1 parent (or the mean of 2: Bichom, Central North), confidence `low`, `inherited_from` = parent codes, no centroid. Mahe (599) and Yanam (601): checked, truly absent from the master (only 598 Karaikal and 600 Puducherry; no spelling or code variant), so valued from their own polygons, `on_lgd_master = false`, kept on the map, outside the 790 count and the score distribution. Muzaffarabad and Mirpur (code 0): map outline only (`in_analysis = false`). Regenerated `districts.topo.json` (mapshaper with `snap`: 0 unrepaired intersections), sample points, `hazard_scores` / `hazard_raw`, `cyclone_index` (inherited = parent mean), QA reports. Manifest: `district-crosswalk` entry with the PO's provisional note; polygon entry updated. Docs: DATA.md §1.2 and §3.1 schema, ADR-025, pipeline README.
**Results:** 790 of 790 master districts valued (771 own polygon incl. 9 dissolved, 19 inherited), 0 explicitly excluded; + Mahe, Yanam flagged; 792 records. All sanity checks pass: outside 0–100 0 of 11,060; unapproved nulls 0 (28 approved island-rain); mean 2050 heat hothouse 26.75 vs orderly 26.39 (773 own-polygon records); 2050 ≥ 2030 hothouse 100%; district count 100.0%. Dissolved parents move (e.g. Sawai Madhopur 2050 hothouse rain 51.5 → 39.4; Ajmer baseline rain 8.6 → 14.9); other districts shift ≤ 0.26 points. Cyclone spot-check passes; own-centroid cyclone values unchanged; 237 > 0.
**Tests:** pipeline pytest 62 passed (8 new in `test_crosswalk.py`). `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 34 passed (hazard contract: every master district valued, only Mahe/Yanam off-master, inherited = parent mean; cyclone contract: every district valued, inherited = parent mean).
**Next:**
1. 1.6: merge cyclone into `hazard_scores` (§3.2 percentile rank; zero → 0; future × 1.0).
2. Then merge the branch to `main` (PO condition: crosswalk + cyclone merged, all tests green).
**Open questions / decisions needed:**
- Replace the provisional crosswalk with the official LGD modifications report before any pilot (VERIFY rows: Maihar, Pandhurna, Kushavati, Meluri; Sankoo parent from geography).
- Methodology stays v0.1 (no formula changed).
**Notes for the next tool:** After any crosswalk change run `00_boundaries.py` → mapshaper (README) → `12_scores.py` → `04_fetch_ibtracs.py`. The commit hook's Prettier formats `districts.topo.json` to 2.88 MB (budget < 3 MB).

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · hazard QA review (items 1, 3–6)
**Did:** Re-downloaded IMD rain + Tmax 1991–2020 (60 files), the 64 CCKP files and the LGD polygons into this container; the rebuild reproduces the Cursor build's raw values exactly for every unfilled district. Item 1: the "56 out of range" were nulls, not bad values; QA now reports outside-0–100 and nulls separately; explicit §3.2 clamp; seeded property test. Item 4: no-IMD districts filled from the nearest IMD cell within one grid step, else CCKP ERA5 `hd40` (heat): Anjaw heat (82 km), 3 Andaman and Nicobar heat (ERA5). Island rain (553, 602, 603, 632) excluded and reported per PO decision: `pipeline/reference/excluded_perils.csv`, `partial_hazard`, build stops on unapproved nulls (ADR-023). Item 3: distribution and model sets reported; A-20 added; the 90% check replaced by mean and 2050 ≥ 2030 checks (ADR-024). Item 5: rx1day fallback by state in the report. Item 6: Known limitations section. Docs: METHODOLOGY §3.4, §3.5, §6.1, A-20; DATA §1.2; TESTING §6; PRD M1, M3, M6; RELEASE-PLAN V1 common model subset. Environment "Project_Sanket" now also allows `imdpune.gov.in` and `lgdirectory.gov.in`.
**Results:** All QA sanity checks pass except the ±2% district count (needs the crosswalk). Scores outside 0–100: 0. Unapproved nulls: 0 (28 excluded). Mean 2050 heat hothouse 26.81 vs orderly 26.44; 2050 ≥ 2030 hothouse in 100% of districts. ERA5–IMD correlation 0.884.
**Tests:** pipeline pytest 54 passed. `pnpm lint`, `pnpm typecheck` clean; `pnpm test` 31 passed (new `src/data/hazard-scores.contract.test.ts`).
**Stopped at:** Item 2. LGD "Download Only Modifications" form, checked on the live page: radio "Download Only Modifications", entity "All Districts of India", From 01-01-2015 To 16-12-2026 (dd-mm-yyyy), "Xls Report", captcha. PO will save it as `pipeline/reference/lgd_district_modifications_2015-2026.xls`.
**Next:**
1. Build `pipeline/reference/district_crosswalk.csv` (lgd_code, district, state, change_type, parent_lgd_code, effective_date, source) and show it to the PO before applying.
2. Apply: dissolve abolished polygons into parents and recompute; new districts inherit parent values (`low`, `inherited_from`); Mahe and Yanam (absent from the 2026-12-16 LGD master, so likely merged, not a join error); Muzaffarabad and Mirpur excluded from analysis, kept on the map outline. Add the dissolve line to DATA.md §1.2.
3. Merge cyclone into `hazard_scores` (1.6). Then merge to `main`.
**Open questions / decisions needed:**
- Methodology stays v0.1 for the missing-peril rule (no existing formula changed). Bump to v0.2 if the PO prefers.
- `src/config/version.ts` lists A-01–A-16 only; METHODOLOGY now has A-18–A-20. Align when the engine reads assumptions (Phase 2).
**Notes for the next tool:** Container caches (IMD, CCKP, polygons, IBTrACS) are gitignored and lost when the container is reclaimed; `01_fetch_imd.py --start 1991 --end 2020` takes ~30 min here.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · ROADMAP 1.5 cyclone index
**Did:** Added `pipeline/04_fetch_ibtracs.py` (download + build), `pipeline/ibtracs.py` (METHODOLOGY §3.1 maths) and `pipeline/ts_config.py` (reads radius, years and IMD weights from `src/config/thresholds.ts`). Downloaded IBTrACS v04r01 NI CSV from NOAA NCEI (27,959,848 bytes, Last-Modified 2026-12-13) into `pipeline/cache/ibtracs/`. Wrote `public/data/cyclone_index.v0.1.json` (771 districts valued, 19 null with no polygon), `pipeline/qa/cyclone_top30.png`, `pipeline/qa/cyclone_report.md`, and the `ibtracs-ni` manifest entry. ADR-022 records the choices (IMD `NEWDELHI_WIND`, whole-km/h banding, 5 km densifying, published centroids). Restored ADR-018–020 from `596af2d` as ADR-019–021; the `de4c835` doc-pack copy had dropped them. Pipeline README documents the script. Network: a personal cloud environment "Project_Sanket" now allows `www.ncei.noaa.gov`.
**Results:** 390 main tracks with IMD wind; 63 without (left out; AS 11, BB 23, MM 29). 236 districts > 0, 535 = 0. Spot-check passes: Puri 0.356, Ganjam 0.400, Chennai 0.444, Nellore 0.289; Jaipur 0, Bhopal 0. Top: Puducherry 0.644, Bhadrak 0.622, Kendrapada 0.556, Viluppuram 0.556. 1999 super cyclone and Fani are counted at weight 4.
**Tests:** pipeline pytest 50 passed (Python 3.11 venv; 31 new in `test_ibtracs.py`). `pnpm lint` and `pnpm typecheck` clean; `pnpm test` 26 passed (9 new in `src/data/cyclone-index.contract.test.ts`, which runs the TESTING.md §6 spot-check in CI).
**Stopped at:** 1.5 ticked. Cyclone is not merged into `hazard_scores.v0.1.json`; that rebuild needs the IMD and CCKP cache, which is only on the Cursor machine.
**Next:**
1. Fix the heat/rain QA failures (56 scores outside 0–100; hothouse ≥ orderly at 82.1%), then 1.6: rebuild `hazard_scores` with cyclone (§3.2 percentile rank; zero → 0; future multiplier 1.0).
**Open questions / decisions needed:**
- Fill the 63 storms with no IMD wind from US (JTWC) wind × 0.889? Changes 55 districts, at most +0.133 (Jagatsinghapur). Default: no.
- Product owner to review `pipeline/qa/cyclone_top30.png`.
**Notes for the next tool:** In a cloud session, build the venv with `/usr/bin/python3.11 -m venv pipeline/.venv` (the default `python3` is 3.13 and fails `test_python_311`). `04_fetch_ibtracs.py` needs only the IBTrACS file and runs in seconds. The IMD and CCKP caches are not in cloud sessions.

### 2026-12-16 · Claude Code · branch `claude/dreamy-gates-v8bhw0` · docs catch-up
**Did:** Brought the docs in line with the code on `main` (`de4c835`). Commit `de4c835` had reset every roadmap tick when the new doc pack was copied in; restored 0.1–0.7, 1.0, 1.1 and 1.2 from the ticks in `89dfc32`. Recorded the work in `de4c835` that the previous entry did not cover: `pipeline/02_fetch_cckp_era5.py`, `03_fetch_cckp_cmip6.py`, `10_hazard_baseline.py`, `11_hazard_future.py`, `12_scores.py`, with `hazard_build.py`, `hazard_math.py` and `hazard_zonal.py`; outputs `public/data/hazard_raw.v0.1.json` and `hazard_scores.v0.1.json`; QA plots and `pipeline/qa/report.md`.
**QA report (from `pipeline/qa/report.md`, not re-run here):** Baseline IMD 1991–2020; future uses CCKP median change from 1995–2014. 771 of 790 districts valued; 4 matched districts have null IMD heat and 4 null IMD rain. ERA5 hd40 vs IMD hot days: Pearson 0.884 across 767 districts. Sanity checks: scores in 0–100 **fail** (56 of 10,794); hothouse ≥ orderly heat 2050 **82.1%** (pass is ≥ 90%); district count 97.6% (±2% check needs parents for the 19). Cyclone not computed.
**Tests:** Docs only; no code changed and no tests run.
**Stopped at:** 1.3 and 1.4 deliverables exist (files cropped, correlation report written) but are left unticked until the product owner reviews the QA report. 1.6 and 1.7 have a v0.1 output but fail the sanity checks above.
**Next:**
1. Product owner reviews `pipeline/qa/report.md` and the plots in `pipeline/qa/`; then tick 1.3 and 1.4 if accepted.
2. Fix the out-of-range scores and the hothouse-versus-orderly ordering before 1.6 and 1.7 can be ticked.
3. After approval, fetch IBTrACS (1.5) and add cyclone scores.
**Open questions / decisions needed:**
- Accept the v0.1 heat and rain scores as a base to fix forward, or rework the method first?
- Parents for the 19 unmatched master districts (unchanged).
**Notes for the next tool:** When copying a new doc pack, keep the existing ROADMAP ticks and PROGRESS entries; this is the second time a copy has reset them.

### 2026-12-16 · Cursor · branch `main` · CCKP download
**Did:** Downloaded the approved 64 CCKP climatologies into `pipeline/cache/cckp/`, cropped each to 6°N–38°N, 68°E–98°E, and deleted the global originals. 186,226,506 bytes before cropping, 6,177,317 bytes after. Every file opened in xarray with the expected variable, period, scenario, percentile, and statistic. Citation and sizes are in `manifest.json`. Comparison map: `pipeline/qa/cckp_hd40_1995-2014_vs_2040-2059_ssp370.png`. Added `h5py` and `h5netcdf` so xarray can read these NetCDFs.
**Tests:** pipeline pytest 15 passed.
**Stopped at:** Cropped files only. District means and the IMD cross-check are not started.
**Next:**
1. Wait for approval before computing district values.
**Open questions / decisions needed:**
- None on the file list. The India box is 6°N–38°N, 68°E–98°E.
**Notes for the next tool:** Do not run `pipeline/archive/openmeteo/`. Cache is gitignored. Re-running the fetch scripts skips files already in `pipeline/cache/cckp/`.

### 2026-12-16 · Cursor · branch `main` · CCKP replaces Open-Meteo
**Did:** Cancelled the Open-Meteo historical and climate download. Moved `02_fetch_openmeteo_hist.py`, `03_fetch_openmeteo_climate.py`, `openmeteo_fetch.py`, their test, and the trial shape files to `pipeline/archive/openmeteo/`. Removed the Open-Meteo source entries from `manifest.json`. Listed the CCKP NetCDFs for P1.3 (64 files, 186,226,506 bytes) and stopped before downloading. The doc pack copy had replaced this log with an empty template; the earlier session entries were restored from git.
**Tests:** pipeline pytest 10 passed after the Open-Meteo checks were moved out of the test path. No new fetch code.
**Stopped at:** Waiting for approval of the CCKP file list. Nothing downloaded.
**Next:**
1. After approval, write `02_fetch_cckp_era5.py` and `03_fetch_cckp_cmip6.py` and download only the listed files into `pipeline/cache/cckp/`.
**Open questions / decisions needed:**
- Approve the 64-file list before any download.
**Notes for the next tool:** Do not run anything under `pipeline/archive/openmeteo/`. Open-Meteo is V1 forecast only. The trial cache under `pipeline/cache/openmeteo/` is gitignored and can be deleted. Docs in the working tree (DATA, METHODOLOGY, ROADMAP, DECISIONS, PROMPT, CLAUDE) are the updated pack and are not committed yet.

### 2026-12-16 · Cursor · branch `main` · Open-Meteo trial
**Did:** Added `pipeline/02_fetch_openmeteo_hist.py` and `pipeline/03_fetch_openmeteo_climate.py`. They request daily `temperature_2m_max` and `precipitation_sum` at the sample points, batch coordinates, cache with requests-cache, and stop at 8,000 weighted calls per UTC day. Attribution for Open-Meteo, Copernicus, and CMIP6 is in `public/data/manifest.json`. Trial only: the first 5 districts (16 points). Historical 1991-01-01 to 1991-03-11 returned 16 locations × 70 days, cost 16. Climate 1991-01-01 to 1991-01-14 returned the same 16 locations × 14 days, with both variables for all 7 HighResMIP models, cost 22.4.
**Tests:** pipeline pytest 15 passed. `pnpm lint`, `pnpm typecheck`, and `pnpm test` (17) passed.
**Stopped at:** Trial shape only. Roadmap 1.3 and 1.4 stay unticked.
**Next:**
1. Wait for approval before any further Open-Meteo calls. Historical for all 3,833 points is about 680,000 weighted calls (85 days at 8,000/day). Climate 1991–2050 for all points and all 7 models is about 8.4 million weighted calls (1,050 days at 8,000/day).
**Open questions / decisions needed:**
- Whether to run the historical fetch across ~85 days, and what to do about the climate fetch, which does not fit a short MVP window on the free quota.
**Notes for the next tool:** Do not start the full fetch. Cache and the call log are under `pipeline/cache/openmeteo/` and are gitignored. Re-running the same windows is a cache hit and is not charged.

### 2026-12-16 · Cursor · branch `main` · boundaries
**Did:** Converted the LGD workbook to CSV (790 districts, 36 states/UTs, Ladakh separate, no blank district codes). Cross-checked the Ram Seraph districts snapshot of 8 Dec 2026: same 790 codes and names. Joined the 11 Dec 2023 LGD polygon release onto the CSV. 771 districts are in `public/data/districts.topo.json` (1.5 MB). 19 master districts have no polygon. 14 polygon rows were excluded because their codes are not on the master list.
**Tests:** pipeline pytest 10 passed. `pnpm lint`, `pnpm typecheck`, and `pnpm test` (17) passed.
**Stopped at:** Task 1.1. Did not start 1.3.
**Next:**
1. Wait for approval before the next data fetch. The product owner asked to wait before task 1.2; on the current checklist 1.2 (IMD cache) is already done, so the next unticked task is 1.3.
**Open questions / decisions needed:**
- Whether to supply parent districts for the 19 unmatched master rows.
- The two code-0 polygons (Mirpur, Muzaffarabad) were excluded. The shipped map therefore does not draw those shapes.
**Notes for the next tool:** Do not replace `pipeline/reference/lgd_districts_2026-12-16.csv`. Polygon files stay in `pipeline/cache/`.

### 2026-12-16 · Cursor · branch `main`
**Did:** Synced the doc pack. `DATA.md` §1.1–1.2, ADR-015–017, `PROMPT.md`, and `SECURITY.md` are in the repo. README now links those docs. `.env.example` already matched the pack. Roadmap ticks kept for work already built: 0.1–0.7, 1.0, and 1.2 (IMD cache). Engineering notes that used the old ADR numbers are kept as ADR-018–020.
**Tests:** No code change this session. Last full local run before the doc sync: lint, typecheck, and 17 unit tests passed; pipeline pytest 7 passed.
**Stopped at:** Doc sync committed. No boundary download.
**Next:**
1. Task 1.1 with the source in DATA.md §1.1 (`ramSeraph/indian_admin_boundaries`, tag `districts`), after the product owner confirms it and supplies the LGD CSV path.
**Open questions / decisions needed:**
- Confirm that CC0 community release before download. DataMeet Census 2011 is fallback only.
**Notes for the next tool:** Do not re-download IMD 1991–2024. `pipeline/01_fetch_imd.py` skips cached years. Code still has no A-17 scaling factors; see the conflict list in the doc-sync session. Raw grids are gitignored.

### 2026-12-15 · Cursor · branch `main`
**Did:** App scaffold (Next.js 16, Tailwind, shadcn base-nova), tests, CI, `src/config/` from the then-current methodology, app shell, Python 3.11 pipeline venv, and `pipeline/01_fetch_imd.py`. IMD rain and Tmax for 1991–2024 downloaded.
**Tests:** lint ✓ · typecheck ✓ · unit 17/17 · pipeline pytest 7/7. Playwright axe on the home page passed earlier the same day.
**Stopped at:** IMD cache complete. District boundaries not started. Vercel not connected.
**Next:**
1. Was 1.1, then blocked on a boundary-source choice. The new doc pack now names the source.
**Open questions / decisions needed:**
- None left on the IMD fetch.
**Notes for the next tool:** Work so far is on `main`, not on `p1/…` branches. GitHub Free on this private repo cannot enforce branch protection.
