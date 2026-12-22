/** M13 Business Case page (ROADMAP 4.5.7, PRD M13, METHODOLOGY §13). */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { BusinessCaseView } from "@/components/business-case";
import { BUSINESS_CASE_EXAMPLE, BUSINESS_CASE_LINK_TEXT } from "@/config";
import type { EngineInput, EngineOutput } from "@/engine";
import { createAppStore, type LabRecall } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

/** Only what the page reads: meta and the group's ΔECL (₹20 cr, the §13.4 example). */
const output = (mode: "chronic" | "event" = "chronic") =>
  ({
    meta: { horizon: "2050", scenario: "hothouse", mode },
    group: { deltaEcl: BUSINESS_CASE_EXAMPLE.climateCreditCostInr },
  }) as unknown as EngineOutput;

function setup(
  opts: {
    labRecall?: LabRecall;
    save?: (blob: Blob, fileName: string) => void;
  } = {},
) {
  const store = createAppStore({
    load: { status: "ready" },
    results: { status: "ready", output: output() },
    ...(opts.labRecall ? { labRecall: opts.labRecall } : {}),
  });
  const wrap = ({ children }: { children: ReactNode }) => (
    <AppStoreProvider store={store}>{children}</AppStoreProvider>
  );
  render(<BusinessCaseView save={opts.save ?? vi.fn()} />, { wrapper: wrap });
  return store;
}

const kpi = (label: string) =>
  screen.getByText(label, { selector: "dt" }).parentElement!;

