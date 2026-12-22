import { readFileSync } from "node:fs";
import path from "node:path";
import { MethodologyView } from "@/components/methodology/methodology-view";
import { parseMethodology } from "@/lib/methodology-doc";

/**
 * The methodology in the app (ADR-094), so trial users read it without the repository. The
 * document is read when the page is built: the page always matches docs/METHODOLOGY.md as
 * deployed, and nothing is fetched at run time.
 */
export default function MethodologyPage() {
  const source = readFileSync(
    path.join(process.cwd(), "docs", "METHODOLOGY.md"),
    "utf8",
  );
  return <MethodologyView blocks={parseMethodology(source)} />;
}
