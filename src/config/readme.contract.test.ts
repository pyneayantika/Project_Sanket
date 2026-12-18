// @vitest-environment node
/**
 * README contract (ROADMAP 4.7, ADR-074; RULES §5, §7, §10): the README carries the exact
 * disclaimer, credits every data source the app credits, links only screenshots that exist,
 * and never claims "compliant" or "validated".
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA_ATTRIBUTION, DISCLAIMER } from "@/config";

const root = path.resolve(import.meta.dirname, "../..");
const readme = readFileSync(path.join(root, "README.md"), "utf8");

describe("README", () => {
  it("carries the RULES §7 disclaimer word for word", () => {
    expect(readme).toContain(DISCLAIMER);
  });

  it("credits every data source the footer credits", () => {
    for (const source of DATA_ATTRIBUTION) expect(readme).toContain(source);
  });

  it("links only images that are in the repository", () => {
    const images = [...readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(
      (m) => m[1],
    );
    expect(images.length).toBeGreaterThanOrEqual(6);
    for (const image of images)
      expect(existsSync(path.join(root, image)), image).toBe(true);
  });

  it('never says "compliant" or "validated" (except "not validated")', () => {
    expect(readme).not.toMatch(/\bcomplian(t|ce)\b/i);
    expect(readme.replaceAll("not validated", "")).not.toMatch(
      /\bvalidated\b/i,
    );
  });
});
