/** Insurance scorecard (PRD M3 insurance KPIs, M3b; ROADMAP 3.4b). */
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InsuranceScorecard } from "@/components/scorecard/insurance-scorecard";
import { ILLUSTRATIVE_CLAIMS_LABEL, RUPEES_PER_CRORE } from "@/config";
import { runEngine, type EngineOutput } from "@/engine";
import { districtHazard, policy } from "@/engine/__tests__/fixtures";

const cr = RUPEES_PER_CRORE;
const same = (h: number) => ({ heat: h, rain: h, cyclone: h });
const ISLAND = {
  ...districtHazard("553", { heat: 40, rain: null, cyclone: 90 }),
  district_name: "Island",
  excluded_perils: { rain: "No reliable rain data." },
};
const HAZARD = [
  { ...districtHazard("D1", same(80), same(85)), district_name: "Coastal" },
  { ...districtHazard("D2", same(60), same(75)), district_name: "Delta" },
  ISLAND,
];

function run(
  horizon: "baseline" | "2050" = "2050",
  mode: "chronic" | "event" = "chronic",
): EngineOutput {
  return runEngine({
    hazard: HAZARD,
    loans: [],
    policies: [
      policy({
        policy_id: "P1",
        district_code: "D1",
        sum_insured_inr: 10 * cr,
      }),
      policy({
        policy_id: "P2",
        district_code: "D2",
        sum_insured_inr: 20 * cr,
      }),
      policy({
        policy_id: "M1",
        segment: "GI_MOTOR",
        district_code: "553",
        sum_insured_inr: 5 * cr,
      }),
    ],
    context:
      mode === "event"
        ? {
            mode,
            horizon,
            scenario: "hothouse",
            event: { peril: "cyclone", intensity: 85, footprint: ["D1"] },
          }
        : { mode, horizon, scenario: "hothouse" },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-17T00:00:00Z" },
  });
}

const renderCard = (output: EngineOutput) =>
  render(<InsuranceScorecard entity="GI" output={output} hazard={HAZARD} />);

describe("InsuranceScorecard", () => {
  it("shows SI, EWCRS, SI in Red baseline → scenario with the change, and AAL with the label", () => {
    renderCard(run());
    const kpis = screen.getByRole("heading", {
      name: "General insurance: headline figures",
    }).parentElement!;
    expect(within(kpis).getByText("₹35.00 cr")).toBeInTheDocument();
    expect(
      within(kpis).getByText("SI in Red districts, baseline → 2050 hothouse"),
    ).toBeInTheDocument();
    expect(within(kpis).getByText("₹15.00 cr → ₹35.00 cr")).toBeInTheDocument();
    expect(
      within(kpis).getByText("Change +₹20.00 cr (+57.1% of SI)"),
    ).toBeInTheDocument();
    expect(within(kpis).getByText("AAL (illustrative)")).toBeInTheDocument();
    expect(
      screen.getByText(
        new RegExp(ILLUSTRATIVE_CLAIMS_LABEL.replace(/\./g, "\\.")),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\bPML\b.*₹/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/1 policies are in districts with a peril missing/),
    ).toBeInTheDocument();
  });

  it("shows one baseline figure, no arrow and no change columns at baseline", () => {
    renderCard(run("baseline"));
    expect(
      screen.getByText("Choose 2030 or 2050 in the header to see the shift."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("SI in Red districts, baseline"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/→/)).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Change" })).toBeNull();
    expect(
      screen.getAllByRole("columnheader", { name: "SI in Red, baseline" }),
    ).toHaveLength(2);
  });

  it("lists motor and property with SI in Red both ways and CI10", () => {
    renderCard(run());
    const table = screen.getByRole("table", { name: /Insurance lines/ });
    const property = within(table).getByRole("row", { name: /Property/ });
    expect(within(property).getByText("₹10.00 cr")).toBeInTheDocument();
    // Total SI and SI in Red for 2050 are both 30 cr (D1 and D2 are Red by 2050).
    expect(within(property).getAllByText("₹30.00 cr")).toHaveLength(2);
    expect(
      within(property).getByText("+₹20.00 cr (+66.7% of SI)"),
    ).toBeInTheDocument();
    const motor = within(table).getByRole("row", { name: /Motor/ });
    expect(within(motor).getByText("100.0%")).toBeInTheDocument();
  });

  it("ranks districts by AAL with drivers and partial-hazard flags", () => {
    renderCard(run());
    const table = screen.getByRole("table", { name: /Top districts by AAL/ });
    const island = within(table).getByRole("row", { name: /Island/ });
    expect(
      within(island).getByText("⚠ Partial hazard: no reliable rain data"),
    ).toBeInTheDocument();
    const delta = within(table).getByRole("row", { name: /Delta/ });
    expect(within(delta).getByText("₹0.00 cr → ₹20.00 cr")).toBeInTheDocument();
    expect(within(delta).getByText(/^Cyclone \d+\.\d pts/)).toBeInTheDocument();
  });

  it("switches to event claims in event mode", () => {
    renderCard(run("2050", "event"));
    expect(screen.getByText("Event claims (illustrative)")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Top 10 districts by Event claims" }),
    ).toBeInTheDocument();
  });

  it("says so when there are no policies", () => {
    render(<InsuranceScorecard entity="HFC" output={run()} hazard={HAZARD} />);
    expect(
      screen.getByText("No scored policies for this entity."),
    ).toBeInTheDocument();
  });
});
