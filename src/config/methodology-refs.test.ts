import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  headingAnchor,
  METHODOLOGY_DOC_URL,
  METHODOLOGY_REFS,
  methodologyUrl,
} from "@/config/methodology-refs";

const headings = readFileSync(
  join(process.cwd(), "docs/METHODOLOGY.md"),
  "utf8",
)
  .split(/\r?\n/)
  .filter((l) => /^#{2,3} /.test(l))
  .map((l) => l.replace(/^#{2,3} /, ""));

describe("METHODOLOGY_REFS", () => {
  it("points every info icon at a heading that exists in METHODOLOGY.md", () => {
    for (const ref of Object.values(METHODOLOGY_REFS)) {
      expect(headings).toContain(ref.heading);
      expect(ref.section).toMatch(/^§\d/);
      expect(ref.heading.startsWith(ref.section.slice(1).split(",")[0]!)).toBe(
        true,
      );
    }
  });

  it("builds GitHub anchors", () => {
    expect(headingAnchor("6.3 Expected credit loss")).toBe(
      "63-expected-credit-loss",
    );
    expect(
      headingAnchor("3.4 Composite hazard score (per district, for a segment)"),
    ).toBe("34-composite-hazard-score-per-district-for-a-segment");
    expect(headingAnchor("5. Layer 2: Exposure")).toBe("5-layer-2-exposure");
    expect(methodologyUrl(METHODOLOGY_REFS.ecl)).toBe(
      `${METHODOLOGY_DOC_URL}#63-expected-credit-loss`,
    );
  });
});
