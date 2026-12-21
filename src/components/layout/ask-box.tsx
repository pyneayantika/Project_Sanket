"use client";
/**
 * The header's "Ask about your portfolio" box (ADR-083). It only opens Ask Sanket with the
 * question filled in, held in memory: nothing is sent until the user presses Ask there, where
 * the your-data confirmation still applies.
 */
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useAppStore } from "@/store/provider";
import { cn } from "@/lib/utils";

export function AskBox({ className }: { className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const setAskDraft = useAppStore((s) => s.setAskDraft);
  const [question, setQuestion] = useState("");

  if (pathname === "/ask") return null;

  return (
    <form
      role="search"
      aria-label="Ask Sanket"
      className={cn("relative", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const q = question.trim();
        if (!q) return;
        setAskDraft(q);
        setQuestion("");
        router.push("/ask");
      }}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <input
        type="text"
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        aria-label="Ask about your portfolio"
        placeholder="Ask about your portfolio, e.g. How exposed is Pune?"
        className="h-9 w-full rounded-md border border-border bg-card pr-3 pl-9 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
      />
    </form>
  );
}
