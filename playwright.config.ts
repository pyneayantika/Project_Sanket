import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;

const env: Record<string, string> = {};
for (const [k, v] of Object.entries(process.env)) {
  if (typeof v === "string") env[k] = v;
}
/** CI has no keys (E-09); local e2e uses a fake key so E-14 can exercise the form. */
env.GROQ_API_KEY = process.env.CI ? "" : "e2e-test-key";
env.GROQ_MODEL = env.GROQ_MODEL || "test-model";
env.LLM_ENABLED = "true";
env.LLM_FALLBACK_ORDER = env.LLM_FALLBACK_ORDER || "groq";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  webServer: {
    command: `pnpm dev --port ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
