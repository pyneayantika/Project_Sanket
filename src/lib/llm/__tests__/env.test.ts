// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { isLlmConfigured, resolveProvider } from "@/lib/llm/env";

const ENV = process.env;

afterEach(() => {
  process.env = { ...ENV };
});

describe("LLM env", () => {
  it("is not configured when Groq key is missing", () => {
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq";
    process.env.GROQ_API_KEY = "";
    process.env.GROQ_MODEL = "openai/gpt-oss-120b";
    expect(resolveProvider("groq")).toBeNull();
    expect(isLlmConfigured()).toBe(false);
  });

  it("is configured when Groq key and model are set", () => {
    process.env.LLM_ENABLED = "true";
    process.env.LLM_FALLBACK_ORDER = "groq";
    process.env.NEXT_PUBLIC_DEPLOYMENT = "public";
    process.env.GROQ_API_KEY = "test-key";
    process.env.GROQ_MODEL = "openai/gpt-oss-120b";
    expect(resolveProvider("groq")?.apiKey).toBe("test-key");
    expect(isLlmConfigured()).toBe(true);
  });

  it("enterprise mode ignores external providers (E-15)", () => {
    process.env.LLM_ENABLED = "true";
    process.env.NEXT_PUBLIC_DEPLOYMENT = "enterprise";
    process.env.LLM_FALLBACK_ORDER = "groq,selfhosted";
    process.env.GROQ_API_KEY = "external-key";
    process.env.GROQ_MODEL = "m";
    process.env.SELFHOSTED_BASE_URL = "";
    expect(isLlmConfigured()).toBe(false);
  });
});
