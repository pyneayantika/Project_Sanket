import { connection } from "next/server";
import { Suspense } from "react";
import { AskView } from "@/components/ask";
import { isLlmConfigured } from "@/lib/llm/env";

/**
 * Whether an LLM key is configured is read per request, not at build time: with
 * `cacheComponents`, a plain page is prerendered, so a key added to the server
 * later would never show (the API said "configured" while the page said "add a key").
 */
async function AskWithServerConfig() {
  await connection();
  return <AskView llmConfigured={isLlmConfigured()} />;
}

export default function AskPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-muted-foreground">Loading Ask Sanket…</p>
      }
    >
      <AskWithServerConfig />
    </Suspense>
  );
}
