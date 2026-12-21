// @vitest-environment node
/**
 * ADR-084 (PO): the methodology is documented in the repo and stamped on exported files, not
 * shown on the app's screens. Reads the source of every screen and the wording in config.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "../..");
/** Exported pages keep the version line, so a file that leaves the app can be traced. */
const EXPORTS = [
  "components/export/board-summary.tsx",
  "components/backtest/backtest-slide.tsx",
  "components/backtest/index.ts",
];
const MENTION =
  /METHODOLOGY(\.md)?[ )]*(§|\d|A-\d)|Methodology (v\d|\{|\$\{)|METHODOLOGY\.md/;

const files = (dir: string): string[] =>
  readdirSync(path.join(SRC, dir), { withFileTypes: true }).flatMap((e) => {
    const f = `${dir}/${e.name}`;
    if (e.isDirectory()) return e.name === "__tests__" ? [] : files(f);
    return /\.tsx?$/.test(f) && !/\.test\./.test(f) ? [f] : [];
  });

it("no screen or config wording points at the methodology document", () => {
  const hits = [...files("components"), ...files("app"), ...files("config")]
    .filter((f) => !EXPORTS.includes(f))
    .filter((f) => {
      const code = readFileSync(path.join(SRC, f), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|\s)\/\/.*$/gm, "");
      return MENTION.test(code.replace(/https?:\S+/g, ""));
    });
  expect(hits).toEqual([]);
});
