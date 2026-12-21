import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;
/** Second server for E-14 (ADR-079): production build with a fake LLM key. */
const keyedPort = 3101;
const keyedURL = `http://127.0.0.1:${keyedPort}`;

const baseEnv: Record<string, string> = {};
for (const [k, v] of Object.entries(process.env)) {
  if (typeof v === "string") baseEnv[k] = v;
}

/** No LLM key on the main server, here and on CI, so E-09 always runs. Explicit empty
 * values also win over any real keys in a local .env.local. */
const env: Record<string, string> = {
  ...baseEnv,
  GROQ_API_KEY: "",
  OPENROUTER_API_KEY: "",
  GEMINI_API_KEY: "",
  OLLAMA_MODEL: "",
  SELFHOSTED_MODEL: "",
};

/** A fake Groq key so the Ask form renders (E-14). The test mocks /api/ask in the
 * browser, so no request reaches a provider. */
const keyedEnv: Record<string, string> = {
  ...env,
  GROQ_API_KEY: "e2e-test-key",
  GROQ_MODEL: "test-model",
  LLM_ENABLED: "true",
  LLM_FALLBACK_ORDER: "groq",
};

const KEYED_SPECS = /(^|[\\/])ask\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    trace: "on-first-retry",
  },
  webServer: [
    {
      command: `pnpm dev --port ${port}`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env,
    },
    {
      // CI builds just before this step; locally, build first so E-14 tests current code.
      command: process.env.CI
        ? `pnpm start --port ${keyedPort}`
        : `pnpm build && pnpm start --port ${keyedPort}`,
      url: keyedURL,
      reuseExistingServer: !process.env.CI,
      timeout: 600_000,
      env: keyedEnv,
    },
  ],
  projects: [
    {
      name: "chromium",
      testIgnore: KEYED_SPECS,
      use: { ...devices["Desktop Chrome"], baseURL },
    },
    {
      name: "chromium-llm-key",
      testMatch: KEYED_SPECS,
      use: { ...devices["Desktop Chrome"], baseURL: keyedURL },
    },
  ],
});
