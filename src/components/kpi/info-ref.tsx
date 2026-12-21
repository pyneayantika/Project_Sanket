/**
 * "How is this calculated" (PRD M3, RULES §1.5): the name and formula in plain view. The section
 * number and the document stay in the repo, not on screen (ADR-084). A <details> element, so
 * it works by keyboard without script.
 */
import { METHODOLOGY_REFS } from "@/config";
import type { MethodologyRefKey } from "@/config";

export function InfoRef({ refKey }: { refKey: MethodologyRefKey }) {
  const ref = METHODOLOGY_REFS[refKey];
  const name = ref.heading
    .replace(/^[\d.]+\s*/, "")
    .replace(/\s*\(M\d+\w*\)$/, "");
  return (
    <details className="relative inline-block align-middle">
      <summary
        className="inline-flex size-4 cursor-pointer list-none items-center justify-center rounded-full border border-border text-[10px] leading-none text-muted-foreground [&::-webkit-details-marker]:hidden"
        aria-label={`How this is calculated: ${name}`}
        title="How this is calculated"
      >
        i
      </summary>
      <div className="absolute left-0 z-20 mt-1 w-72 rounded-xl border border-border bg-popover p-3 text-xs font-normal normal-case tracking-normal text-foreground shadow-md">
        <p className="font-medium">{name}</p>
        <p className="mt-1 font-mono text-[11px] leading-4">{ref.formula}</p>
      </div>
    </details>
  );
}
