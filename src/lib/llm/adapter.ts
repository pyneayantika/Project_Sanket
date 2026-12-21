import type { ResolvedProvider } from "@/lib/llm/env";
import { ASK_SYSTEM_PROMPT } from "@/lib/llm/prompt";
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

const SYSTEM_PROMPT = ASK_SYSTEM_PROMPT;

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
      throw await providerError(res);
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

/** Longest provider error message kept for logs (no request content is ever logged). */
const MAX_ERROR_MESSAGE = 200;

export type ProviderError = Error & {
  status?: number;
  code?: string;
  providerMessage?: string;
};

/** Build an error from a failed provider response: HTTP status plus the provider's code. */
async function providerError(res: Response): Promise<ProviderError> {
  const err: ProviderError = new Error(`LLM HTTP ${res.status}`);
  err.status = res.status;
  try {
    const body = (await res.json()) as {
      error?: { code?: unknown; type?: unknown; message?: unknown };
    };
    const code = body.error?.code ?? body.error?.type;
    if (typeof code === "string" || typeof code === "number") {
      err.code = String(code);
    }
    if (typeof body.error?.message === "string") {
      err.providerMessage = body.error.message.slice(0, MAX_ERROR_MESSAGE);
    }
  } catch {
    // Body was not JSON; the status is enough.
  }
  return err;
}

export function isRetryableError(e: unknown): boolean {
  if (e instanceof Error && e.name === "AbortError") return true;
  const status = (e as Error & { status?: number }).status;
  return status === 429 || (status !== undefined && status >= 500);
}
