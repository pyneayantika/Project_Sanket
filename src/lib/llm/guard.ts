import { z } from "zod";
import type { AggregatesQueryContext } from "@/lib/aggregates-query";

/** Personal-data and row-level fields that must never reach the LLM (ARCHITECTURE.md §9.3). */
export const FORBIDDEN_FIELD =
  /(^|["'])(loan_id|policy_id|pan|aadhaar|phone|email|mobile|account_no|account_number|dob|date_of_birth)(["']|:)/i;

const FORBIDDEN_CONTENT =
  /\b(loan_id|policy_id|pan|aadhaar|phone|email|mobile)\b/i;

const REFUSAL_PATTERNS = [
  /\bcompliant with\b/i,
  /\byou should (buy|sell|invest)\b/i,
  /\bapprove (this|the) loan\b/i,
  /\bdeny (this|the) loan\b/i,
];

export const MAX_ASK_BODY_BYTES = 512_000;
export const MAX_QUESTION_LENGTH = 2_000;

export const askRequestSchema = z.object({
  question: z.string().min(1).max(MAX_QUESTION_LENGTH),
  context: z.object({
    engine: z.record(z.string(), z.unknown()),
    hazard: z.array(z.record(z.string(), z.unknown())).optional(),
    event: z.record(z.string(), z.unknown()).nullable().optional(),
    backtest: z
      .object({
        chronic: z.record(z.string(), z.unknown()).optional(),
        acute: z.record(z.string(), z.unknown()).optional(),
      })
      .nullable()
      .optional(),
    businessCase: z.record(z.string(), z.unknown()).nullable().optional(),
  }),
  /** PRD M10: required before aggregates leave the browser in YOUR DATA mode. */
  shareConfirmed: z.boolean().optional(),
  dataMode: z.enum(["demo", "your-data"]).optional(),
});

export type AskRequest = z.infer<typeof askRequestSchema>;

export function assertSafePayload(json: string): void {
  if (Buffer.byteLength(json, "utf8") > MAX_ASK_BODY_BYTES) {
    throw new AskGuardError("Request too large.");
  }
  if (FORBIDDEN_FIELD.test(json) || FORBIDDEN_CONTENT.test(json)) {
    throw new AskGuardError("Request contains disallowed row-level fields.");
  }
}

export class AskGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AskGuardError";
  }
}

export function validateAskRequest(body: unknown, rawJson: string): AskRequest {
  assertSafePayload(rawJson);
  const parsed = askRequestSchema.safeParse(body);
  if (!parsed.success) {
    throw new AskGuardError("Invalid request.");
  }
  const { dataMode, shareConfirmed, question } = parsed.data;
  if (dataMode === "your-data" && !shareConfirmed) {
    throw new AskGuardError(
      "Confirm sharing aggregate summaries before using Ask Sanket in YOUR DATA mode.",
    );
  }
  for (const pattern of REFUSAL_PATTERNS) {
    if (pattern.test(question)) {
      throw new AskGuardError(
        "Ask Sanket cannot give compliance verdicts or credit or investment advice.",
      );
    }
  }
  return parsed.data;
}

export function toQueryContext(req: AskRequest): AggregatesQueryContext {
  return req.context as unknown as AggregatesQueryContext;
}
