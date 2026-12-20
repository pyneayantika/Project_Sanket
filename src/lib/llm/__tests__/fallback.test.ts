// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { chatWithFallback } from "@/lib/llm/fallback";

afterEach(() => {
  vi.restoreAllMocks();
  process.env.GROQ_API_KEY = "";
  process.env.OPENROUTER_API_KEY = "";
});

describe("LLM fallback (E-14 server behaviour)", () => {
  it("tries the next provider when the first returns 429", async () => {
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq,openrouter";
    process.env.GROQ_API_KEY = "a";
    process.env.GROQ_MODEL = "g1";
    process.env.OPENROUTER_API_KEY = "b";
    process.env.OPENROUTER_MODEL = "o1";

    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("groq.com")) {
        return new Response("rate limit", { status: 429 });
      }
      return new Response(
        JSON.stringify({
          choices: [
            { message: { content: "From OpenRouter.", tool_calls: [] } },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const result = await chatWithFallback(
      [{ role: "user", content: "hi" }],
      [],
      { fetch: fetchMock as typeof fetch },
    );

    expect(result.content).toContain("OpenRouter");
    expect(result.providerId).toBe("openrouter");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
