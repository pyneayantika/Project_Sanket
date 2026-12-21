// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { districtHazard, loan } from "@/engine/__tests__/fixtures";
import { runEngine } from "@/engine";
import { gzipSync } from "node:zlib";
import { slimAskContext } from "@/lib/ask/client-context";
import {
  ASK_ENCODING_GZIP,
  ASK_ENCODING_HEADER,
  gzipJson,
} from "@/lib/ask/compress";
import { demoScaleAskContext } from "@/lib/ask/ask-transport.fixture";
import { MAX_ASK_BODY_BYTES, MAX_ASK_WIRE_BYTES } from "@/lib/llm/guard";
import { GET, POST } from "./route";

const AT = "2026-01-01T00:00:00.000Z";

afterEach(() => {
  process.env.GROQ_API_KEY = "";
  vi.restoreAllMocks();
});

describe("/api/ask", () => {
  it("GET reports not configured without a key", async () => {
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq";
    process.env.GROQ_MODEL = "m";
    process.env.GROQ_API_KEY = "";
    const res = await GET();
    const body = (await res.json()) as { configured: boolean };
    expect(body.configured).toBe(false);
  });

  it("POST refuses external providers in enterprise mode (E-15)", async () => {
    process.env.NEXT_PUBLIC_DEPLOYMENT = "enterprise";
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq,selfhosted";
    process.env.GROQ_API_KEY = "external";
    process.env.GROQ_MODEL = "m";
    process.env.SELFHOSTED_BASE_URL = "";

    const res = await POST(
      new Request("http://localhost/api/ask", {
        method: "POST",
        body: JSON.stringify({
          question: "hi",
          context: { engine: {} },
        }),
      }),
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/self-hosted/i);
    process.env.NEXT_PUBLIC_DEPLOYMENT = "public";
  });

  it("POST returns 503 when no provider is configured", async () => {
    process.env.GROQ_API_KEY = "";
    const res = await POST(
      new Request("http://localhost/api/ask", {
        method: "POST",
        body: JSON.stringify({ question: "hi", context: { engine: {} } }),
      }),
    );
    expect(res.status).toBe(503);
  });

  it("POST returns an answer with mocked LLM fetch", async () => {
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq";
    process.env.GROQ_API_KEY = "sk-test";
    process.env.GROQ_MODEL = "test-model";

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          choices: [{ message: { content: "Mocked answer.", tool_calls: [] } }],
        }),
      ),
    );

    const hazard = [districtHazard("101", { heat: 80, rain: 20, cyclone: 0 })];
    const engine = runEngine({
      hazard,
      loans: [
        loan({ district_code: "101", segment: "NBFC_MSME", ead_inr: 1e8 }),
      ],
      policies: [],
      context: { mode: "chronic", horizon: "baseline", scenario: "hothouse" },
      meta: { dataVersion: "test", computedAt: AT },
    });

    const res = await POST(
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: "Summarise the group.",
          context: { engine, hazard },
          dataMode: "demo",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      answer: string;
      provider: string;
      disclaimer: string;
    };
    expect(body.answer).toContain("Mocked");
    expect(body.provider).toBe("groq");
    expect(body.disclaimer).toMatch(/may be wrong/i);
  });

  describe("gzip bodies (ADR-081)", () => {
    const keyed = () => {
      process.env.NEXT_PUBLIC_DEPLOYMENT = "public";
      process.env.LLM_ENABLED = "true";
      process.env.LLM_FALLBACK_ORDER = "groq";
      process.env.GROQ_API_KEY = "sk-test";
      process.env.GROQ_MODEL = "test-model";
    };
    const gz = (body: BodyInit) =>
      new Request("http://localhost/api/ask", {
        method: "POST",
        headers: { [ASK_ENCODING_HEADER]: ASK_ENCODING_GZIP },
        body,
      });

    it("answers a demo-scale request sent as the browser sends it", async () => {
      keyed();
      const llm = vi.fn(async () =>
        Response.json({
          choices: [{ message: { content: "Scaled answer.", tool_calls: [] } }],
        }),
      );
      vi.stubGlobal("fetch", llm);
      const body = await gzipJson({
        question: "Which districts carry the most risk?",
        context: slimAskContext(demoScaleAskContext()),
        dataMode: "demo",
      });
      const res = await POST(gz(body as BodyInit));
      expect(res.status).toBe(200);
      expect(((await res.json()) as { answer: string }).answer).toBe(
        "Scaled answer.",
      );
      // The LLM gets a small seed summary, never the whole context.
      const sent = JSON.stringify(
        (llm.mock.calls[0] as unknown as [string, RequestInit])[1].body,
      );
      expect(sent.length).toBeLessThan(50_000);
    });

    it("refuses a body over the wire limit", async () => {
      keyed();
      const res = await POST(gz(new Uint8Array(MAX_ASK_WIRE_BYTES + 1)));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toMatch(
        /too large/i,
      );
    });

    it("refuses a zip bomb (small on the wire, huge unzipped)", async () => {
      keyed();
      const bomb = gzipSync(Buffer.alloc(MAX_ASK_BODY_BYTES + 1, 32));
      expect(bomb.byteLength).toBeLessThan(MAX_ASK_WIRE_BYTES);
      const res = await POST(gz(bomb));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toMatch(
        /too large/i,
      );
    });

    it("refuses a corrupt gzip body", async () => {
      keyed();
      const res = await POST(gz(new Uint8Array([1, 2, 3, 4])));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toMatch(
        /invalid/i,
      );
    });

    it("still refuses row identifiers inside a gzip body", async () => {
      keyed();
      const body = await gzipJson({
        question: "hi",
        context: { engine: { rows: [{ loan_id: "L1" }] } },
      });
      const res = await POST(gz(body as BodyInit));
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toMatch(
        /row-level/i,
      );
    });
  });
});
