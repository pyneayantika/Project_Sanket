/** Lending scorecards (PRD M3, ROADMAP 3.4). */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InfoRef } from "@/components/kpi/info-ref";
import { EntityScorecards } from "@/components/scorecard/entity-scorecards";
import { SegmentTable } from "@/components/scorecard/segment-table";
import { TopDistrictsTable } from "@/components/scorecard/top-districts-table";
import { METHODOLOGY_DOC_URL, RUPEES_PER_CRORE } from "@/config";
import { runEngine, type EngineInput, type EngineOutput } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { segmentRows, topDistrictsByDeltaEcl } from "@/lib/scorecard";
import { createAppStore, type AppState } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

const cr = RUPEES_PER_CRORE;
const ISLAND = {
  ...districtHazard("553", { heat: 40, rain: null, cyclone: 90 }),
  district_name: "Island",
  state_name: "Islands",
  excluded_perils: { rain: "No reliable rain data." },
};
const HOT = {
  ...districtHazard("101", { heat: 80, rain: 90, cyclone: 60 }),
  district_name: "Hotland",
};
const HAZARD = [
  HOT,
  districtHazard("102", { heat: 20, rain: 30, cyclone: 0 }),
  ISLAND,
];

function run(mode: "chronic" | "event" = "chronic"): EngineOutput {
  return runEngine({
    hazard: HAZARD,
    loans: [
      loan({ ead_inr: 10 * cr, pd_base: 0.04 }),
      loan({ loan_id: "L2", district_code: "102", ead_inr: 30 * cr }),
      loan({ loan_id: "L3", district_code: "553", ead_inr: 5 * cr }),
      loan({
        loan_id: "L4",
        segment: "NBFC_2W",
        ead_inr: 2 * cr,
        pd_base: 0.03,
        lgd_base: 0.5,
        secured: true,
      }),
      loan({
        loan_id: "H1",
        entity: "HFC",
        segment: "HFC_HOME",
        ead_inr: 50 * cr,
        pd_base: 0.01,
        lgd_base: 0.25,
        secured: true,
      }),
    ],
    policies: [policy()],
    context:
      mode === "event"
        ? {
            mode,
            horizon: "baseline",
            scenario: "delayed",
            event: { peril: "cyclone", intensity: 85, footprint: ["101"] },
          }
        : { mode, horizon: "baseline", scenario: "delayed" },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" },
  });
}

function renderPage(state: Partial<AppState>) {
  const store = createAppStore({
    load: { status: "ready" },
    hazard: HAZARD,
    ...state,
  });
  render(
    <AppStoreProvider store={store}>
      <EntityScorecards />
    </AppStoreProvider>,
  );
}

