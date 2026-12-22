/** Event Simulator map helpers (ADR-085): loss circles, arcs and the event pill. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAP } from "@/config";
import type { LossRow } from "@/lib/event-results";
import { arcPoints, eventArcs, eventPill, lossNodes } from "@/lib/event-stage";

const row = (key: string, loss: number): LossRow => ({
  key,
  label: `D${key}, S`,
  exposure: loss * 10,
  deltaEcl: loss / 2,
  claims: loss / 2,
  loss,
  share: null,
});

const rows = Array.from({ length: 14 }, (_, i) =>
  row(String(100 + i), 140 - i * 10),
);
const centroids = new Map(
  rows.map((r, i) => [r.key, [20 + i * 0.1, 85 + i * 0.1] as [number, number]]),
);

describe("lossNodes", () => {
  it("keeps the ten largest losses, sized by √loss, with plain names", () => {
    const nodes = lossNodes(rows, centroids, "100");
    expect(nodes).toHaveLength(MAP.eventDark.nodeCount);
    expect(nodes[0]).toMatchObject({
      code: "100",
      label: "D100",
      selected: true,
    });
    expect(nodes[0]!.diameter).toBe(
      MAP.eventDark.nodeMinDiameter + MAP.eventDark.nodeDiameterSpan,
    );
    const quarter = lossNodes(
      [row("1", 100), row("2", 25)],
      new Map([
        ["1", [0, 0]],
        ["2", [1, 1]],
      ]),
      null,
    );
    expect(quarter[1]!.diameter).toBe(
      MAP.eventDark.nodeMinDiameter + MAP.eventDark.nodeDiameterSpan / 2,
    );
  });

  it("adds the selected district when it is outside the ten", () => {
    const nodes = lossNodes(rows, centroids, "113");
    expect(nodes).toHaveLength(MAP.eventDark.nodeCount + 1);
    expect(nodes.at(-1)).toMatchObject({ code: "113", selected: true });
  });

  it("skips rows without a place or a loss, and returns none without losses", () => {
    const nodes = lossNodes(
      [row("100", 50), row("999", 40), row("101", 0)],
      centroids,
      null,
    );
    expect(nodes.map((n) => n.code)).toEqual(["100"]);
    expect(lossNodes([row("100", 0)], centroids, null)).toEqual([]);
  });
});

describe("arcs", () => {
  it("start and end at the two districts and bow off the straight line", () => {
    const pts = arcPoints([20, 80], [20, 90]);
    expect(pts).toHaveLength(MAP.eventDark.arcSteps + 1);
    expect(pts[0]).toEqual([20, 80]);
    expect(pts.at(-1)).toEqual([20, 90]);
    expect(pts[MAP.eventDark.arcSteps / 2]![0]).toBeGreaterThan(20);
  });

  it("every point stays within the box around the ends and the control point", () => {
    const coord = fc.tuple(
      fc.double({ min: 6, max: 37, noNaN: true }),
      fc.double({ min: 68, max: 97, noNaN: true }),
    );
    fc.assert(
      fc.property(coord, coord, (a, b) => {
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        for (const [lat, lng] of arcPoints(a, b)) {
          expect(Math.abs(lat - (a[0] + b[0]) / 2)).toBeLessThanOrEqual(
            d + 1e-9,
          );
          expect(Math.abs(lng - (a[1] + b[1]) / 2)).toBeLessThanOrEqual(
            d + 1e-9,
          );
        }
      }),
    );
  });

  it("join the selected node to each other node, and none without a selection", () => {
    const nodes = lossNodes(rows, centroids, "102");
    expect(eventArcs(nodes)).toHaveLength(nodes.length - 1);
    expect(eventArcs(lossNodes(rows, centroids, null))).toEqual([]);
  });
});

describe("eventPill", () => {
  it("names the peril, the intensity and the district count", () => {
    expect(eventPill("cyclone", 85, 7)).toBe("Cyclone 85/100 · 7 districts");
    expect(eventPill("rain", 60, 1)).toBe("Rain 60/100 · 1 district");
  });
});
