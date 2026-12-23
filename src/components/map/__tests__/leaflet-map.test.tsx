/** LeafletMap with the real Leaflet in jsdom: styling, selection, tooltip text, clicks. */
import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MAP } from "@/config";
import { LeafletMap } from "@/components/map/leaflet-map";
import type { DistrictShapes } from "@/data/loaders";
import { districtHazard } from "@/engine/__tests__/fixtures";
import { districtViews } from "@/lib/hazard-map";

const square = (x: number, y: number) => [
  [
    [x, y],
    [x + 1, y],
    [x + 1, y + 1],
    [x, y + 1],
    [x, y],
  ],
];
const feature = (code: string | null, x: number) => ({
  type: "Feature" as const,
  properties: {
    district_code: code,
    district_name: `D${code}`,
    state_name: "S",
    state_code: null,
    on_lgd_master: code !== null,
    in_analysis: code !== null,
  },
  geometry: { type: "Polygon" as const, coordinates: square(x, 20) },
});
const SHAPES: DistrictShapes = {
  type: "FeatureCollection",
  features: [feature("101", 75), feature("202", 77), feature(null, 79)],
};
const HAZARD = [
  districtHazard("101", { heat: 80, rain: 10, cyclone: 0 }),
  districtHazard("202", { heat: 20, rain: null, cyclone: 0 }),
];

const fills = (c: HTMLElement) =>
  [...c.querySelectorAll("path.leaflet-interactive")].map((p) =>
    p.getAttribute("fill"),
  );

