/** Overview command map wiring: shading, tooltips, groups, pins and load states (Leaflet faked, ADR-087). */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/dynamic", () => ({
  default: () =>
    function FakeMap(props: {
      colourOf: (c: string | null) => string;
      opacityOf: (c: string | null) => number;
      tooltipOf: (c: string) => string;
      bubbles: { code: string; text: string; label?: string }[];
      onSelect: (c: string) => void;
      label: string;
    }) {
      return (
        <div>
          <p>{props.label}</p>
          <p data-testid="fills">
            {[props.colourOf("101"), props.colourOf("202")].join(" ")}
          </p>
          <p data-testid="tip-hot">{props.tooltipOf("101")}</p>
          <p data-testid="tip-other">{props.tooltipOf("202")}</p>
          <p data-testid="opacity">
            {[props.opacityOf("202"), props.opacityOf("303")].join(" ")}
          </p>
          {props.bubbles.map((b) => (
            <button
              key={b.code}
              type="button"
              onClick={() => props.onSelect(b.code)}
            >
              {`bubble ${b.code} ${b.text} ${b.label ?? ""}`.trim()}
            </button>
          ))}
          <button type="button" onClick={() => props.onSelect("101")}>
            click hotspot
          </button>
          <button type="button" onClick={() => props.onSelect("202")}>
            click other
          </button>
        </div>
      );
    },
}));

import { HotspotMiniMap } from "@/components/overview/hotspot-mini-map";
import { MAP, RUPEES_PER_CRORE } from "@/config";
import { exposureOpacity } from "@/lib/overview";
import type { DistrictShapes } from "@/data/loaders";
import type { HotspotRow } from "@/lib/overview";
import { createAppStore, type AppState } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

const shape = (code: string, name: string) => ({
  type: "Feature" as const,
  properties: {
    district_code: code,
    district_name: name,
    state_name: "S",
    state_code: null,
    on_lgd_master: true,
    in_analysis: true,
  },
  geometry: { type: "Polygon" as const, coordinates: [] },
});
const SHAPES = {
  type: "FeatureCollection",
  features: [shape("101", "Hot <one>"), shape("202", "Calm")],
} as unknown as DistrictShapes;

const ROWS: HotspotRow[] = [
  {
    code: "101",
    name: "Hot <one>",
    state: "S",
    score: 81.4,
    band: "red",
    exposure: 1,
    byEntity: [],
  },
];

const EXPOSURE = {
  byCode: new Map([
    ["101", 4 * RUPEES_PER_CRORE],
    ["202", RUPEES_PER_CRORE],
  ]),
  largest: 4 * RUPEES_PER_CRORE,
};
const HAZARD = [
  { district_code: "101", centroid: [85, 20] },
] as unknown as AppState["hazard"];

function renderMap(
  state: Partial<AppState>,
  props: { openState?: string | null } = {},
) {
  const onSelect = vi.fn();
  const onOpen = vi.fn();
  const store = createAppStore({ hazard: HAZARD, ...state });
  const loadBoundaries = vi.fn(async () => {});
  store.setState({ loadBoundaries });
  render(
    <AppStoreProvider store={store}>
      <HotspotMiniMap
        rows={ROWS}
        selected={null}
        onSelect={onSelect}
        onOpen={onOpen}
        openState={props.openState ?? null}
        moved={props.openState !== undefined}
        exposure={EXPOSURE}
      />
    </AppStoreProvider>,
  );
  return { loadBoundaries, onSelect, onOpen };
}

describe("HotspotMiniMap", () => {
  it("asks for the boundaries and waits for them", () => {
    const { loadBoundaries } = renderMap({});
    expect(loadBoundaries).toHaveBeenCalled();
    expect(screen.getByText("Loading the map…")).toBeInTheDocument();
  });

  it("explains a failed load and points to the table", () => {
    renderMap({
      boundariesLoad: {
        status: "error",
        error: { kind: "network", message: "offline" },
      },
    });
    expect(
      screen.getByText(/The map could not be drawn \(offline\)/),
    ).toBeInTheDocument();
  });

  it("shades by group exposure, colours only hotspots Red, names every district (escaped) and only selects hotspots", async () => {
    const { onSelect } = renderMap({
      boundaries: SHAPES,
      boundariesLoad: { status: "ready" },
    });
    const D = MAP.overviewDark;
    expect(screen.getByTestId("fills").textContent).toBe(
      `${D.hotspot} ${D.accent}`,
    );
    expect(screen.getByTestId("opacity").textContent).toBe(
      `${exposureOpacity(RUPEES_PER_CRORE, EXPOSURE.largest)} ${D.exposureOpacityMin}`,
    );
    expect(screen.getByTestId("tip-hot").textContent).toBe(
      "<strong>Hot &lt;one&gt;</strong><br>Group hotspot · score 81.4",
    );
    expect(screen.getByTestId("tip-other").textContent).toBe(
      "<strong>Calm</strong><br>₹1.00 cr group exposure",
    );
    expect(
      screen.getByText(/with the 1 group hotspot districts in red/),
    ).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByText("click other"));
      fireEvent.click(screen.getByText("click hotspot"));
    });
    expect(onSelect.mock.calls).toEqual([["101"]]);
    expect(
      screen.getByText(
        /Shading shows lending and insurance exposure together, not hazard/,
      ),
    ).toBeInTheDocument();
  });

  it("groups hotspots by state; choosing a group opens it", async () => {
    const { onOpen } = renderMap({
      boundaries: SHAPES,
      boundariesLoad: { status: "ready" },
    });
    expect(screen.queryByText("Show all India")).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByText("bubble state:S 1 S"));
    });
    expect(onOpen).toHaveBeenCalledWith("S");
  });

  it("shows numbered pins in an open state and a way back to all India", async () => {
    const { onOpen, onSelect } = renderMap(
      { boundaries: SHAPES, boundariesLoad: { status: "ready" } },
      { openState: "S" },
    );
    await act(async () => {
      fireEvent.click(screen.getByText("bubble 101 1"));
    });
    expect(onSelect).toHaveBeenCalledWith("101");
    fireEvent.click(screen.getByRole("button", { name: "Show all India" }));
    expect(onOpen).toHaveBeenCalledWith(null);
  });
});
