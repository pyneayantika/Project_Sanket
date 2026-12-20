// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { districtHazard, loan } from "@/engine/__tests__/fixtures";
import { runEngine } from "@/engine";
import { runAskSanket } from "@/lib/llm/ask";
import type { ChatFetcher } from "@/lib/llm/adapter";

const AT = "2026-01-01T00:00:00.000Z";

afterEach(() => {
  vi.restoreAllMocks();
  process.env.GROQ_API_KEY = "";
});

function engineOut() {
  const hazard = [districtHazard("101", { heat: 80, rain: 20, cyclone: 0 })];
  return runEngine({
    hazard,
    loans: [loan({ district_code: "101", segment: "NBFC_MSME", ead_inr: 1e8 })],
    policies: [],
    context: { mode: "chronic", horizon: "baseline", scenario: "hothouse" },
    meta: { dataVersion: "test", computedAt: AT },
  });
}

describe("runAskSanket", () => {
  it("uses mocked provider and returns aggregates-only dataSent", async () => {
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq";
    process.env.GROQ_API_KEY = "sk-test";
    process.env.GROQ_MODEL = "test-model";

    const fetchMock = vi.fn<ChatFetcher>(async () => {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  "Group EWCRS is 12.3 with exposure mostly in Green districts.",
                tool_calls: [],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const result = await runAskSanket(
      "What is EWCRS?",
      { engine: engineOut(), hazard: [] },
      { fetch: fetchMock },
    );

    expect(result.answer).toContain("EWCRS");
    expect(result.provider).toBe("groq");
    expect(result.model).toBe("test-model");
    expect(fetchMock).toHaveBeenCalled();
    const sent = JSON.stringify(result.dataSent);
    expect(sent).not.toMatch(/loan_id|GROQ_API_KEY|sk-test/);
    expect(result.dataSent.some((d) => d.tool === "getGroupSummary")).toBe(
      true,
    );

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    const headers = init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-test");
    expect(init?.body as string).not.toContain("sk-test");
  });
});
