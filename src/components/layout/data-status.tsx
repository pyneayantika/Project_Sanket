"use client";
/** Blocking notice when the static data cannot be loaded or is from another version (ARCHITECTURE §5). */
import { useAppStore } from "@/store/provider";

export function DataStatus() {
  const load = useAppStore((s) => s.load);
  const results = useAppStore((s) => s.results);
  if (load.status === "error") {
    const version = load.error.kind === "version";
    return (
      <div
        role="alert"
        className="print:hidden border-b border-rag-red bg-muted px-6 py-3 text-sm lg:px-10"
      >
        <p className="font-medium">
          {version
            ? "The data files do not match this version of Sanket."
            : "The climate data could not be loaded."}
        </p>
        <p className="text-muted-foreground">
          {load.error.message}.{" "}
          {version
            ? "Results are not shown. Reload the page; if it persists, the deployment needs rebuilding."
            : "Results are not shown. Check your connection and reload the page."}
        </p>
      </div>
    );
  }
  if (results.status === "error") {
    return (
      <div
        role="alert"
        className="print:hidden border-b border-rag-amber bg-muted px-6 py-3 text-sm lg:px-10"
      >
        <p className="font-medium">Scoring failed.</p>
        <p className="text-muted-foreground">{results.error.message}</p>
      </div>
    );
  }
  return null;
}
