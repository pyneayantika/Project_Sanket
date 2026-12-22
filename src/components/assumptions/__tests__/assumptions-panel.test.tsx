/** Assumptions Panel (PRD M8, ROADMAP 3.5): edit, check, reset, register, sensitivity. */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AssumptionsPanel } from "@/components/assumptions";
import { ASSUMPTIONS_REGISTER, BETA, RUPEES_PER_CRORE } from "@/config";
import { DEFAULT_ENGINE_ASSUMPTIONS, runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { createAppStore, type AppState } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

const cr = RUPEES_PER_CRORE;

function setup(over: Partial<AppState> = {}) {
  const store = createAppStore({
    load: { status: "ready" },
    hazard: [districtHazard("101", { heat: 80, rain: 60, cyclone: 30 })],
    demo: {
      loans: [
        loan({ ead_inr: 50 * cr, pd_base: 0.03, lgd_base: 0.6 }),
        loan({
          loan_id: "L2",
          entity: "HFC",
          segment: "HFC_HOME",
          ead_inr: 80 * cr,
          pd_base: 0.01,
          lgd_base: 0.25,
          secured: true,
        }),
      ],
      policies: [policy({ sum_insured_inr: 10 * cr })],
    },
    ...over,
  });
  const terminate = vi.fn();
  const runs: number[] = [];
  const createEngine = vi.fn(() => ({
    engine: {
      run: (input: Parameters<typeof runEngine>[0]) => {
        runs.push(input.assumptions!.credit.beta.NBFC_MSME.heat);
        return runEngine(input);
      },
    },
    terminate,
  }));
  const wrap = ({ children }: { children: ReactNode }) => (
    <AppStoreProvider store={store}>{children}</AppStoreProvider>
  );
  render(<AssumptionsPanel createEngine={createEngine} />, { wrapper: wrap });
  return { store, terminate, runs, createEngine };
}

const msmeHeat = () =>
  screen.getByRole("spinbutton", {
    name: "β MSME / small business loans, Heat",
  });

describe("AssumptionsPanel", () => {
  it("LendingScreen layout (ADR-091): the figures strip counts the changed values", () => {
    const { store } = setup();
    const figure = (label: string) =>
      screen.getByText(label, { selector: "dt" }).parentElement!;
    expect(figure("Changed from METHODOLOGY.md")).toHaveTextContent("0");
    expect(figure("PD uplift cap U_MAX")).toHaveTextContent(
      `${store.getState().assumptions.credit.caps.upliftMax}×`,
    );
    fireEvent.change(msmeHeat(), { target: { value: "1.2" } });
    fireEvent.keyDown(msmeHeat(), { key: "Enter" });
    expect(figure("Changed from METHODOLOGY.md")).toHaveTextContent(
      "1a custom set is in use",
    );
  });

  it("shows every default, applies a valid edit on Enter, marks it and resets", async () => {
    const { store } = setup();
    expect(msmeHeat()).toHaveValue(BETA.NBFC_MSME.heat);
    expect(
      screen.getByText(
        "Default assumptions: every value matches METHODOLOGY.md.",
      ),
    ).toBeInTheDocument();
    const resetButton = screen.getByRole("button", {
      name: "Reset to defaults",
    });
    expect(resetButton).toBeDisabled();

    fireEvent.change(msmeHeat(), { target: { value: "1.2" } });
    fireEvent.keyDown(msmeHeat(), { key: "Enter" });
    expect(store.getState().assumptions.credit.beta.NBFC_MSME.heat).toBe(1.2);
    expect(msmeHeat()).toHaveAttribute("data-changed", "true");
    expect(screen.getByText("Changed · default 0.8")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Custom assumptions: 1 value changed from METHODOLOGY.md.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(resetButton);
    expect(store.getState().assumptions).toBe(DEFAULT_ENGINE_ASSUMPTIONS);
    expect(msmeHeat()).toHaveValue(0.8);
    expect(msmeHeat()).not.toHaveAttribute("data-changed");
    expect(resetButton).toBeDisabled();
  });

  it("refuses an out-of-range value with the reason, and Escape restores", () => {
    const { store } = setup();
    fireEvent.change(msmeHeat(), { target: { value: "9" } });
    fireEvent.blur(msmeHeat());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a value from 0 to 5.",
    );
    expect(msmeHeat()).toHaveAttribute("aria-invalid", "true");
    expect(store.getState().assumptions).toBe(DEFAULT_ENGINE_ASSUMPTIONS);
    fireEvent.keyDown(msmeHeat(), { key: "Escape" });
    expect(msmeHeat()).toHaveValue(0.8);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("edits damage ratios in percent, keeps Amber ≤ Red, and edits caps", () => {
    const { store } = setup();
    const red = screen.getByRole("spinbutton", {
      name: "Damage ratio Motor own-damage, Rain, Red",
    });
    expect(red).toHaveValue(2);
    fireEvent.change(red, { target: { value: "3" } });
    fireEvent.blur(red);
    expect(
      store.getState().assumptions.insurance.damageRatios.GI_MOTOR.rain.red,
    ).toBe(0.03);
    const amber = screen.getByRole("spinbutton", {
      name: "Damage ratio Motor own-damage, Rain, Amber",
    });
    fireEvent.change(amber, { target: { value: "4" } });
    fireEvent.blur(amber);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Amber cannot be above Red.",
    );
    const cap = screen.getByRole("spinbutton", { name: "PD uplift cap U_MAX" });
    fireEvent.change(cap, { target: { value: "2.5" } });
    fireEvent.keyDown(cap, { key: "Enter" });
    expect(store.getState().assumptions.credit.caps.upliftMax).toBe(2.5);
    expect(
      screen.getByText(
        "Custom assumptions: 2 values changed from METHODOLOGY.md.",
      ),
    ).toBeInTheDocument();
  });

  it("lists thresholds read-only and the full register", () => {
    setup();
    const thresholds = screen.getByRole("table", {
      name: /Thresholds, their values/,
    });
    expect(within(thresholds).getByText("Tmax ≥ 40 °C")).toBeInTheDocument();
    expect(within(thresholds).getByText("≥ 115.6 mm/day")).toBeInTheDocument();
    expect(within(thresholds).queryAllByRole("spinbutton")).toHaveLength(0);
    const register = screen.getByRole("table", {
      name: /Assumptions register/,
    });
    const rows = within(register).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(ASSUMPTIONS_REGISTER.length);
    expect(within(rows[0]!).getByText("A-01")).toBeInTheDocument();
    expect(within(register).getByText("A-27")).toBeInTheDocument();
  });

  it("runs ±50% on all β in its own engine, shows the ΔECL range and flags a stale run", async () => {
    const { store, terminate, runs, createEngine } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Run ±50% on all β" }));
    const table = await screen.findByRole("table", {
      name: /ΔECL \(climate overlay\) for the observed baseline/,
    });
    expect(createEngine).toHaveBeenCalledTimes(1);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(runs).toEqual([0.4, 0.8, BETA.NBFC_MSME.heat * 1.5]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(
      rows.map((r) => within(r).getByRole("rowheader").textContent),
    ).toEqual(["Group", "NBFC lending", "Housing finance"]);
    const money = (r: HTMLElement) =>
      within(r)
        .getAllByRole("cell")
        .map((c) => Number(c.textContent!.replace(/[₹, cr]/g, "")));
    const [lo, mid, hi] = money(rows[0]!);
    expect(lo).toBeLessThan(mid!);
    expect(mid).toBeLessThan(hi!);
    expect(screen.getByText(/Group ΔECL range:/)).toBeInTheDocument();
    const chart = screen.getByTestId("sensitivity-chart");
    expect(chart).toHaveTextContent("Group");
    expect(screen.queryByText(/inputs changed since this run/)).toBeNull();

    await act(async () => store.getState().setHorizon("2050"));
    await waitFor(() =>
      expect(
        screen.getByText(/inputs changed since this run/),
      ).toBeInTheDocument(),
    );
  });

  it("disables the sensitivity button until data is loaded", () => {
    setup({ hazard: null });
    expect(
      screen.getByRole("button", { name: "Run ±50% on all β" }),
    ).toBeDisabled();
  });

  it("reports an engine failure", async () => {
    const store = createAppStore({
      load: { status: "ready" },
      hazard: [districtHazard("101", { heat: 80, rain: 60, cyclone: 30 })],
      demo: { loans: [loan()], policies: [] },
    });
    render(
      <AppStoreProvider store={store}>
        <AssumptionsPanel
          createEngine={() => ({
            engine: {
              run: () => {
                throw new Error("worker gone");
              },
            },
            terminate: () => {},
          })}
        />
      </AppStoreProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Run ±50% on all β" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The sensitivity could not run: worker gone",
    );
  });
});
