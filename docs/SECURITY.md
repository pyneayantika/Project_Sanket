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
- [ ] Content Security Policy restricts `connect-src` to self, Open-Meteo and the AI route
- [ ] No unused or abandoned packages added since the last release

**Data and attribution**
- [ ] `manifest.json` lists every source, URL, date, licence and attribution
- [ ] Map boundaries source recorded and consistent with the official depiction of India
- [ ] Footer and exports carry the disclaimer, methodology version and data mode

**AI behaviour**
- [ ] LLM evaluation set run on the default provider; refusal cases pass
- [ ] UI shows provider, model and exact payload sent

## 3. Cloud sessions (Claude Code on the web)

- [ ] Secrets set as **environment variables in the cloud environment settings**, never committed
- [ ] Network access left at the default limited level unless a task truly needs more
- [ ] No real or internal data used in cloud sessions; synthetic and public data only
