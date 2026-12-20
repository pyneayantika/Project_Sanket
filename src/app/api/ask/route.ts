import {
  AskGuardError,
  validateAskRequest,
  toQueryContext,
} from "@/lib/llm/guard";
import { isEnterpriseDeployment, isLlmConfigured } from "@/lib/llm/env";
import { runAskSanket } from "@/lib/llm/ask";

export const runtime = "nodejs";

const DISCLAIMER =
  "Illustrative prototype. Answers may be wrong; check the numbers on the Map, Overview and scorecards.";

export async function GET() {
  return Response.json({
    configured: isLlmConfigured(),
    enabled: isLlmConfigured(),
    disclaimer: DISCLAIMER,
  });
}

export async function POST(req: Request) {
  if (!isLlmConfigured()) {
    const error = isEnterpriseDeployment()
      ? "Enterprise mode allows only a self-hosted LLM (SELFHOSTED_BASE_URL and model)."
      : "Ask Sanket is not configured. Add an API key on the server.";
    return Response.json({ error }, { status: 503 });
  }

  let raw = "";
  try {
    raw = await req.text();
    const body = JSON.parse(raw) as unknown;
    const ask = validateAskRequest(body, raw);
    const result = await runAskSanket(ask.question, toQueryContext(ask));

    return Response.json({
      answer: result.answer,
      provider: result.provider,
      model: result.model,
      dataSent: result.dataSent,
      disclaimer: DISCLAIMER,
    });
  } catch (e) {
    if (e instanceof AskGuardError) {
      return Response.json({ error: e.message }, { status: 400 });
    }
    return Response.json(
      {
        error: "AI assistant busy. Try again shortly.",
        disclaimer: DISCLAIMER,
      },
      { status: 503 },
    );
  }
}
