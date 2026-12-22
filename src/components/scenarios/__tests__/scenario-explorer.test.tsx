/** Scenario Explorer page (PRD M6, ROADMAP 5.1, ADR-075). */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ScenarioExplorer } from "@/components/scenarios";
import { RUPEES_PER_CRORE, SCENARIO_EXPLORER } from "@/config";
import { DEFAULT_ENGINE_ASSUMPTIONS, runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { formatCrore } from "@/lib/format";
import { createAppStore, type AppState } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";
import { engineApi } from "@/workers/engine-api";

const cr = RUPEES_PER_CRORE;
const withScores = (
  code: string,
  name: string,
  base: number,
  orderly: number,
  hothouse: number,
) => {
  const d = districtHazard(code, { heat: base, rain: 20, cyclone: 0 });
  d.district_name = name;
  d.state_name = "Test State";
  for (const h of ["2030", "2050"] as const) {
    d.scores[h].orderly = { heat: orderly, rain: 20, cyclone: 0 };
    d.scores[h].delayed = { heat: orderly, rain: 20, cyclone: 0 };
    d.scores[h].hothouse = { heat: hothouse, rain: 20, cyclone: 0 };
  }
  return d;
};
const hazard = [
  withScores("1", "Hotville", 40, 60, 80),
  withScores("2", "Steadyton", 30, 30, 30),
  // Hothouse heat below orderly in 2050 (A-20).
  withScores("3", "Inverted", 50, 70, 65),
];
const demo = {
  loans: [
    loan({ district_code: "1", ead_inr: 10 * cr }),
    loan({ loan_id: "L2", district_code: "2", ead_inr: 10 * cr }),
    loan({ loan_id: "L3", district_code: "3", ead_inr: 10 * cr }),
  ],
  policies: [policy({ district_code: "1", sum_insured_inr: 5 * cr })],
};

const makeStore = (over: Partial<AppState> = {}) =>
  createAppStore({
    load: { status: "ready" },
    hazard,
    demo,
    boundariesLoad: { status: "loading" },
    ...over,
  });

const engine = () => ({ engine: engineApi, terminate: vi.fn() });

const groupLoss = (
  horizon: "baseline" | "2030" | "2050",
  scenario: "orderly" | "delayed" | "hothouse",
) =>
  runEngine({
    hazard,
    ...demo,
    assumptions: DEFAULT_ENGINE_ASSUMPTIONS,
    context: { mode: "chronic", horizon, scenario },
    meta: { dataVersion: "v0.1", computedAt: "x" },
  }).group;

function renderPage(store = makeStore()) {
  render(
    <AppStoreProvider store={store}>
      <ScenarioExplorer createEngine={engine} />
    </AppStoreProvider>,
  );
  return store;
}

describe("Scenario Explorer", () => {
  it("shows the scenario × year matrix from the engine, baseline once beside it", async () => {
    renderPage();
    expect(
      screen.getByRole("heading", { level: 1, name: "Scenario Explorer" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Running the 7 scenarios…")).toBeInTheDocument();
    const table = await screen.findByRole("table", {
      name: /Group climate loss and exposure-weighted/,
    });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(4); // header + 3 scenarios
    expect(within(rows[1]).getByRole("rowheader")).toHaveTextContent(
      "OrderlyNet Zero 2050 · SSP1-2.6",
    );
    const base = groupLoss("baseline", "delayed");
    // Baseline is shown once, beside the matrix (the same for every scenario).
    expect(screen.getByTestId("baseline-line")).toHaveTextContent(
      formatCrore(base.loss),
    );
    // Every future cell is a button with the engine's group loss.
    const buttons = within(table).getAllByRole("button");
    expect(buttons).toHaveLength(6);
    const hot2050 = groupLoss("2050", "hothouse");
    expect(
      within(table).getByRole("button", {
        name: /^2050 · Hothouse: group loss/,
      }),
    ).toHaveTextContent(formatCrore(hot2050.loss));
  });

  it("opens on 2050 · Hothouse when the header is on Baseline; a cell changes the comparison only here", async () => {
    const store = renderPage();
    await screen.findByRole("heading", {
      name: "Biggest movers: 2050 · Hothouse",
    });
    expect(
      screen.getByRole("button", { name: /^2050 · Hothouse/ }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /^2030 · Orderly/ }));
    expect(
      screen.getByRole("heading", { name: "Biggest movers: 2030 · Orderly" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^2030 · Orderly/ }),
    ).toHaveAttribute("aria-pressed", "true");
    // The header's choice, which drives the other pages, is untouched.
    expect(store.getState().horizon).toBe("baseline");
  });

  it("follows a future header choice at first", async () => {
    renderPage(makeStore({ horizon: "2030", scenario: "delayed" }));
    expect(
      await screen.findByRole("heading", {
        name: "Biggest movers: 2030 · Delayed",
      }),
    ).toBeInTheDocument();
    expect(SCENARIO_EXPLORER.defaultCompare).toEqual({
      horizon: "2050",
      scenario: "hothouse",
    });
  });

  it("lists the biggest movers, largest rise first, with the driving peril", async () => {
    renderPage();
    const table = await screen.findByRole("table", {
      name: /biggest rise in group score/,
    });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(
      rows.map((r) => within(r).getByRole("rowheader").textContent),
    ).toEqual([
      "HotvilleTest State",
      "InvertedTest State",
      "SteadytonTest State",
    ]);
    expect(rows[0]).toHaveTextContent("Heat +40.0");
  });

  it("shows the caveats, and the A-20 count computed from the hazard data", async () => {
    renderPage();
    await screen.findByRole("heading", { name: /^Biggest movers/ });
    const caveats = screen.getByRole("region", { name: "Caveats" });
    expect(caveats).toHaveTextContent("Proxy mapping (A-09)");
    expect(caveats).toHaveTextContent(
      "Hothouse = NGFS Current Policies ≈ SSP3-7.0",
    );
    expect(caveats).toHaveTextContent("Cyclone (A-08)");
    expect(caveats).toHaveTextContent("(×1.0)");
    // Next to the matrix and the movers (2050 comparison): 1 district, 5.0 points.
    const a20 = screen.getAllByText(
      /in 1 districts the 2050 heat score is lower/,
    );
    expect(a20).toHaveLength(2);
    expect(a20[0]).toHaveTextContent("by up to 5.0 score points");
    expect(a20[0]).toHaveTextContent("Test State (1)");
  });

  it("reports a failed run", async () => {
    renderPage();
    await screen.findByRole("table", { name: /Group climate loss/ });
    const failing = () => ({
      engine: { run: () => Promise.reject(new Error("worker down")) },
      terminate: vi.fn(),
    });
    render(
      <AppStoreProvider store={makeStore()}>
        <ScenarioExplorer createEngine={failing} />
      </AppStoreProvider>,
    );
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "The scenario runs failed: worker down",
      ),
    );
  });
});

describe("Scenarios in the HazardMapScreen layout (ADR-088)", () => {
  it("the picker over the map and the matrix cells set the same comparison", async () => {
    renderPage();
    await screen.findByRole("heading", {
      name: "Biggest movers: 2050 · Hothouse",
    });
    const years = screen.getByRole("group", { name: "Year to compare" });
    const scenarios = screen.getByRole("group", {
      name: "Scenario to compare",
    });
    expect(within(years).getByRole("button", { name: "2050" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(within(years).getByRole("button", { name: "2030" }));
    fireEvent.click(within(scenarios).getByRole("button", { name: "Orderly" }));
    expect(
      screen.getByRole("heading", { name: "Biggest movers: 2030 · Orderly" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^2030 · Orderly: group loss/ }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("sums up the chosen comparison beside the matrix", async () => {
    renderPage();
    await screen.findByRole("heading", { name: /^Biggest movers/ });
    const hot = groupLoss("2050", "hothouse");
    const base = groupLoss("baseline", "delayed");
    const stat = screen.getByText(
      "Climate loss, 2050 · Hothouse",
    ).parentElement!;
    expect(stat).toHaveTextContent(formatCrore(hot.loss));
    const diff = hot.loss - base.loss;
    expect(stat).toHaveTextContent(
      `${diff > 0 ? "+" : diff < 0 ? "−" : ""}${formatCrore(Math.abs(diff))} vs baseline`,
    );
  });
});
