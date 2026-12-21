# Sanket: Security and Privacy Checklist

> Run as part of every PR (quick checks) and before every release tag (full checks).
> Works in Cursor or Claude Code: see PROMPT.md §11 for the prompt.

---

## 1. Every PR (quick, ~5 minutes)

- [ ] CI green: lint, typecheck, unit, golden, property, data-contract tests
- [ ] `git diff` has no secrets: API keys, tokens, `.env*` files (except `.env.example` with empty values)
- [ ] No real institution names, logos or customer data in code, fixtures, screenshots or docs
- [ ] No new `fetch` / network call that could include portfolio rows (enforced in CI by `src/security/privacy-surface.test.ts`: a new network or storage API in `src/` fails until reviewed, ADR-055)
- [ ] No hard-coded coefficients outside `src/config/`
- [ ] Any new dependency has an ADR in DECISIONS.md

## 2. Before every release tag (full)

**Secrets and configuration**
- [ ] Secret scan over full history (e.g., `gitleaks detect` or GitHub secret scanning) is clean
- [ ] `.gitignore` covers `.env.local`, `pipeline/cache/`, `pipeline/raw/`, `pipeline/.venv/`
- [ ] Keys exist only in Vercel / cloud-environment settings, never `NEXT_PUBLIC_*`

**Privacy (portfolio data never leaves the browser in public mode)**
- [ ] Playwright V-09 (`e2e/network-leak.spec.ts`) and E-13 pass (zero requests carrying upload data)
- [ ] No portfolio data in `localStorage`, `sessionStorage`, IndexedDB, analytics or error logs (storage, cookies and console checked by V-09; no telemetry package, checked by the privacy-surface test)
- [ ] `/api/ask` guard rejects row-level fields; payload size limit enforced
- [ ] Enterprise flag blocks external LLM providers (E-15)
- [ ] Forbidden-column check blocks PAN, Aadhaar, names, phone, email, account numbers (V-05)

**Dependencies and headers**
- [ ] `pnpm audit --audit-level=high` clean (or exceptions documented)
- [ ] Content Security Policy restricts `connect-src` to self (Open-Meteo and LLM providers are reached server-side via `/api/forecast` and `/api/ask`); no CSP violation in the app (`e2e/security-headers.spec.ts`, ADR-072)
- [ ] No unused or abandoned packages added since the last release

**Data and attribution**
- [ ] `manifest.json` lists every source, URL, date, licence and attribution
- [ ] Map boundaries source recorded and consistent with the official depiction of India
- [ ] Footer and exports carry the disclaimer; every page and export the data mode; exports the methodology version (ADR-084)

**AI behaviour**
- [ ] LLM evaluation set run on the default provider; refusal cases pass
- [ ] UI shows provider, model and exact payload sent

## 3. Cloud sessions (Claude Code on the web)

- [ ] Secrets set as **environment variables in the cloud environment settings**, never committed
- [ ] Network access left at the default limited level unless a task truly needs more
- [ ] No real or internal data used in cloud sessions; synthetic and public data only

---

## 4. Release check log

### 2026-12-21 · §2 full check for **v0.2.0** (ROADMAP 6.6, Ask Sanket / Phase 6) · branch `main`

Tag **`v0.2.0`** at the commit that contains this log entry (after the small §2 follow-up fixes). Phase 6.5 (demo video and case study) remains open on the roadmap; this release covers **M10 Ask Sanket** and evaluation E2E (6.1–6.4, 6.2b).

