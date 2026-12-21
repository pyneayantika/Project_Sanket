import {
  chatCompletion,
  type ChatCompletionResult,
  type ChatFetcher,
  type ChatMessage,
  type ChatTool,
  isRetryableError,
  type ProviderError,
} from "@/lib/llm/adapter";
import { configuredProviders, resolveProvider } from "@/lib/llm/env";
import type { ProviderId } from "@/lib/llm/env";

/** Extra tries on the same provider when it rejects the model's own tool call (ADR-082). */
export const TOOL_USE_RETRIES = 1;

function isToolUseFailure(e: unknown): boolean {
  return (e as ProviderError)?.code === "tool_use_failed";
}

export type CompletionMeta = {
  providerId: ProviderId;
  model: string;
};

export async function chatWithFallback(
  messages: ChatMessage[],
  tools: ChatTool[],
  options?: { fetch?: ChatFetcher },
): Promise<ChatCompletionResult & CompletionMeta> {
  const chain = configuredProviders();
  if (chain.length === 0) {
    throw new Error("No LLM provider configured.");
  }
  let lastError: unknown;
  for (const id of chain) {
    const provider = resolveProvider(id);
    if (!provider) continue;
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await chatCompletion(provider, messages, tools, options);
        return { ...result, providerId: id, model: provider.model };
      } catch (e) {
        lastError = e;
        logProviderFailure(id, e);
        // A malformed tool call is a one-off in the model's output: ask the same provider again.
        if (isToolUseFailure(e) && attempt < TOOL_USE_RETRIES) continue;
        // Still failing: try the next provider; other client errors are final.
        if (!isRetryableError(e) && !isToolUseFailure(e)) throw e;
        break;
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("All LLM providers failed.");
}

/**
 * One server log line per failed provider attempt (ADR-082): provider, HTTP status, the
 * provider's error code and a short message. Never the prompt, the aggregates or a key.
 */
export function logProviderFailure(providerId: ProviderId, e: unknown): void {
  const err = e as ProviderError;
  console.error("[ask] provider attempt failed", {
    provider: providerId,
    status: err?.status ?? null,
    code: err?.code ?? (err?.name === "AbortError" ? "timeout" : null),
    message: err?.providerMessage ?? null,
  });
}
