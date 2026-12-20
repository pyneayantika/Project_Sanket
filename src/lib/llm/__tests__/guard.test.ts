// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  AskGuardError,
  assertSafePayload,
  validateAskRequest,
} from "@/lib/llm/guard";

describe("Ask Sanket guard", () => {
  it("rejects row-level fields in the JSON body (V-05 / §2)", () => {
    const raw = JSON.stringify({
      question: "x",
      context: { engine: {}, loan_id: "L1" },
    });
    expect(() => assertSafePayload(raw)).toThrow(AskGuardError);
  });

  it("rejects compliance-style prompts", () => {
    const raw = JSON.stringify({
      question: "Are we compliant with RBI?",
      context: { engine: {} },
    });
    expect(() => validateAskRequest(JSON.parse(raw), raw)).toThrow(
      AskGuardError,
    );
  });
});
