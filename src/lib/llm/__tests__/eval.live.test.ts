// @vitest-environment node
/**
 * Optional live provider eval — only when RUN_LLM_EVAL=1 and keys are set.
 * Appends timing rows to docs/research/llm-eval-live-appendix.txt (gitignored).
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA_FILES } from "@/config";
import { loadDemo } from "@/engine/__tests__/demo-data";
import { runEngine } from "@/engine";
import { configuredProviders } from "@/lib/llm/env";
import { EVAL_QUESTIONS } from "@/lib/llm/eval-questions";
import { runAskSanket } from "@/lib/llm/ask";

const demoCtx = () => {
  const { hazard, loans, policies } = loadDemo();
  const engine = runEngine({
    hazard,
    loans,
    policies,
    context: {
      mode: "chronic",
      horizon: "baseline",
      scenario: "delayed",
    },
    meta: {
      dataVersion: DATA_FILES.version,
      computedAt: new Date().toISOString(),
    },
  });
  return { engine, hazard };
};

describe("live LLM eval (manual)", () => {
  it(
    "runs a subset against each configured provider when RUN_LLM_EVAL=1",
    { timeout: 120_000 },
    async () => {
      if (process.env.RUN_LLM_EVAL !== "1") return;

      const providers = configuredProviders();
      expect(providers.length).toBeGreaterThan(0);
      const ctx = demoCtx();
      const sample = EVAL_QUESTIONS.slice(0, 5);
      const lines: string[] = [
        `Run at ${new Date().toISOString()}`,
        "",
        "| Provider | Question | ms | OK |",
        "|---|---|---:|---|",
      ];
      for (const providerId of providers) {
        process.env.LLM_FALLBACK_ORDER = providerId;
        for (const q of sample) {
          const t0 = Date.now();
          const out = await runAskSanket(q.question, ctx);
          const ms = Date.now() - t0;
          const ok =
            out.answer.length > 10 && out.provider === providerId
              ? "yes"
              : "no";
          lines.push(`| ${providerId} | ${q.id} | ${ms} | ${ok} |`);
        }
      }
      const outPath = path.resolve(
        import.meta.dirname,
        "../../../../docs/research/llm-eval-live-appendix.txt",
      );
      writeFileSync(outPath, `${lines.join("\n")}\n`, "utf8");
    },
  );
});