describe("BusinessCaseView", () => {
  it("opens on the worked example with the engine's ΔECL: R-01 figures and source tags", () => {
    setup();
    expect(kpi("Annual benefit")).toHaveTextContent("₹10.50 cr");
    expect(kpi("Net annual benefit")).toHaveTextContent("₹10.30 cr");
    expect(kpi("Payback")).toHaveTextContent("0.6 months");
    expect(kpi("3-year ROI")).toHaveTextContent("2,763.6%");
    expect(screen.getAllByText("from engine")).toHaveLength(2);
    expect(screen.getAllByText("default assumption").length).toBeGreaterThan(
      10,
    );
    expect(screen.queryByText("user input")).toBeNull();
    expect(screen.getAllByText(/2050, hothouse scenario/)).toHaveLength(2);
    expect(
      screen.getByRole("note", { name: "Illustrative inputs" }),
    ).toBeInTheDocument();
  });

  it("switches case: Conservative 5.25, Optimistic 15.75; costs unchanged", () => {
    setup();
    fireEvent.click(screen.getByLabelText(/Conservative/));
    expect(kpi("Annual benefit")).toHaveTextContent("₹5.25 cr");
    expect(kpi("3-year ROI")).toHaveTextContent("1,331.8%");
    fireEvent.click(screen.getByLabelText(/Optimistic/));
    expect(kpi("Annual benefit")).toHaveTextContent("₹15.75 cr");
    expect(
      screen.getByRole("heading", { name: "Run, per year: ₹0.20 cr" }),
    ).toBeInTheDocument();
  });

  it("an edited input turns to 'user input'; a bad one says why; reset goes back", () => {
    const store = setup();
    const premium = screen.getByLabelText("Exposed premium (₹ cr)");
    fireEvent.change(premium, { target: { value: "1000" } });
    fireEvent.blur(premium);
    expect(store.getState().businessCase.values.exposedPremiumInr).toBe(1e10);
    expect(screen.getByText("user input")).toBeInTheDocument();
    expect(kpi("Annual benefit")).toHaveTextContent("₹13.00 cr");

    const share = screen.getByLabelText("Preventable share (%)");
    fireEvent.change(share, { target: { value: "120" } });
    fireEvent.keyDown(share, { key: "Enter" });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a number from 0 to 100.",
    );
    expect(share).toHaveAttribute("aria-invalid", "true");
    fireEvent.keyDown(share, { key: "Escape" });
    expect(share).toHaveValue(20);

    fireEvent.click(screen.getByRole("button", { name: "Reset all inputs" }));
    expect(screen.queryByText("user input")).toBeNull();
    expect(kpi("Annual benefit")).toHaveTextContent("₹10.50 cr");
  });

  it("toggles a lever off and lists every lever in the chart table", () => {
    setup();
    const b2 = within(
      screen.getByRole("region", { name: "B2 Loss ratio improvement" }),
    );
    fireEvent.click(b2.getByRole("checkbox"));
    expect(b2.getByText("Off")).toBeInTheDocument();
    expect(kpi("Annual benefit")).toHaveTextContent("₹8.00 cr");
    const table = screen.getByRole("table", {
      name: /Annual benefit by lever/,
    });
    expect(within(table).getAllByRole("row")).toHaveLength(6);
    const cumulative = screen.getByRole("table", { name: /Cumulative net/ });
    expect(cumulative).toHaveTextContent("Build (year 0)−₹0.50 cr");
  });

  it("LendingScreen layout (ADR-090): the lever table under the charts is ranked, largest first", () => {
    setup();
    const table = screen.getByRole("table", { name: /largest first/ });
    const values = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((r) => {
        const cell = within(r).getAllByRole("cell")[2]!.textContent!;
        return Number(cell.replace(/[^0-9.]/g, ""));
      });
    expect(values).toHaveLength(5);
    expect([...values].sort((x, y) => y - x)).toEqual(values);
    const b2 = within(
      screen.getByRole("region", { name: "B2 Loss ratio improvement" }),
    );
    fireEvent.click(b2.getByRole("checkbox"));
    const row = within(table).getByRole("row", { name: /B2 Loss ratio/ });
    expect(within(row).getAllByRole("cell")[1]).toHaveTextContent("No");
  });

  it("keeps the hit-rate switch off and says why without an own-data Lab run (A-30)", () => {
    setup();
    const sw = screen.getByRole("switch");
    expect(sw).toBeDisabled();
    expect(sw).not.toBeChecked();
    expect(
      screen.getByText(BUSINESS_CASE_LINK_TEXT.noBacktest),
    ).toBeInTheDocument();
  });

  it("uses the Lab's early-warning hit rate on your own DPD when switched on", () => {
    setup({
      labRecall: {
        recall: 1,
        method: "acute",
        dataMode: "your-data",
        eventLabel: "North India heatwave 2024",
      },
    });
    const sw = screen.getByRole("switch");
    expect(sw).toBeEnabled();
    fireEvent.click(sw);
    expect(sw).toBeChecked();
    expect(
      screen.getByText(/× hit rate 100.0% ÷ 75.0% = 26.7%/),
    ).toBeInTheDocument();
    // B1 = 20 × 0.266667 = 5.33; total 10.5 − 4 + 5.33.
    expect(kpi("Annual benefit")).toHaveTextContent("₹11.83 cr");
  });

  it("in event mode takes ΔECL from a chronic side run", async () => {
    const store = createAppStore({
      load: { status: "ready" },
      hazard: [],
      demo: { loans: [], policies: [] },
      mode: "event",
      event: { peril: "heat", intensity: 80, footprint: ["1"] },
      results: { status: "ready", output: output("event") },
    });
    const run = vi.fn((input: EngineInput) => {
      void input;
      return output("chronic");
    });
    render(
      <AppStoreProvider store={store}>
        <BusinessCaseView
          createEngine={() => ({ engine: { run }, terminate: vi.fn() })}
        />
      </AppStoreProvider>,
    );
    await waitFor(() =>
      expect(kpi("Annual benefit")).toHaveTextContent("₹10.50 cr"),
    );
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]![0].context.mode).toBe("chronic");
  });

  it("waits for results before showing figures", () => {
    const store = createAppStore({ load: { status: "loading" } });
    render(
      <AppStoreProvider store={store}>
        <BusinessCaseView />
      </AppStoreProvider>,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Waiting for the engine results…",
    );
    expect(screen.getByRole("button", { name: "Export Excel" })).toBeDisabled();
  });

  it("exports the workbook in the browser and says where it went (4.5.8)", async () => {
    const save = vi.fn<(blob: Blob, fileName: string) => void>();
    setup({ save });
    fireEvent.click(screen.getByLabelText(/Optimistic/));
    fireEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const [blob, name] = save.mock.calls[0]!;
    expect(blob.size).toBeGreaterThan(1000);
    expect(name).toMatch(/^sanket-business-case-\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(screen.getByText(`Saved ${name}.`)).toBeInTheDocument();
  });

  it("reports a failed export", async () => {
    setup({
      save: () => {
        throw new Error("disk full");
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The workbook could not be written: disk full",
    );
  });
});
