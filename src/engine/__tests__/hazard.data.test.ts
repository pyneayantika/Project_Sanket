// @vitest-environment node
/**
 * The hazard layer on the committed hazard file (ROADMAP 2.2): every district gets a
 * composite score for every segment, horizon and scenario; only the approved exclusions
 * are partial (ADR-023).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HORIZONS, SCENARIOS, SEGMENTS } from "@/config";
import type { SegmentCode } from "@/config";
import { HazardScoresFileSchema } from "@/data/schemas";
import {
  allPerilsScore,
  compositeScore,
  districtPerilScores,
  indexHazard,
  segmentHazardWeights,
} from "@/engine/hazard";

const file = HazardScoresFileSchema.parse(
  JSON.parse(
    readFileSync(
      path.resolve(
        import.meta.dirname,
        "../../../public/data/hazard_scores.v0.1.json",
      ),
      "utf-8",
    ),
  ),
);
const segments = Object.keys(SEGMENTS) as SegmentCode[];

describe("hazard layer on public/data/hazard_scores", () => {
  it("scores every district for every segment, horizon and scenario", () => {
    const partial = new Set<string>();
    for (const d of file.districts) {
      for (const horizon of HORIZONS) {
        for (const scenario of SCENARIOS) {
          const scores = districtPerilScores(d, horizon, scenario);
          expect(allPerilsScore(scores).score).not.toBeNull();
          for (const segment of segments) {
            const r = compositeScore(scores, segmentHazardWeights(segment));
            expect(r.score).not.toBeNull();
            if (r.partial) partial.add(d.district_code);
          }
        }
      }
    }
    const flagged = file.districts
      .filter((d) => d.partial_hazard)
      .map((d) => d.district_code);
    expect([...partial].sort()).toEqual(flagged.sort());
    expect(flagged).toHaveLength(4);
  });

  it("indexes all 792 records without duplicates", () => {
    expect(indexHazard(file.districts).size).toBe(file.districts.length);
  });
});
