/**
 * "How is this calculated" (PRD M3, RULES §1.5): the METHODOLOGY section and formula, with a
 * link to the section on the in-app methodology page (ADR-094). Same tab: the page's state stays
 * in memory, and Back returns to it. A <details> element, so it works by keyboard without script.
 */
import Link from "next/link";
import { METHODOLOGY_REFS, methodologyUrl } from "@/config";
import type { MethodologyRefKey } from "@/config";

export function InfoRef({ refKey }: { refKey: MethodologyRefKey }) {
  const ref = METHODOLOGY_REFS[refKey];
  return (
    <details className="group relative inline-block align-middle">
      <summary
        className="inline-flex size-4 cursor-pointer list-none items-center justify-center rounded-full border border-border text-[10px] leading-none text-muted-foreground [&::-webkit-details-marker]:hidden"
        aria-label={`How this is calculated: METHODOLOGY ${ref.section}`}
        title={`METHODOLOGY ${ref.section}`}
      >
        i
      </summary>
      <div className="absolute left-0 z-20 mt-1 hidden w-72 max-w-[calc(100vw-2rem)] rounded-md group-open:block border border-border bg-background p-3 text-xs font-normal normal-case tracking-normal text-foreground shadow-md">
        <p className="font-medium">METHODOLOGY {ref.section}</p>
        <p className="mt-1 font-mono text-[11px] leading-4">{ref.formula}</p>
        <Link
          href={methodologyUrl(ref)}
          className="mt-2 inline-block underline underline-offset-2"
        >
          Read {ref.heading}
        </Link>
      </div>
    </details>
  );
}
