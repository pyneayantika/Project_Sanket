/**
 * Server-only LLM configuration (ARCHITECTURE.md §9.4). Never import from client components.
 */
export type ProviderId =
  "groq" | "openrouter" | "gemini" | "ollama" | "selfhosted";

type ProviderSpec = {
  modelEnv: string;
  baseUrl: string;
  apiKeyEnv?: string;
  defaultBaseUrl?: string;
};

const PROVIDER_SPEC: Record<ProviderId, ProviderSpec> = {
  groq: {
    modelEnv: "GROQ_MODEL",
    apiKeyEnv: "GROQ_API_KEY",
    baseUrl: "https://api.groq.com/openai/v1",
  },
  openrouter: {
    modelEnv: "OPENROUTER_MODEL",
    apiKeyEnv: "OPENROUTER_API_KEY",
    baseUrl: "https://openrouter.ai/api/v1",
  },
  gemini: {
    modelEnv: "GEMINI_MODEL",
    apiKeyEnv: "GEMINI_API_KEY",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
  },
  ollama: {
    modelEnv: "OLLAMA_MODEL",
    baseUrl: "http://localhost:11434/v1",
    defaultBaseUrl: "http://localhost:11434/v1",
  },
  selfhosted: {
    modelEnv: "SELFHOSTED_MODEL",
    apiKeyEnv: "SELFHOSTED_API_KEY",
    baseUrl: "",
  },
};

function read(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function llmEnabled(): boolean {
  const v = read("LLM_ENABLED");
  return v === "" || v === "true" || v === "1";
}

export function fallbackOrder(): ProviderId[] {
  const raw = read("LLM_FALLBACK_ORDER") || "groq,openrouter,gemini";
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as ProviderId[];
  const valid = ids.filter((id) => id in PROVIDER_SPEC);
  return valid.length > 0 ? valid : ["groq"];
}

export function llmTimeoutMs(): number {
  const n = Number(read("LLM_TIMEOUT_MS"));
  return Number.isFinite(n) && n > 0 ? n : 20_000;
}

export type ResolvedProvider = {
  id: ProviderId;
  baseUrl: string;
  apiKey: string | undefined;
  model: string;
};

export function resolveProvider(id: ProviderId): ResolvedProvider | null {
  const spec = PROVIDER_SPEC[id];
  const model = read(spec.modelEnv);
  if (!model) return null;

  if (id === "ollama") {
    const baseUrl = read("OLLAMA_BASE_URL") || spec.defaultBaseUrl!;
    return { id, baseUrl, apiKey: undefined, model };
  }

  if (id === "selfhosted") {
    const baseUrl = read("SELFHOSTED_BASE_URL");
    if (!baseUrl) return null;
    const apiKey = read("SELFHOSTED_API_KEY");
    return { id, baseUrl, apiKey: apiKey || undefined, model };
  }

  const apiKey = spec.apiKeyEnv ? read(spec.apiKeyEnv) : "";
  if (!apiKey) return null;
  return { id, baseUrl: spec.baseUrl, apiKey, model };
}

export function isEnterpriseDeployment(): boolean {
  return read("NEXT_PUBLIC_DEPLOYMENT") === "enterprise";
}

export function configuredProviders(): ProviderId[] {
  if (!llmEnabled()) return [];
  let chain = fallbackOrder().filter((id) => resolveProvider(id) !== null);
  if (isEnterpriseDeployment()) {
    chain = chain.filter((id) => id === "selfhosted");
  }
  return chain;
}

/** True when LLM is on and at least one allowed provider is configured. */
export function isLlmConfigured(): boolean {
  return configuredProviders().length > 0;
}
