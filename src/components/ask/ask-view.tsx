"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { AnswerMarkdown } from "./answer-markdown";
import { ASK_ILLUSTRATIVE_EXAMPLES } from "@/lib/ask/examples";
import {
  aggregatesContextFromStore,
  slimAskContext,
} from "@/lib/ask/client-context";
import {
  ASK_ENCODING_GZIP,
  ASK_ENCODING_HEADER,
  gzipJson,
} from "@/lib/ask/compress";
import { selectDataMode, selectOutput, type AppState } from "@/store/app-store";
import { useAppStore, useAppStoreApi } from "@/store/provider";

type AskResponse = {
  answer: string;
  provider: string;
  model: string;
  dataSent: unknown;
  disclaimer: string;
};

export function AskView({ llmConfigured }: { llmConfigured: boolean }) {
  const api = useAppStoreApi();
  const dataMode = useAppStore(selectDataMode);
  const resultsReady = useAppStore(
    (s: AppState) => selectOutput(s) !== null && s.load.status === "ready",
  );
  // A question typed in the header's Ask box, taken once; nothing is sent until Ask is pressed.
  const [question, setQuestion] = useState(() => api.getState().askDraft);
  useEffect(() => {
    if (api.getState().askDraft) api.getState().setAskDraft("");
  }, [api]);
  const [shareConfirmed, setShareConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<AskResponse | null>(null);

  const canSubmit =
    llmConfigured &&
    resultsReady &&
    question.trim().length > 0 &&
    (dataMode === "demo" || shareConfirmed) &&
    !loading;

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    const state = api.getState();
    const context = aggregatesContextFromStore(state);
    if (!context) {
      setError(
        "Engine results are not ready yet. Wait for the demo data to load.",
      );
      return;
    }
    setLoading(true);
    setError(null);
    setReply(null);
    try {
      // Aggregates only, slimmed and gzipped so it fits the hosting limit (ADR-081).
      const body = await gzipJson({
        question: question.trim(),
        context: slimAskContext(context),
        dataMode,
        shareConfirmed: dataMode === "your-data" ? shareConfirmed : true,
      });
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          [ASK_ENCODING_HEADER]: ASK_ENCODING_GZIP,
        },
        body: body as BodyInit,
      });
      let data: (AskResponse & { error?: string }) | null = null;
      try {
        data = (await res.json()) as AskResponse & { error?: string };
      } catch {
        data = null; // e.g. a hosting error page that is not JSON
      }
      if (!res.ok || !data) {
        setError(data?.error ?? "AI assistant busy. Try again shortly.");
        return;
      }
      setReply(data);
    } catch {
      setError("Could not reach Ask Sanket. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, [api, canSubmit, dataMode, question, shareConfirmed]);

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Ask Sanket</h1>
        <p className="text-sm text-muted-foreground">
          Plain-language answers from <strong>aggregated</strong> portfolio
          totals only. The server never receives loan or policy rows.
        </p>
      </header>

      {!llmConfigured && (
        <div
          className="rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
          role="status"
        >
          <p className="font-medium">Add an API key to enable Ask Sanket</p>
          <p className="mt-1 text-foreground">
            Set <code className="text-xs">GROQ_API_KEY</code> in{" "}
            <code className="text-xs">.env.local</code> on the server and
            restart <code className="text-xs">pnpm dev</code>. Keys stay
            server-side.
          </p>
        </div>
      )}

      {llmConfigured && (
        <section className="space-y-3 rounded-xl border border-border p-4 bg-card">
          <label className="block text-sm font-medium" htmlFor="ask-question">
            Your question
          </label>
          <textarea
            id="ask-question"
            className="min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Which districts drive our ΔECL in the 2030 hothouse scenario?"
            disabled={!resultsReady}
          />
          {dataMode === "your-data" && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={shareConfirmed}
                onChange={(e) => setShareConfirmed(e.target.checked)}
              />
              <span>
                Share aggregate summaries (district / segment totals) with the
                AI provider for this question. Off by default in YOUR DATA mode.
              </span>
            </label>
          )}
          {!resultsReady && (
            <p className="text-xs text-muted-foreground">Loading demo data…</p>
          )}
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <Button
            type="button"
            disabled={!canSubmit}
            onClick={() => void submit()}
          >
            {loading ? "Thinking…" : "Ask"}
          </Button>
        </section>
      )}

      {reply && (
        <section className="space-y-2 rounded-xl border border-border p-4 bg-card">
          <h2 className="text-sm font-medium">Answer</h2>
          <AnswerMarkdown text={reply.answer} />
          <p className="text-xs text-muted-foreground">
            Provider: {reply.provider} · Model: {reply.model}
          </p>
          <p className="text-xs text-muted-foreground">{reply.disclaimer}</p>
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Aggregate data sent</summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded bg-muted p-2">
              {JSON.stringify(reply.dataSent, null, 2)}
            </pre>
          </details>
        </section>
      )}

      <section className="space-y-4" aria-labelledby="ask-examples-heading">
        <h2 id="ask-examples-heading" className="text-sm font-medium">
          {llmConfigured ? "Suggested prompts" : "Illustrative examples"}
        </h2>
        {!llmConfigured && (
          <p className="text-xs text-muted-foreground">
            The answers below are <strong>examples only</strong>, not live
            engine output.
          </p>
        )}
        <ul className="space-y-3">
          {ASK_ILLUSTRATIVE_EXAMPLES.map((ex) => (
            <li
              key={ex.id}
              className="rounded-md border border-dashed border-border p-4 text-sm"
            >
              {!llmConfigured && (
                <span className="mb-2 inline-block rounded bg-muted px-2 py-0.5 text-xs font-medium">
                  Example
                </span>
              )}
              <p className="font-medium text-foreground">{ex.question}</p>
              <p className="mt-2 text-muted-foreground">{ex.answer}</p>
              {llmConfigured && (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3"
                  size="sm"
                  onClick={() => setQuestion(ex.question)}
                >
                  Use this question
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
