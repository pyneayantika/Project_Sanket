/** Hazard map components (PRD M1, ROADMAP 3.2). The Leaflet layer itself is checked in a browser. */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/dynamic", () => ({
  default: () =>
    function FakeMap(props: {
      shapes: { features: unknown[] };
      onSelect: (c: string) => void;
      bubbles?: { code: string; radius: number; tooltip: string }[];
    }) {
      return (
        <>
          <button type="button" onClick={() => props.onSelect("101")}>
            map with {props.shapes.features.length} shapes
          </button>
          <ul aria-label="Bubbles">
            {(props.bubbles ?? []).map((b) => (
              <li key={b.code}>{`${b.code} r${b.radius} ${b.tooltip}`}</li>
            ))}
          </ul>
        </>
      );
    },
}));

import { DistrictPanel } from "@/components/map/district-panel";
import { HazardMapView } from "@/components/map/hazard-map-view";
import { HazardTable } from "@/components/map/hazard-table";
import { MapLegend } from "@/components/map/map-legend";
import { PerilToggle } from "@/components/map/peril-toggle";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { districtView, districtViews } from "@/lib/hazard-map";
import { createAppStore } from "@/store/app-store";
import type { AppState } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

const HOT = districtHazard(
  "101",
  { heat: 75, rain: 50, cyclone: 0 },
  { heat: 90, rain: 60, cyclone: 0 },
);
const ISLAND = {
  ...districtHazard("553", { heat: 10, rain: null, cyclone: 45 }),
  district_name: "Island",
  excluded_perils: { rain: "No reliable rain data." },
};
const MILD = {
  ...districtHazard("202", { heat: 20, rain: 30, cyclone: 0 }),
  district_name: "Mild",
  state_name: "Other State",
};
const HAZARD = [HOT, ISLAND, MILD];

describe("MapLegend", () => {
  it("shows the three bands and a grey item per peril with no data", () => {
    render(<MapLegend missing={["rain"]} />);
    const list = screen.getByRole("list", { name: "Map legend" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "Green: below 40",
      "Amber: 40–70",
      "Red: above 70",
      "No reliable rain data",
    ]);
  });
});

describe("PerilToggle", () => {
  it("offers all four views and reports the choice", () => {
    const onChange = vi.fn();
    render(<PerilToggle value="all" onChange={onChange} />);
    expect(
      screen.getByRole("radio", { name: "All perils (max)" }),
    ).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Cyclone" }));
    expect(onChange).toHaveBeenCalledWith("cyclone");
  });
});

describe("HazardTable", () => {
  const views = districtViews(HAZARD, "baseline", "delayed", "rain");

  it("lists every district, highest first, with the no-data label instead of a number", () => {
    render(<HazardTable views={views} peril="rain" onSelect={() => {}} />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(
      rows.map((r) => within(r).getAllByRole("rowheader")[0]!.textContent),
    ).toEqual(["District 101", "Mild", "Island"]);
    // Single-peril view: the peril column is the score (no duplicate column).
    expect(within(rows[2]!).getAllByText("No reliable rain data")).toHaveLength(
      1,
    );
    expect(
      screen.getAllByRole("columnheader").map((h) => h.textContent),
    ).toEqual([
      "District",
      "State",
      "Band",
      "Heat",
      "Rain",
      "Cyclone",
      "Confidence",
    ]);
    expect(within(rows[2]!).getByText("No data")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("Amber")).toBeInTheDocument();
  });

  it("adds a GI sum insured column only when SI is given", () => {
    render(
      <HazardTable
        views={views}
        peril="rain"
        onSelect={() => {}}
        giSi={new Map([["202", 2.5e8]])}
      />,
    );
    expect(screen.getAllByRole("columnheader").at(-1)!.textContent).toBe(
      "GI sum insured",
    );
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[1]!).getByText("₹25.00 cr")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("₹0.00 cr")).toBeInTheDocument();
  });

  it("filters by district or state and selects on click", () => {
    const onSelect = vi.fn();
    render(<HazardTable views={views} peril="rain" onSelect={onSelect} />);
    fireEvent.change(screen.getByLabelText("Find a district or state"), {
      target: { value: "other" },
    });
    expect(screen.getByText("1 districts")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mild" }));
    expect(onSelect).toHaveBeenCalledWith("202");
  });
});

