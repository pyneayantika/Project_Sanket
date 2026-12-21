/** Group Overview (PRD M4, ROADMAP 3.3). The Leaflet mini-map itself is checked in a browser. */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/dynamic", () => ({
  default: () =>
    function FakeMiniMap(props: {
      rows: { code: string }[];
      onSelect: (c: string) => void;
    }) {
      return (
        <button type="button" onClick={() => props.onSelect("101")}>
          mini-map with {props.rows.length} hotspots
        </button>
      );
    },
}));

import { EntityBandChart } from "@/components/charts/entity-band-chart";
import { GroupOverview } from "@/components/overview/group-overview";
import { HotspotTable } from "@/components/tables/hotspot-table";
import { ILLUSTRATIVE_CLAIMS_LABEL, RUPEES_PER_CRORE } from "@/config";
import { runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import type { EngineOutput } from "@/engine";
import { entityBandBars, hotspotRows } from "@/lib/overview";
import { createAppStore, type AppState } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

const cr = RUPEES_PER_CRORE;
const HOT = {
  ...districtHazard("101", { heat: 95, rain: 95, cyclone: 95 }),
  district_name: "Hotland",
  state_name: "Coast State",
};
const MILD = districtHazard("202", { heat: 10, rain: 10, cyclone: 0 });
const HAZARD = [HOT, MILD];

function run(mode: "chronic" | "event" = "chronic"): EngineOutput {
  return runEngine({
    hazard: HAZARD,
    loans: [
      loan({ ead_inr: 10 * cr }),
      loan({
        loan_id: "L2",
        entity: "HFC",
        segment: "HFC_HOME",
        district_code: "202",
        ead_inr: 20 * cr,
        lgd_base: 0.25,
        secured: true,
      }),
      loan({ loan_id: "L3", district_code: "999", ead_inr: 1 * cr }),
    ],
    policies: [policy({ sum_insured_inr: 5 * cr })],
    context:
      mode === "event"
        ? {
            mode,
            horizon: "baseline",
            scenario: "delayed",
            event: { peril: "rain", intensity: 80, footprint: ["101"] },
          }
        : { mode, horizon: "baseline", scenario: "delayed" },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" },
  });
}

function renderOverview(state: Partial<AppState>) {
  const store = createAppStore({
    load: { status: "ready" },
    hazard: HAZARD,
    ...state,
  });
  render(
    <AppStoreProvider store={store}>
      <GroupOverview />
    </AppStoreProvider>,
  );
  return store;
}

describe("GroupOverview", () => {
  it("shows a waiting message until the first results arrive", () => {
    renderOverview({ results: { status: "idle" } });
    expect(screen.getByText("Scoring the portfolio…")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Group hotspots/ }),
    ).not.toBeInTheDocument();
  });

  it("leads with where the Red exposure sits, and lists the highest scores (ADR-083)", () => {
    const output = run();
    renderOverview({ results: { status: "ready", output } });
    const red = output.group.exposureByBand.red;
    expect(red).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /sits in Red districts\.$/,
    );
    expect(
      screen.getByText(/Hotland is the largest group hotspot/),
    ).toBeInTheDocument();
    const top = screen
      .getByRole("heading", {
        name: "Highest group climate risk scores",
      })
      .closest("section")!;
    const items = within(top).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent(/Hotland, Coast State/);
    expect(within(top).getByRole("link", { name: "Open map" })).toHaveAttribute(
      "href",
      "/map",
    );
  });

  it("keeps a neutral headline while scoring", () => {
    renderOverview({});
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Correlated climate exposure across the group",
    );
  });

  it("shows the four KPIs from the engine output, with the illustrative label", () => {
    const output = run();
    renderOverview({ results: { status: "ready", output } });
    const kpis = screen.getByRole("heading", {
      name: "Headline figures",
    }).parentElement!;
    expect(within(kpis).getByText("Group exposure")).toBeInTheDocument();
    expect(within(kpis).getByText("₹35.00 cr")).toBeInTheDocument();
    expect(
      within(kpis).getByText("Lending EAD ₹30.00 cr · Insurance SI ₹5.00 cr"),
    ).toBeInTheDocument();
    expect(
      within(kpis).getByText(output.group.ewcrs!.toFixed(1)),
    ).toBeInTheDocument();
    expect(
      within(kpis).getByText(
        `${(output.group.concentration.ci10 * 100).toFixed(1)}%`,
      ),
    ).toBeInTheDocument();
    expect(
      within(kpis).getByText("Climate loss (ΔECL + AAL)"),
    ).toBeInTheDocument();
    expect(kpis.textContent).toContain(ILLUSTRATIVE_CLAIMS_LABEL);
    // The row in district 999 has no hazard data and is reported, not counted.
    expect(
      screen.getByText(
        /1 rows \(₹1\.00 cr\) are in districts without hazard data/,
      ),
    ).toBeInTheDocument();
  });

  it("labels the loss with event claims in event mode and notes scores stay chronic", () => {
    renderOverview({ results: { status: "ready", output: run("event") } });
    expect(
      screen.getByText("Climate loss (ΔECL + event claims)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Event mode: the loss is the event/),
    ).toBeInTheDocument();
  });

  it("lists the hotspot and links the table and the mini-map selection", async () => {
    renderOverview({ results: { status: "ready", output: run() } });
    expect(
      screen.getByRole("heading", { name: "Group hotspots (1)" }),
    ).toBeInTheDocument();
    const table = screen.getByRole("table", { name: /Group hotspots/ });
    const row = within(table).getByRole("row", { name: /Hotland/ });
    expect(row).toHaveAttribute("aria-selected", "false");
    await act(async () => {
      fireEvent.click(screen.getByText("mini-map with 1 hotspots"));
    });
    expect(row).toHaveAttribute("aria-selected", "true");
  });

  it("keeps the last figures, dimmed, while a new run is going", () => {
    const output = run();
    renderOverview({ results: { status: "running", previous: output } });
    expect(screen.getByText("₹35.00 cr")).toBeInTheDocument();
    expect(screen.getByText("Updating results…")).toBeInTheDocument();
  });

  it("offers the board summary from the Export page", () => {
    renderOverview({ results: { status: "ready", output: run() } });
    expect(screen.getByRole("link", { name: "Board summary" })).toHaveAttribute(
      "href",
      "/export",
    );
  });
});

