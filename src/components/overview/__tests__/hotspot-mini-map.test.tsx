/** Hotspot mini-map wiring: colours, tooltips, selection and load states (Leaflet faked). */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/dynamic", () => ({
  default: () =>
    function FakeMap(props: {
      colourOf: (c: string | null) => string;
      tooltipOf: (c: string) => string;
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
import { MAP } from "@/config";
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

function renderMap(state: Partial<AppState>, onSelect = vi.fn()) {
  const store = createAppStore(state);
  const loadBoundaries = vi.fn(async () => {});
  store.setState({ loadBoundaries });
  render(
    <AppStoreProvider store={store}>
      <HotspotMiniMap rows={ROWS} selected={null} onSelect={onSelect} />
    </AppStoreProvider>,
  );
  return { loadBoundaries, onSelect };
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

  it("colours hotspots Red, names every district (escaped) and only selects hotspots", async () => {
    const { onSelect } = renderMap({
      boundaries: SHAPES,
      boundariesLoad: { status: "ready" },
    });
    expect(screen.getByTestId("fills").textContent).toBe(
      `${MAP.colours.red} ${MAP.colours.notAnalysed}`,
    );
    expect(screen.getByTestId("tip-hot").textContent).toBe(
      "<strong>Hot &lt;one&gt;</strong><br>Group hotspot · score 81.4",
    );
    expect(screen.getByTestId("tip-other").textContent).toBe(
      "<strong>Calm</strong><br>Not a group hotspot",
    );
    expect(
      screen.getByText(/with the 1 group hotspot districts in red/),
    ).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByText("click other"));
      fireEvent.click(screen.getByText("click hotspot"));
    });
    expect(onSelect.mock.calls).toEqual([["101"]]);
    expect(screen.getByText(MAP.attribution[0])).toBeInTheDocument();
  });
});