describe("DistrictPanel", () => {
  it("shows scores, the no-data label, exposure by entity and top segments", () => {
    render(
      <DistrictPanel
        view={districtView(ISLAND, "baseline", "delayed", "all")}
        exposure={{
          total: 3e7,
          byEntity: { NBFC: 1e7, GI: 2e7 },
          segments: [
            { segment: "GI_PROPERTY", exposure: 2e7 },
            { segment: "NBFC_MSME", exposure: 1e7 },
          ],
        }}
        groupScore={41.25}
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole("heading", { name: "Island" })).toBeInTheDocument();
    expect(screen.getByText("No reliable rain data")).toBeInTheDocument();
    // NBFC total and the MSME segment line.
    expect(screen.getAllByText("₹1.00 cr")).toHaveLength(2);
    expect(screen.getByText("₹0.00 cr")).toBeInTheDocument(); // HFC
    expect(screen.getByText("₹3.00 cr")).toBeInTheDocument();
    expect(screen.getByText("41.3 (exposure-weighted)")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Property");
  });

  it("says when the group has no exposure there", () => {
    const onClose = vi.fn();
    render(
      <DistrictPanel
        view={districtView(MILD, "baseline", "delayed", "all")}
        exposure={undefined}
        groupScore={undefined}
        onClose={onClose}
      />,
    );
    expect(
      screen.getByText("The group has no exposure in this district."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Group score")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("HazardMapView", () => {
  const SHAPES = {
    type: "FeatureCollection" as const,
    features: [HOT, ISLAND, MILD].map((d) => ({
      type: "Feature" as const,
      properties: {
        district_code: d.district_code,
        district_name: d.district_name,
        state_name: d.state_name,
        state_code: "1",
        on_lgd_master: true,
        in_analysis: true,
      },
      geometry: { type: "Polygon" as const, coordinates: [] },
    })),
  };

  function setup(over: Partial<AppState> = {}) {
    const store = createAppStore({
      load: { status: "ready" },
      hazard: HAZARD,
      demo: {
        loans: [loan({ district_code: "101", ead_inr: 5e7 })],
        policies: [policy({ district_code: "101", sum_insured_inr: 1e7 })],
      },
      boundaries: SHAPES,
      boundariesLoad: { status: "ready" },
      ...over,
    });
    // No real fetch in tests; the error case must stay an error.
    store.setState({ loadBoundaries: vi.fn(async () => {}) });
    const wrap = ({ children }: { children: ReactNode }) => (
      <AppStoreProvider store={store}>{children}</AppStoreProvider>
    );
    render(<HazardMapView />, { wrapper: wrap });
    return store;
  }

  it("draws the map, follows the header horizon, and opens the panel on a click", async () => {
    const store = setup();
    expect(
      screen.getByRole("button", { name: "map with 3 shapes" }),
    ).toBeInTheDocument();
    const firstScore = () =>
      within(screen.getAllByRole("row")[1]!).getAllByRole("cell")[1]!
        .textContent;
    expect(firstScore()).toBe("75.0");
    await act(async () => store.getState().setHorizon("2050"));
    expect(firstScore()).toBe("90.0");
    expect(screen.getByText(/2050, delayed scenario/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "map with 3 shapes" }));
    expect(
      screen.getByRole("heading", { name: "District 101" }),
    ).toBeInTheDocument();
    expect(screen.getByText("₹6.00 cr")).toBeInTheDocument();
  });

  it("shows the attribution and the grey legend item only for the Rain view", () => {
    setup();
    expect(screen.getByText(/LGD \/ Bharatmaps/)).toBeInTheDocument();
    expect(screen.getByText(/NOAA IBTrACS/)).toBeInTheDocument();
    const legend = () => screen.getByRole("list", { name: "Map legend" });
    expect(within(legend()).queryByText("No reliable rain data")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Rain" }));
    expect(
      within(legend()).getByText("No reliable rain data"),
    ).toBeInTheDocument();
  });

  it("draws GI sum-insured bubbles only when the box is ticked, and lists SI in the table", () => {
    setup();
    const bubbles = () =>
      within(screen.getByRole("list", { name: "Bubbles" })).queryAllByRole(
        "listitem",
      );
    const box = screen.getByRole("checkbox", { name: /Show GI sum insured/ });
    expect(box).not.toBeChecked();
    expect(bubbles()).toHaveLength(0);
    expect(
      screen.getByRole("columnheader", { name: "GI sum insured" }),
    ).toBeInTheDocument();
    fireEvent.click(box);
    expect(bubbles().map((b) => b.textContent)).toEqual([
      "101 r18 District 101<br>GI sum insured ₹1.00 cr",
    ]);
    fireEvent.click(box);
    expect(bubbles()).toHaveLength(0);
  });

  it("hides the bubble box when the portfolio has no GI policies", () => {
    setup({
      demo: {
        loans: [loan({ district_code: "101", ead_inr: 5e7 })],
        policies: [],
      },
    });
    expect(
      screen.queryByRole("checkbox", { name: /Show GI sum insured/ }),
    ).toBeNull();
    expect(
      screen.queryByRole("columnheader", { name: "GI sum insured" }),
    ).toBeNull();
  });

  it("counts districts that have no boundary of their own", () => {
    setup({ boundaries: { ...SHAPES, features: SHAPES.features.slice(0, 2) } });
    expect(
      screen.getByText(/1 districts have no boundary of their own/),
    ).toBeInTheDocument();
  });

  it("falls back to the table when the boundaries fail to load", () => {
    setup({
      boundaries: null,
      boundariesLoad: {
        status: "error",
        error: { kind: "network", message: "HTTP 404" },
      },
    });
    expect(
      screen.getByText(/The map could not be drawn \(HTTP 404\)/),
    ).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("asks the store for the boundaries when they are not loaded", () => {
    const store = createAppStore({ load: { status: "ready" }, hazard: HAZARD });
    const loadBoundaries = vi.fn(async () => {});
    store.setState({ loadBoundaries });
    render(
      <AppStoreProvider store={store}>
        <HazardMapView />
      </AppStoreProvider>,
    );
    expect(loadBoundaries).toHaveBeenCalled();
    expect(screen.getAllByText("Loading the map…").length).toBeGreaterThan(0);
  });
});
