import {
  chatCompletion,
  type ChatCompletionResult,
  type ChatFetcher,
  type ChatMessage,
  type ChatTool,
  isRetryableError,
} from "@/lib/llm/adapter";
import { configuredProviders, resolveProvider } from "@/lib/llm/env";
import type { ProviderId } from "@/lib/llm/env";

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
    try {
      const result = await chatCompletion(provider, messages, tools, options);
      return { ...result, providerId: id, model: provider.model };
    } catch (e) {
      lastError = e;
      if (!isRetryableError(e)) throw e;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("All LLM providers failed.");
}
