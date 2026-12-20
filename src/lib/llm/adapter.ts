import type { ResolvedProvider } from "@/lib/llm/env";
import { llmTimeoutMs } from "@/lib/llm/env";

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: ToolCall[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

export type ChatTool = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type ChatCompletionResult = {
  content: string | null;
  tool_calls: ToolCall[];
};

export type ChatFetcher = typeof fetch;

const SYSTEM_PROMPT = `You are Ask Sanket, an analyst for Indian climate portfolio risk (demo prototype).
Use the provided tools to read aggregated engine outputs. Never invent numbers.
Refuse compliance verdicts, individual credit decisions, and investment advice.
Answer in plain language; cite figures from tool results only.`;

export function systemPrompt(): string {
  return SYSTEM_PROMPT;
}

export async function chatCompletion(
  provider: ResolvedProvider,
  messages: ChatMessage[],
  tools: ChatTool[],
  options?: { fetch?: ChatFetcher; signal?: AbortSignal },
): Promise<ChatCompletionResult> {
  const fetchImpl = options?.fetch ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), llmTimeoutMs());
  const signal = options?.signal ?? controller.signal;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (provider.apiKey) {
    headers.Authorization = `Bearer ${provider.apiKey}`;
  }

  const body = {
    model: provider.model,
    messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    tools: tools.length > 0 ? tools : undefined,
    tool_choice: tools.length > 0 ? "auto" : undefined,
    temperature: 0.2,
  };

  try {
    const res = await fetchImpl(`${provider.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) {
      const err = new Error(`LLM HTTP ${res.status}`);
      (err as Error & { status?: number }).status = res.status;
      throw err;
    }
    const data = (await res.json()) as {
      choices?: {
        message?: {
          content?: string | null;
          tool_calls?: ToolCall[];
        };
      }[];
    };
    const message = data.choices?.[0]?.message;
    return {
      content: message?.content ?? null,
      tool_calls: message?.tool_calls ?? [],
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function isRetryableError(e: unknown): boolean {
  if (e instanceof Error && e.name === "AbortError") return true;
  const status = (e as Error & { status?: number }).status;
  return status === 429 || (status !== undefined && status >= 500);
}
