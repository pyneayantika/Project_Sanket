import type { AggregatesQueryContext } from "@/lib/aggregates-query";
import {
  AGGREGATE_TOOL_DEFINITIONS,
  executeAggregateTool,
} from "@/lib/llm/tools";
import type { ChatFetcher, ChatMessage } from "@/lib/llm/adapter";
import { chatWithFallback } from "@/lib/llm/fallback";
import { getGroupSummary } from "@/lib/aggregates-query";

export type DataSentRecord = {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
};

export type AskSanketResult = {
  answer: string;
  provider: string;
  model: string;
  dataSent: DataSentRecord[];
};

const MAX_TOOL_ROUNDS = 6;

export async function runAskSanket(
  question: string,
  ctx: AggregatesQueryContext,
  options?: { fetch?: ChatFetcher },
): Promise<AskSanketResult> {
  const dataSent: DataSentRecord[] = [];
  const tools = AGGREGATE_TOOL_DEFINITIONS.map((t) => ({
    type: "function" as const,
    function: {
      name: t.function.name,
      description: t.function.description,
      parameters: t.function.parameters as Record<string, unknown>,
    },
  }));

  const seed = getGroupSummary(ctx);
  dataSent.push({ tool: "getGroupSummary", args: {}, result: seed });

  const messages: ChatMessage[] = [
    {
      role: "user",
      content: `Context (group summary already loaded):\n${JSON.stringify(seed)}\n\nQuestion: ${question}`,
    },
  ];

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const completion = await chatWithFallback(messages, tools, options);

    if (completion.tool_calls.length > 0) {
      messages.push({
        role: "assistant",
        content: completion.content,
        tool_calls: completion.tool_calls,
      });
      for (const call of completion.tool_calls) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(call.function.arguments || "{}") as Record<
            string,
            unknown
          >;
        } catch {
          args = {};
        }
        const result = executeAggregateTool(call.function.name, args, ctx);
        dataSent.push({ tool: call.function.name, args, result });
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(result),
        });
      }
      continue;
    }

    const answer =
      completion.content?.trim() ||
      "I could not produce an answer. Try rephrasing or open the relevant screen.";
    return {
      answer,
      provider: completion.providerId,
      model: completion.model,
      dataSent,
    };
  }

  return {
    answer:
      "I hit the tool limit for this question. Try a narrower question or check the Map and Overview screens.",
    provider: "none",
    model: "",
    dataSent,
  };
}