describe("LeafletMap", () => {
  it("draws one path per shape, coloured by band, grey for no data, pale for outline only", async () => {
    const views = districtViews(HAZARD, "baseline", "delayed", "rain");
    const { container, rerender, unmount } = render(
      <LeafletMap
        shapes={SHAPES}
        views={views}
        selected={null}
        onSelect={() => {}}
      />,
    );
    expect(fills(container)).toEqual([
      MAP.colours.green,
      MAP.colours.noData,
      MAP.colours.notAnalysed,
    ]);
    const heat = districtViews(HAZARD, "baseline", "delayed", "heat");
    await act(async () =>
      rerender(
        <LeafletMap
          shapes={SHAPES}
          views={heat}
          selected="101"
          onSelect={() => {}}
        />,
      ),
    );
    expect(fills(container)).toEqual([
      MAP.colours.red,
      MAP.colours.green,
      MAP.colours.notAnalysed,
    ]);
    const first = container.querySelector("path.leaflet-interactive")!;
    expect(first.getAttribute("stroke")).toBe(MAP.colours.selected);
    unmount();
  });

  it("dark tone: same band colours, stronger fill for a higher score, dark lines", () => {
    const views = districtViews(HAZARD, "baseline", "delayed", "heat");
    const { container } = render(
      <LeafletMap
        shapes={SHAPES}
        views={views}
        selected="101"
        onSelect={() => {}}
        tone="dark"
      />,
    );
    expect(fills(container)).toEqual([
      MAP.colours.red,
      MAP.colours.green,
      MAP.darkColours.notAnalysed,
    ]);
    const paths = [...container.querySelectorAll("path.leaflet-interactive")];
    expect(paths[0]!.getAttribute("stroke")).toBe(MAP.darkColours.selected);
    expect(paths[1]!.getAttribute("stroke")).toBe(MAP.darkColours.outline);
    expect(Number(paths[0]!.getAttribute("fill-opacity"))).toBeCloseTo(0.8);
    expect(Number(paths[1]!.getAttribute("fill-opacity"))).toBeCloseTo(0.85);
  });

  it("reports the clicked district, ignoring outline-only shapes", async () => {
    const onSelect = vi.fn();
    const views = districtViews(HAZARD, "baseline", "delayed", "all");
    const { container } = render(
      <LeafletMap
        shapes={SHAPES}
        views={views}
        selected={null}
        onSelect={onSelect}
      />,
    );
    const paths = container.querySelectorAll("path.leaflet-interactive");
    paths[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    paths[2]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelect.mock.calls).toEqual([["202"]]);
  });

  it("draws a ripple where a district is clicked, then removes it (ADR-095)", async () => {
    vi.useFakeTimers();
    try {
      const views = districtViews(HAZARD, "baseline", "delayed", "all");
      const { container } = render(
        <LeafletMap
          shapes={SHAPES}
          views={views}
          selected={null}
          onSelect={() => {}}
        />,
      );
      const path = container.querySelector("path.leaflet-interactive")!;
      path.dispatchEvent(
        new MouseEvent("click", { bubbles: true, clientX: 40, clientY: 30 }),
      );
      const ripple = container.querySelector<HTMLElement>(".sanket-ripple");
      expect(ripple).not.toBeNull();
      expect(ripple!.getAttribute("aria-hidden")).toBe("true");
      expect(ripple!.style.getPropertyValue("--ripple-size")).toBe(
        `${MAP.ripple.sizePx}px`,
      );
      act(() => {
        vi.advanceTimersByTime(
          MAP.ripple.durationMs + MAP.ripple.delayMs + 100,
        );
      });
      expect(container.querySelector(".sanket-ripple")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("draws no ripple when the user asks for reduced motion", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("reduce"),
    })) as unknown as typeof window.matchMedia;
    try {
      const onSelect = vi.fn();
      const views = districtViews(HAZARD, "baseline", "delayed", "all");
      const { container } = render(
        <LeafletMap
          shapes={SHAPES}
          views={views}
          selected={null}
          onSelect={onSelect}
        />,
      );
      container
        .querySelector("path.leaflet-interactive")!
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(onSelect).toHaveBeenCalledWith("101");
      expect(container.querySelector(".sanket-ripple")).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });

  it("shows the escaped tooltip on hover", async () => {
    const views = districtViews(HAZARD, "baseline", "delayed", "all");
    const { container } = render(
      <LeafletMap
        shapes={SHAPES}
        views={views}
        selected={null}
        onSelect={() => {}}
      />,
    );
    const path = container.querySelector("path.leaflet-interactive")!;
    path.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    const tip = document.querySelector(".leaflet-tooltip");
    expect(tip?.innerHTML).toContain(
      "<strong>District 101, Test State</strong>",
    );
    expect(tip?.textContent).toContain("Heat: 80 (1 days/year, baseline)");
  });

  it("uses a custom fill, tooltip, height and label when given (mini-map)", () => {
    const views = districtViews(HAZARD, "baseline", "delayed", "all");
    const { container, getByRole } = render(
      <LeafletMap
        shapes={SHAPES}
        views={views}
        selected={null}
        onSelect={() => {}}
        colourOf={(code) => (code === "202" ? "#123456" : "#abcdef")}
        tooltipOf={(code) => `Custom ${code}`}
        heightClass="h-[300px]"
        label="Hotspot map"
      />,
    );
    expect(fills(container)).toEqual(["#abcdef", "#123456", "#abcdef"]);
    const box = getByRole("region", { name: "Hotspot map" });
    expect(box.className).toContain("h-[300px]");
    const path = container.querySelectorAll("path.leaflet-interactive")[1]!;
    path.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(
      [...document.querySelectorAll(".leaflet-tooltip")].some(
        (t) => t.textContent === "Custom 202",
      ),
    ).toBe(true);
  });

  it("draws bubbles over the fills, replaces them on change, and selects on click", async () => {
    const views = districtViews(HAZARD, "baseline", "delayed", "all");
    const onSelect = vi.fn();
    const one = [
      {
        code: "202",
        latLng: [20.5, 77.5] as [number, number],
        radius: 12,
        tooltip: "SI 202",
      },
    ];
    const { container, rerender } = render(
      <LeafletMap
        shapes={SHAPES}
        views={views}
        selected={null}
        onSelect={onSelect}
        bubbles={one}
      />,
    );
    const circles = () => container.querySelectorAll("path.sanket-bubble");
    expect(circles()).toHaveLength(1);
    expect(circles()[0]!.getAttribute("stroke")).toBe(MAP.colours.bubble);
    circles()[0]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith("202");
    circles()[0]!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(
      [...document.querySelectorAll(".leaflet-tooltip")].some(
        (t) => t.textContent === "SI 202",
      ),
    ).toBe(true);
    // Three district paths underneath plus the one circle on top.
    expect(fills(container)).toHaveLength(4);
    await act(async () =>
      rerender(
        <LeafletMap
          shapes={SHAPES}
          views={views}
          selected={null}
          onSelect={onSelect}
          bubbles={[]}
        />,
      ),
    );
    expect(circles()).toHaveLength(0);
  });
});
