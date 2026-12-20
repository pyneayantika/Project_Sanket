// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DATA_FILES } from "@/config";
import { loadDemo } from "@/engine/__tests__/demo-data";
import { runEngine } from "@/engine";
import type { AggregatesQueryContext } from "@/lib/aggregates-query";
import { EVAL_QUESTIONS, runEvalQuestion } from "@/lib/llm/eval-questions";

const AT = "2026-01-01T00:00:00.000Z";

function demoContext(): AggregatesQueryContext {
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
    meta: { dataVersion: DATA_FILES.version, computedAt: AT },
  });
  return { engine, hazard };
}

describe("LLM eval question set (6.2b ground truth)", () => {
  it("has about twenty questions", () => {
    expect(EVAL_QUESTIONS.length).toBeGreaterThanOrEqual(18);
    expect(EVAL_QUESTIONS.length).toBeLessThanOrEqual(22);
  });

  it("every question passes on the demo portfolio aggregates", () => {
    const ctx = demoContext();
    const failed: string[] = [];
    for (const q of EVAL_QUESTIONS) {
      const verdict = runEvalQuestion(q, ctx);
      if (!verdict.pass) failed.push(`${q.id}: ${verdict.detail}`);
    }
    expect(failed).toEqual([]);
  });

  it("questions never mention row-level fields in tool paths", () => {
    const blob = JSON.stringify(EVAL_QUESTIONS);
    expect(blob).not.toMatch(/loan_id|policy_id|pan|aadhaar/i);
  });
});