describe("EntityBandChart", () => {
  it("draws a bar per entity with band shares in text and a table alternative", () => {
    const bars = entityBandBars(run());
    const { container } = render(<EntityBandChart bars={bars} />);
    // Once by the bar, once in the table.
    expect(screen.getAllByText("NBFC lending")).toHaveLength(2);
    expect(screen.getAllByText("Housing finance")).toHaveLength(2);
    expect(screen.getAllByText("Red 100.0%")).toHaveLength(2);
    expect(screen.getByText("Green 100.0%")).toBeInTheDocument();
    const reds = container.querySelectorAll('rect[data-part="red"]');
    expect(reds).toHaveLength(2);
    const table = screen.getByRole("table", { name: /Exposure by entity/ });
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(
      within(table).getByRole("rowheader", { name: "General insurance" }),
    ).toBeInTheDocument();
  });

  it("scales every bar to the largest entity", () => {
    const bars = entityBandBars(run());
    const { container } = render(<EntityBandChart bars={bars} />);
    const widths = [...container.querySelectorAll("rect")].map((r) =>
      Number(r.getAttribute("width")),
    );
    // NBFC 10 cr Red, HFC 20 cr Green (the largest), GI 5 cr Red.
    expect(widths).toEqual([500, 1000, 250]);
  });

  it("draws nothing for an entity with no exposure", () => {
    const bars = entityBandBars(run()).map((b) =>
      b.entity === "GI"
        ? {
            ...b,
            exposure: 0,
            parts: { red: 0, amber: 0, green: 0, noData: 0 },
          }
        : b,
    );
    render(<EntityBandChart bars={bars} />);
    expect(screen.getByText("No exposure")).toBeInTheDocument();
  });
});

describe("HotspotTable", () => {
  it("says so when there are no hotspots", () => {
    render(<HotspotTable rows={[]} selected={null} onSelect={() => {}} />);
    expect(screen.getByText(/No group hotspots/)).toBeInTheDocument();
  });

  it("shows score with its band name, exposure by entity and top-decile ticks", () => {
    const onSelect = vi.fn();
    const rows = hotspotRows(run().group.hotspots, HAZARD);
    render(<HotspotTable rows={rows} selected={null} onSelect={onSelect} />);
    const row = screen.getByRole("row", { name: /Hotland/ });
    expect(within(row).getByText("Red")).toBeInTheDocument();
    expect(within(row).getByText("Coast State")).toBeInTheDocument();
    expect(within(row).getAllByText("top 10%")).toHaveLength(2);
    expect(within(row).getByText("₹10.00 cr")).toBeInTheDocument();
    expect(within(row).getByText("₹15.00 cr")).toBeInTheDocument();
    fireEvent.click(within(row).getByRole("button"));
    expect(onSelect).toHaveBeenCalledWith("101");
  });
});
