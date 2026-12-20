#!/usr/bin/env node
/**
 * Live LLM evaluation (ROADMAP 6.2b). Does not run in CI.
 * Usage (from repo root, with keys in .env.local loaded by your shell or dotenv):
 *   node scripts/llm-eval.mjs
 * Or:
 *   RUN_LLM_EVAL=1 pnpm vitest run src/lib/llm/__tests__/eval.live.test.ts
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env, RUN_LLM_EVAL: "1" };
const r = spawnSync(
  "pnpm",
  ["vitest", "run", "src/lib/llm/__tests__/eval.live.test.ts"],
  { cwd: root, env, stdio: "inherit", shell: true },
);
process.exit(r.status ?? 1);
