/** Event results panel (ROADMAP 4.2, 4.3): KPIs, waterfall, splits, districts, actions. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EventResultsPanel } from "@/components/simulator/event-results-panel";
import { EventWaterfall } from "@/components/charts";
import { SuggestedActions } from "@/components/simulator/suggested-actions";
import { EVENT_WATERFALL_DARK_TOTAL, RUPEES_PER_CRORE } from "@/config";
import { eventResults } from "@/lib/event-results";
import { runEngine } from "@/engine";
import { aggregate } from "@/engine/aggregate";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";

const cr = RUPEES_PER_CRORE;
const codes = Array.from({ length: 12 }, (_, i) => String(101 + i));
const hazard = codes.map((c) =>
  districtHazard(c, { heat: 50, rain: 50, cyclone: 50 }),
);
const names = new Map(
  codes.map((c, i) => [c, { district_name: `D${i + 1}`, state_name: "S" }]),
);

function setup(footprint = codes, intensity = 85) {
  const event = { peril: "cyclone" as const, intensity, footprint };
  const output = runEngine({
    hazard,
    loans: [
      loan({
        district_code: "101",
        ead_inr: 50 * cr,
        pd_base: 0.03,
        lgd_base: 0.6,
      }),
      loan({
        loan_id: "L2",
        entity: "HFC",
        segment: "HFC_HOME",
        district_code: "101",
        ead_inr: 80 * cr,
        pd_base: 0.01,
        lgd_base: 0.25,
        secured: true,
      }),
      ...codes
        .slice(1)
        .map((c, i) =>
          loan({ loan_id: `X${i}`, district_code: c, ead_inr: (i + 1) * cr }),
        ),
    ],
    policies: [policy({ district_code: "101", sum_insured_inr: 50 * cr })],
    context: {
      mode: "event",
      horizon: "baseline",
      scenario: "delayed",
      event,
    },
    meta: { dataVersion: "v0.1", computedAt: "2026-12-18T00:00:00Z" },
  });
  render(
    <EventResultsPanel
      name="Test cyclone"
      output={output}
      event={event}
      names={names}
    />,
  );
  return { output, event };
}

/** The suggested actions for the same run, as the side panel shows them (ADR-085). */
function setupActions(footprint = codes, intensity = 85) {
  const { output, event } = setup(footprint, intensity);
  render(<SuggestedActions output={output} event={event} names={names} />);
}

describe("EventResultsPanel", () => {
  it("KPIs show the group event loss and its parts", () => {
    const { output } = setup();
    const kpi = (label: string) =>
      screen.getByText(label, { selector: "dt" }).parentElement!;
    expect(kpi("Group event loss")).toHaveTextContent(
      `₹${(output.group.loss / cr).toFixed(2)} cr`,
    );
    expect(kpi("Illustrative claims")).toHaveTextContent("₹4.00 cr");
    expect(kpi("Illustrative claims")).toHaveTextContent(
      /Illustrative, not a catastrophe model/,
    );
  });

  it("the waterfall table starts at base ECL and ends at base + event loss", () => {
    const { output } = setup();
    const table = screen.getByRole("table", { name: "Waterfall values" });
    const rows = within(table)
      .getAllByRole("row")
      .map((r) => r.textContent);
    expect(rows[0]).toMatch(/^Base ECL in the footprint/);
    expect(rows[2]).toMatch(/^\+ Illustrative claims₹4\.00 cr$/);
    const base = output.byDistrict.reduce((s, d) => s + d.eclBase, 0);
    expect(rows[3]).toContain(
      `₹${((base + output.group.loss) / cr).toFixed(2)} cr`,
    );
    // The bars float over the map (ADR-085); here only the table.
    expect(screen.queryByTestId("event-waterfall")).toBeNull();
  });

  it("the waterfall chart draws four steps, the dark total in dash-ink-soft", () => {
    const { output, event } = setup();
    const steps = eventResults(output, event.footprint, names).waterfall;
    const { unmount } = render(
      <EventWaterfall steps={steps} table={false} tone="dark" />,
    );
    const chart = screen.getByTestId("event-waterfall");
    expect(chart.querySelectorAll("[data-step]")).toHaveLength(4);
    expect(
      chart.querySelector('[data-step="total"] rect')!.getAttribute("fill"),
    ).toBe(EVENT_WATERFALL_DARK_TOTAL);
    expect(
      screen.queryAllByRole("table", { name: "Waterfall values" }),
    ).toHaveLength(1);
    unmount();
  });

  it("entity and segment tables, largest loss first", () => {
    setup();
    const entity = screen.getByRole("table", { name: "Event loss by entity" });
    const first = within(entity).getAllByRole("row")[1]!;
    expect(first).toHaveTextContent("General insurance");
    const seg = screen.getByRole("table", { name: "Event loss by segment" });
    expect(within(seg).getAllByRole("row")[1]).toHaveTextContent("Property");
  });

  it("lists the top 10 districts, then all on request", () => {
    setup();
    const table = () =>
      screen.getByRole("table", { name: "Event loss by district" });
    expect(within(table()).getAllByRole("row")).toHaveLength(11);
    expect(within(table()).getAllByRole("row")[1]).toHaveTextContent("D1, S");
    fireEvent.click(
      screen.getByRole("button", { name: "Show all 12 districts" }),
    );
    expect(within(table()).getAllByRole("row")).toHaveLength(13);
    fireEvent.click(screen.getByRole("button", { name: "Show the top 10" }));
    expect(within(table()).getAllByRole("row")).toHaveLength(11);
  });

  it("counts footprint districts without exposure", () => {
    setup([...codes, "999"]);
    expect(
      screen.getByText("1 footprint district has no group exposure."),
    ).toBeInTheDocument();
  });

  it("suggests the §8 actions the event triggers", () => {
    setupActions();
    const region = screen.getByRole("region", { name: "Suggested actions" });
    expect(region).toHaveTextContent(/not advice/);
    const items = within(region).getAllByRole("listitem");
    expect(items.map((i) => i.dataset.action)).toEqual([
      "flood_home_loans",
      "flood_insurance",
    ]);
    expect(items[0]).toHaveTextContent(
      "Prepare moratorium / restructuring readiness",
    );
    expect(items[0]).toHaveTextContent("1 district, ₹80.00 cr exposure: D1.");
    expect(items[1]).toHaveTextContent(
      "Initial event reserve basis: ₹4.00 cr (illustrative claims)",
    );
  });

  it("names five districts, then counts the rest", () => {
    const out = aggregate(
      codes.slice(0, 7).map((c, i) => ({
        entity: "HFC" as const,
        segment: "HFC_HOME" as const,
        district_code: c,
        exposure: (10 - i) * cr,
        crs: 50,
        eclBase: 0,
        eclClimate: 0,
        deltaEcl: 0,
        insuranceLoss: 0,
        partial: false,
      })),
    );
    render(
      <SuggestedActions
        output={out}
        event={{ peril: "rain", intensity: 90, footprint: codes }}
        names={names}
      />,
    );
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "7 districts, ₹49.00 cr exposure: D1, D2, D3, D4, D5 and 2 more.",
    );
  });

  it("says no rule fires below Red", () => {
    setupActions(codes, 70);
    const region = screen.getByRole("region", { name: "Suggested actions" });
    expect(within(region).queryAllByRole("listitem")).toHaveLength(0);
    expect(region).toHaveTextContent(/No rule fires for this event/);
  });
});
