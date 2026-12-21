import { describe, expect, it, vi } from "vitest";
import { NAV_ITEMS } from "@/components/layout/nav";
import { RAG } from "@/config/thresholds";
import { chatCompletion, systemPrompt } from "@/lib/llm/adapter";
import { ASK_LINKABLE_SCREENS, ASK_SYSTEM_PROMPT } from "@/lib/llm/prompt";

describe("Ask Sanket system prompt (ADR-082)", () => {
  it("steers ranking to getTopDistricts and away from hotspots", () => {
    expect(ASK_SYSTEM_PROMPT).toMatch(
      /ranking question[\s\S]*call getTopDistricts/,
    );
    expect(ASK_SYSTEM_PROMPT).toMatch(/Do not rank from the hotspots list/);
  });

  it("asks for names, units, every part answered, and a screen link", () => {
    expect(ASK_SYSTEM_PROMPT).toMatch(/District name, State \(code\)/);
    expect(ASK_SYSTEM_PROMPT).toMatch(/₹ crore/);
    expect(ASK_SYSTEM_PROMPT).toMatch(/Answer every part/);
    expect(ASK_SYSTEM_PROMPT).toMatch(/Markdown link/);
  });

  it("explains data field names the user will not use (ewcrs, delta_ecl)", () => {
    expect(ASK_SYSTEM_PROMPT).toMatch(
      /"ewcrs" and "group_score" are the group climate risk score/,
    );
    expect(ASK_SYSTEM_PROMPT).toMatch(/"delta_ecl"/);
    expect(ASK_SYSTEM_PROMPT).toMatch(
      /top-level "ewcrs" is the one portfolio-wide score/,
    );
  });

  it("says which screen fits which kind of question", () => {
    expect(ASK_SYSTEM_PROMPT).toMatch(/districts and perils → Hazard Map/);
  });

  it("takes band thresholds from config", () => {
    expect(ASK_SYSTEM_PROMPT).toContain(`Green below ${RAG.greenBelow}`);
    expect(ASK_SYSTEM_PROMPT).toContain(`Red above ${RAG.redAbove}`);
  });

  it("offers only real, built screens", () => {
    const hrefs = new Set<string>(NAV_ITEMS.map((n) => n.href));
    expect(ASK_LINKABLE_SCREENS.length).toBeGreaterThan(5);
    for (const s of ASK_LINKABLE_SCREENS) {
      expect(hrefs.has(s.href)).toBe(true);
      expect(ASK_SYSTEM_PROMPT).toContain(`(${s.href})`);
    }
    expect(ASK_LINKABLE_SCREENS.map((s) => s.href)).not.toContain("/alerts");
    expect(ASK_LINKABLE_SCREENS.map((s) => s.href)).not.toContain("/ask");
  });

  it("keeps the refusal rules and the RULES §5 wording", () => {
    expect(ASK_SYSTEM_PROMPT).toMatch(/compliance verdicts/);
    expect(ASK_SYSTEM_PROMPT).toMatch(/investment advice/);
    expect(ASK_SYSTEM_PROMPT).toMatch(/never "compliant" or "validated"/);
  });

  it("is the system message the adapter sends", async () => {
    expect(systemPrompt()).toBe(ASK_SYSTEM_PROMPT);
    const fetchMock = vi.fn(async (...args: [string, RequestInit]) => {
      void args;
      return Response.json({ choices: [{ message: { content: "ok" } }] });
    });
    await chatCompletion(
      {
        id: "groq",
        baseUrl: "https://example.invalid/v1",
        model: "m",
        apiKey: "k",
      } as never,
      [{ role: "user", content: "q" }],
      [],
      { fetch: fetchMock as never },
    );
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string) as {
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.messages[0]).toEqual({
      role: "system",
      content: ASK_SYSTEM_PROMPT,
    });
    expect(body.messages.filter((m) => m.role === "system")).toHaveLength(1);
  });
});