| Item | Result | Evidence |
|---|---|---|
| CI (lint, typecheck, unit) | Pass | `pnpm lint`, `pnpm typecheck`, `pnpm test`: **947** passed (93 files) on `main` |
| Secret scan, full history | Pass (gap noted) | Regex scan of `git log --all -p` over **194** commits (Groq, OpenRouter, Gemini, `sk-or-`, private-key headers): **no matches**. gitleaks not installed on this machine; GitHub secret scanning assumed enabled on the remote |
| `.gitignore` | Pass | `git check-ignore`: `.env.local`, `pipeline/cache/`, `pipeline/raw/`, `pipeline/.venv/` |
| Keys never `NEXT_PUBLIC_*` | Pass | Only `NEXT_PUBLIC_DEPLOYMENT` (flag, not a secret) |
| V-09 and E-13 | Pass (CI) | In GitHub Actions on `main`; run locally when changing upload or privacy surface |
| No data in storage, analytics, logs | Pass | `src/security/privacy-surface.test.ts`; V-09; no telemetry package |
| `/api/ask` guard; size limit | Pass | `src/lib/llm/guard.ts`, `src/lib/llm/__tests__/guard.test.ts`; route tests |
| Enterprise flag blocks external LLMs (E-15) | Pass | `src/lib/llm/env.ts`, `src/app/api/ask/route.test.ts` |
| Forbidden columns (V-05) | Pass | Upload and privacy unit tests unchanged in CI |
| `pnpm audit --audit-level=high` | Pass, 2 moderate noted | Same `minimatch` chain via `write-excel-file` (not in browser bundle) |
| CSP | Pass | `e2e/security-headers.spec.ts` (includes `/ask`) |
| Unused packages | Pass | No new abandoned deps since v0.1.5 check |
| `manifest.json` sources | Pass | Manifest contract tests |
| Map boundaries | Pass | `boundary_depiction`; map-layer contract |
| Footer and exports | Pass | Footer / export contract and E2E unchanged |
| LLM evaluation | Pass (ground truth) | `eval-questions.test.ts` (20 Q); default **groq** in `docs/research/llm-eval.md`; optional live run via `scripts/llm-eval.mjs` |
| Provider + payload disclosure (M10) | Pass | Ask UI: provider, model, disclaimer, `dataSent` details; YOUR DATA opt-in |

### 2026-12-19 · §2 full check for v0.1.0 and v0.1.5 (ROADMAP 4.8 and 4.5.10, ADR-077) · branch `claude/dreamy-gates-v8bhw0`

Both tags are to go on `main` at `a261c8b` (Phase 5 complete; CI run 50510900689 green: unit 924, build, Playwright and axe 18 of 18, Lighthouse gate). Items unchanged since the 2026-12-18 check were re-checked, not assumed. **Tags not yet on GitHub:** this session can push only its own branch; pushing the tags over git and creating them through the GitHub API were both refused. The PO creates them (ADR-077).