describe("InfoRef", () => {
  it("names the section, shows the formula and links to it on GitHub", () => {
    render(<InfoRef refKey="ecl" />);
    const summary = screen.getByLabelText(
      "How this is calculated: METHODOLOGY §6.3",
    );
    fireEvent.click(summary);
    expect(
      screen.getByText(/ECL_base = PD_base × LGD_base × EAD/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      `${METHODOLOGY_DOC_URL}#63-expected-credit-loss`,
    );
  });
});

describe("EntityScorecards", () => {
  it("waits for results", () => {
    renderPage({ results: { status: "idle" } });
    expect(screen.getByText("Scoring the portfolio…")).toBeInTheDocument();
  });

  it("does not dim the waiting message during the first run (contrast, 4.6)", () => {
    renderPage({ results: { status: "running", previous: null } });
    expect(screen.getByRole("tabpanel")).not.toHaveClass("opacity-60");
  });

  it("shows the NBFC scorecard first, with every lending KPI", () => {
    const output = run();
    renderPage({ results: { status: "ready", output } });
    expect(screen.getByRole("tab", { name: "NBFC lending" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const kpis = screen.getByRole("heading", {
      name: "NBFC lending: headline figures",
    }).parentElement!;
    for (const label of [
      "Total EAD",
      "Climate risk score (EWCRS)",
      "ECL base → climate",
      "ΔECL, climate overlay",
      "Average PD base → climate",
      "Average LGD base → climate",
    ]) {
      expect(within(kpis).getByText(label)).toBeInTheDocument();
    }
    expect(within(kpis).getByText("₹47.00 cr")).toBeInTheDocument();
    expect(within(kpis).getByText("4 loans")).toBeInTheDocument();
    expect(
      screen.getByText(/1 loans are in districts with a peril missing/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Top 10 districts by ΔECL" }),
    ).toBeInTheDocument();
  });

  it("switches tabs by click and arrow keys; GI shows the insurance scorecard", () => {
    renderPage({ results: { status: "ready", output: run() } });
    fireEvent.click(screen.getByRole("tab", { name: "Housing finance" }));
    expect(
      screen.getByRole("heading", {
        name: "Housing finance: headline figures",
      }),
    ).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Housing finance" }), {
      key: "ArrowRight",
    });
    expect(
      screen.getByRole("tab", { name: "General insurance" }),
    ).toHaveFocus();
    expect(
      screen.getByRole("heading", {
        name: "General insurance: headline figures",
      }),
    ).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("tab", { name: "General insurance" }), {
      key: "ArrowRight",
    });
    expect(screen.getByRole("tab", { name: "NBFC lending" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("labels ΔECL as the event's in event mode", () => {
    renderPage({ results: { status: "ready", output: run("event") } });
    expect(screen.getByText("ΔECL (event)")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Event mode: ΔECL and climate PD use the event footprint/,
      ),
    ).toBeInTheDocument();
  });
});

describe("SegmentTable", () => {
  it("sorts by ΔECL first and toggles a column's direction", () => {
    render(<SegmentTable rows={segmentRows(run(), "NBFC")} />);
    const names = () =>
      screen
        .getAllByRole("rowheader")
        .map((h) => h.textContent!.split(/\d/)[0]!.trim());
    expect(names()[0]).toBe("MSME / small business loans");
    const ead = screen.getByRole("button", { name: /^EAD/ });
    fireEvent.click(ead);
    expect(ead.closest("th")).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(ead);
    expect(ead.closest("th")).toHaveAttribute("aria-sort", "ascending");
    expect(names()[0]).toBe("Consumer durable loans");
    fireEvent.click(screen.getByRole("button", { name: /^Segment/ }));
    expect(
      screen.getByRole("button", { name: /^Segment/ }).closest("th"),
    ).toHaveAttribute("aria-sort", "ascending");
  });

  it("shows — for a segment with no loans and flags partial hazard", () => {
    render(<SegmentTable rows={segmentRows(run(), "NBFC")} />);
    const consumer = screen.getByRole("row", { name: /Consumer durable/ });
    expect(within(consumer).getAllByText("—").length).toBeGreaterThan(0);
    const msme = screen.getByRole("row", { name: /MSME/ });
    expect(
      within(msme).getByText(/1 loans with partial hazard/),
    ).toBeInTheDocument();
  });
});

describe("TopDistrictsTable", () => {
  it("lists districts with ΔECL, PD change, score and drivers in points, and flags partial hazard", () => {
    const rows = topDistrictsByDeltaEcl(run(), "NBFC", HAZARD);
    render(<TopDistrictsTable rows={rows} />);
    const hot = screen.getByRole("row", { name: /Hotland/ });
    expect(
      within(hot).getByText(/^Rain \d+\.\d pts \(\d+%\)$/),
    ).toBeInTheDocument();
    expect(within(hot).queryByText(/₹.*pts/)).not.toBeInTheDocument();
    const island = screen.getByRole("row", { name: /Island/ });
    expect(
      within(island).getByText("⚠ Partial hazard: no reliable rain data"),
    ).toBeInTheDocument();
    expect(within(island).queryByText(/^Rain/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: /Why this score: contribution to climate risk score/,
      }),
    ).toBeInTheDocument();
  });

  it("says so when the entity has no scored loans", () => {
    render(<TopDistrictsTable rows={[]} />);
    expect(
      screen.getByText("No scored loans for this entity."),
    ).toBeInTheDocument();
  });
});

describe("Entities in the LendingScreen layout (ADR-086)", () => {
  const LOANS = [
    loan({ ead_inr: 10 * cr, pd_base: 0.04 }),
    loan({ loan_id: "L2", district_code: "102", ead_inr: 30 * cr }),
    loan({
      loan_id: "H1",
      entity: "HFC",
      segment: "HFC_HOME",
      ead_inr: 50 * cr,
      pd_base: 0.01,
      lgd_base: 0.25,
      secured: true,
    }),
  ];
  const engine = () => ({
    engine: { run: async (input: EngineInput) => runEngine(input) },
    terminate: vi.fn(),
  });

  function renderWithBook(horizon: "baseline" | "2050" = "baseline") {
    const store = createAppStore({
      load: { status: "ready" },
      hazard: HAZARD,
      demo: { loans: LOANS, policies: [] },
    });
    act(() => store.getState().setHorizon(horizon));
    const input = store.getState().engineInput("2026-12-22T00:00:00Z")!;
    act(() =>
      store.setState({
        results: { status: "ready", output: runEngine(input) },
      }),
    );
    render(
      <AppStoreProvider store={store}>
        <EntityScorecards createEngine={engine} horizonDeferMs={0} />
      </AppStoreProvider>,
    );
    return store;
  }

  it("shows exposure by band and districts by average PD, each with a table", () => {
    renderWithBook();
    const bands = screen.getByRole("table", { name: "Exposure by risk band" });
    expect(within(bands).getAllByRole("row")).toHaveLength(4);
    const pd = screen.getByRole("table", { name: "Districts by average PD" });
    // Two NBFC districts, counted once on base PD and once with climate.
    const counts = within(pd)
      .getAllByRole("row")
      .slice(1)
      .map((r) =>
        within(r)
          .getAllByRole("cell")
          .map((c) => Number(c.textContent)),
      );
    expect(counts.reduce((a, [b]) => a + b!, 0)).toBe(2);
    expect(counts.reduce((a, [, c]) => a + c!, 0)).toBe(2);
  });

  it("runs the three horizons beside the page and marks the header's horizon", async () => {
    renderWithBook("2050");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Running the three horizons",
    );
    const bars = await screen.findByTestId("horizon-bars");
    expect(bars.querySelectorAll("[data-horizon]")).toHaveLength(3);
    expect(bars.querySelector("[data-current]")).toHaveAttribute(
      "data-horizon",
      "2050",
    );
    const table = screen.getByRole("table", { name: "ΔECL by horizon" });
    expect(
      within(table)
        .getAllByRole("row")
        .map((r) => r.firstChild!.textContent),
    ).toEqual(["Baseline", "2030 delayed", "2050 delayed"]);
  });

  it("the entity switch keeps the horizon runs and shows Housing finance's own", async () => {
    renderWithBook();
    await screen.findByTestId("horizon-bars");
    fireEvent.click(screen.getByRole("tab", { name: "Housing finance" }));
    expect(screen.getByTestId("horizon-bars")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Housing finance" })).toHaveClass(
      "bg-brand",
    );
  });
});
