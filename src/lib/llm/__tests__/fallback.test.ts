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

  it("logs a failed attempt with status and provider code, never the prompt or key (ADR-082)", async () => {
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq";
    process.env.GROQ_API_KEY = "secret-key-value";
    process.env.GROQ_MODEL = "g1";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async () =>
      Response.json(
        { error: { code: "tool_use_failed", message: "x".repeat(500) } },
        { status: 400 },
      ),
    );
    await expect(
      chatWithFallback(
        [{ role: "user", content: "PROMPT-MARKER Chennai 89.96" }],
        [],
        {
          fetch: fetchMock as unknown as typeof fetch,
        },
      ),
    ).rejects.toMatchObject({ status: 400, code: "tool_use_failed" });
    expect(log).toHaveBeenCalledTimes(1);
    const [label, fields] = log.mock.calls[0]! as [
      string,
      Record<string, unknown>,
    ];
    expect(label).toMatch(/provider attempt failed/);
    expect(fields).toMatchObject({
      provider: "groq",
      status: 400,
      code: "tool_use_failed",
    });
    expect(String(fields.message).length).toBe(200);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain("PROMPT-MARKER");
    expect(logged).not.toContain("secret-key-value");
  });

  it("logs a non-JSON error body with the status only", async () => {
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq";
    process.env.GROQ_API_KEY = "k";
    process.env.GROQ_MODEL = "g1";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(
      async () => new Response("bad gateway", { status: 502 }),
    );
    await expect(
      chatWithFallback([{ role: "user", content: "q" }], [], {
        fetch: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ status: 502 });
    expect(log.mock.calls[0]![1]).toMatchObject({
      status: 502,
      code: null,
      message: null,
    });
  });
});