| Item | Result | Evidence |
|---|---|---|
| Secret scan, full history | Pass (gap closed) | gitleaks v8.30.1, built from its tagged source (commit `83d9cd6`; release downloads are blocked from this environment, Go checks modules against `go.sum`): `gitleaks git --log-opts=--all` over 182 commits on every ref, **no leaks found**. `gitleaks dir` on the working tree flagged 23 matches, all in `.next/` (Next's generated preview keys in local build output): git-ignored, never committed. GitHub secret scanning and push protection are enabled on the repository |
| `.gitignore` | Pass | `git check-ignore` matches `.env.local`, `pipeline/cache/`, `pipeline/raw/`, `pipeline/.venv/` |
| Keys never `NEXT_PUBLIC_*` | Pass | Only `NEXT_PUBLIC_DEPLOYMENT` (public / enterprise flag) |
| V-09 and E-13 | Pass | `e2e/network-leak.spec.ts`, `e2e/dpd-upload.spec.ts`, in CI on `main` (run 50510900689) |
| No data in storage, analytics, logs | Pass | V-09 and E-13; privacy-surface test; no telemetry package |
| `/api/ask` guard; enterprise flag (E-15) | Not applicable | `/api/ask` is still a 501 stub; both are v0.2 (ROADMAP 6.2, 6.4) |
| Forbidden columns (V-05) | Pass | Unit tests in CI |
| `pnpm audit --audit-level=high` | Pass, 2 moderate noted | Same two moderate `minimatch` advisories (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4) via `write-excel-file → archiver-node → readdir-glob`, not in the browser build. Now a CI step on every run (ADR-077) |
| CSP | Pass | `e2e/security-headers.spec.ts` in CI; the new Scenarios and Regulatory pages included (every `NAV_ITEMS` page). Regulatory source links are navigations in a new tab, not fetches |
| Unused packages | Pass | No dependency added or changed since `afa319c` (12-18 check); every dependency is imported, except `react-dom`, which Next requires |
| `manifest.json` sources | Pass | Unchanged since the 12-18 check (9 sources) |
| Map boundaries | Pass | `boundary_depiction` in the manifest (ADR-025); manifest contract test |
| Footer and exports carry disclaimer, version, mode | Pass | Footer test; E-08, E-11, E-12 |
| RULES §10 attribution list | Fixed | It still named NASA NEX (not used) and missed CCKP, LGD / DataMeet and GHSL; now matches `DATA_ATTRIBUTION` and the manifest (PO choice) |
| LLM evaluation, provider disclosure | Not applicable | v0.2 (ROADMAP 6.2b, 6.3) |

### 2026-12-18 · §2 full check for v0.1.5 (ROADMAP 4.5.10, ADR-072) · branch `claude/dreamy-gates-v8bhw0`

The tag itself is held by the PO until ROADMAP 4.6 to 4.8 and Phase 5 are done; re-run the failed or changed items at tag time.

| Item | Result | Evidence |
|---|---|---|
| Secret scan, full history | Pass (with a gap) | Regex scan of every commit on every ref (163 commits; Groq, OpenRouter, Gemini, OpenAI, Anthropic, GitHub, AWS, Slack and Hugging Face key formats, private-key headers, `key/secret/token/password = …`) and of `public/data`: no match. Only `.env.example` was ever committed, with empty keys. Gap: gitleaks is not installed here and the GitHub secret-scanning API is not reachable from this environment. Run one of them at tag time |
| `.gitignore` | Pass | `git check-ignore` matches `.env.local`, `pipeline/cache/`, `pipeline/raw/`, `pipeline/.venv/` |
| Keys never `NEXT_PUBLIC_*` | Pass | The only `NEXT_PUBLIC_` variable is `NEXT_PUBLIC_DEPLOYMENT` (public / enterprise flag, not a secret) |
| V-09 and E-13 | Pass | `e2e/network-leak.spec.ts`, `e2e/dpd-upload.spec.ts`; run locally on 2026-12-18 (correction, 4.6: until 4.6 CI ran Playwright on pull requests only, so these never ran in CI; from 4.6 they run on main too) |
| No data in storage, analytics, logs | Pass | V-09 and E-13 check storage, cookies and console; privacy-surface test; no telemetry package |
| `/api/ask` guard | Not applicable | The route is a 501 stub; the guard is ROADMAP 6.2 (v0.2) |
| Enterprise flag blocks external LLMs (E-15) | Not applicable | v0.2 (ROADMAP 6.4) |
| Forbidden columns (V-05) | Pass | `src/data/privacy.test.ts`, `src/data/upload/upload.test.ts`; the DPD upload uses the same `checkColumns` |
| `pnpm audit --audit-level=high` | Pass, 2 moderate noted | No high or critical. Two moderate `minimatch` advisories (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4) via `write-excel-file → archiver-node → readdir-glob`: Node file globbing, not used by the browser build we ship (`universal-single-thread`). Re-check when write-excel-file updates |
| CSP | Fixed in this check | There was none. Added (ADR-072); production probe: 15 pages, workers, uploads, both Excel downloads and the map with zero violations. Zod's eval probe made one violation per page, fixed with `jitless` |
| Unused packages | Fixed | `lucide-react` was never imported (scaffold); removed. `cn` is shadcn's own package (ADR-019) |
| `manifest.json` sources | Pass | 9 sources, each with URL, date and licence; IMD's licence is "not stated" on the download pages, and the LGD cross-check's is "not recorded"; both say why |
| Map boundaries | Pass | `boundary_depiction` in the manifest; outer boundary per the official depiction (ADR-025) |
| Footer and exports carry disclaimer, version, mode | Pass | Footer test; E-08, E-11, E-12 |
| Footer attribution | Fixed | It named NASA NEX-GDDP-CMIP6 and Open-Meteo, which are not used, and missed World Bank CCKP, LGD / DataMeet and GHSL. Now `DATA_ATTRIBUTION` in config, matching the manifest; README too |
| LLM evaluation, provider disclosure | Not applicable | v0.2 (ROADMAP 6.2b, 6.3) |

