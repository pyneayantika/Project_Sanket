import { AskView } from "@/components/ask";
import { isLlmConfigured } from "@/lib/llm/env";

export default function AskPage() {
  return <AskView llmConfigured={isLlmConfigured()} />;
}
