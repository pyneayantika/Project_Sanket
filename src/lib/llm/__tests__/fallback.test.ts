// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { chatWithFallback, TOOL_USE_RETRIES } from "@/lib/llm/fallback";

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
        { error: { code: "invalid_request_error", message: "x".repeat(500) } },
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
    ).rejects.toMatchObject({ status: 400, code: "invalid_request_error" });
    expect(log).toHaveBeenCalledTimes(1);
    const [label, fields] = log.mock.calls[0]! as [
      string,
      Record<string, unknown>,
    ];
    expect(label).toMatch(/provider attempt failed/);
    expect(fields).toMatchObject({
      provider: "groq",
      status: 400,
      code: "invalid_request_error",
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

  describe("tool_use_failed (ADR-082)", () => {
    const toolFail = () =>
      Response.json(
        {
          error: {
            code: "tool_use_failed",
            message: "parameters did not match schema",
          },
        },
        { status: 400 },
      );
    const ok = (text: string) =>
      Response.json({
        choices: [{ message: { content: text, tool_calls: [] } }],
      });
    const setup = (order: string) => {
      process.env.LLM_ENABLED = "true";
      process.env.LLM_FALLBACK_ORDER = order;
      process.env.GROQ_API_KEY = "a";
      process.env.GROQ_MODEL = "g1";
      process.env.OPENROUTER_API_KEY = "b";
      process.env.OPENROUTER_MODEL = "o1";
      vi.spyOn(console, "error").mockImplementation(() => {});
    };

    it("retries the same provider once, then succeeds", async () => {
      setup("groq,openrouter");
      let groqCalls = 0;
      const fetchMock = vi.fn(async (url: string) => {
        if (String(url).includes("groq.com")) {
          groqCalls++;
          return groqCalls === 1 ? toolFail() : ok("Groq second try.");
        }
        return ok("OpenRouter.");
      });
      const r = await chatWithFallback([{ role: "user", content: "q" }], [], {
        fetch: fetchMock as unknown as typeof fetch,
      });
      expect(r.content).toBe("Groq second try.");
      expect(r.providerId).toBe("groq");
      expect(groqCalls).toBe(2);
    });

    it("moves to the next provider when the retry fails too", async () => {
      setup("groq,openrouter");
      const fetchMock = vi.fn(async (url: string) =>
        String(url).includes("groq.com") ? toolFail() : ok("OpenRouter."),
      );
      const r = await chatWithFallback([{ role: "user", content: "q" }], [], {
        fetch: fetchMock as unknown as typeof fetch,
      });
      expect(r.providerId).toBe("openrouter");
      expect(
        fetchMock.mock.calls.filter(([u]) => String(u).includes("groq.com")),
      ).toHaveLength(1 + TOOL_USE_RETRIES);
    });

    it("gives up with the provider error when it is the last provider", async () => {
      setup("groq");
      const fetchMock = vi.fn(async () => toolFail());
      await expect(
        chatWithFallback([{ role: "user", content: "q" }], [], {
          fetch: fetchMock as unknown as typeof fetch,
        }),
      ).rejects.toMatchObject({ code: "tool_use_failed" });
      expect(fetchMock).toHaveBeenCalledTimes(1 + TOOL_USE_RETRIES);
    });

    it("other 400s are still final (no retry, no next provider)", async () => {
      setup("groq,openrouter");
      const fetchMock = vi.fn(async () =>
        Response.json({ error: { code: "invalid_request" } }, { status: 400 }),
      );
      await expect(
        chatWithFallback([{ role: "user", content: "q" }], [], {
          fetch: fetchMock as unknown as typeof fetch,
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
