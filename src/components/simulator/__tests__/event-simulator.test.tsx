/** M5 Event Simulator, event definition (ROADMAP 4.1): presets, labels, pickers, run, header chip. */
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { Header } from "@/components/layout/header";
import { EventSimulator } from "@/components/simulator";
import { RUPEES_PER_CRORE } from "@/config";
import { runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { createAppStore } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

const cr = RUPEES_PER_CRORE;
const odisha = ["346", "348", "354", "355", "360", "362", "369"];
const hazard = [
  ...odisha.map((code, i) => ({
    ...districtHazard(code, { heat: 10, rain: 50, cyclone: 60 }),
    district_name: `Odisha ${i + 1}`,
    state_name: "Odisha",
  })),
  {
    ...districtHazard("568", { heat: 30, rain: 70, cyclone: 50 }),
    district_name: "Chennai",
    state_name: "Tamil Nadu",
  },
  {
    ...districtHazard("569", { heat: 40, rain: 30, cyclone: 0 }),
    district_name: "Coimbatore",
    state_name: "Tamil Nadu",
  },
];

function setup() {
  const store = createAppStore({
    load: { status: "ready" },
    hazard,
    boundariesLoad: { status: "loading" },
    demo: {
      loans: [
        loan({ district_code: "369", ead_inr: 50 * cr }),
        loan({ loan_id: "L2", district_code: "569", ead_inr: 10 * cr }),
      ],
      policies: [policy({ district_code: "369", sum_insured_inr: 20 * cr })],
    },
  });
  const wrap = ({ children }: { children: ReactNode }) => (
    <AppStoreProvider store={store}>{children}</AppStoreProvider>
  );
  render(
    <>
      <Header />
      <EventSimulator />
    </>,
    { wrapper: wrap },
  );
  return { store };
}

const footprintHeading = () =>
  screen.getByRole("heading", { name: /^In the footprint/ });

describe("Event simulator: defining the event", () => {
  it("starts empty with Run disabled and the cyclone label at 85", () => {
    setup();
    expect(footprintHeading()).toHaveTextContent("0 districts");
    expect(screen.getByRole("button", { name: "Run event" })).toBeDisabled();
    expect(screen.getByTestId("intensity-label")).toHaveTextContent(
      "Very severe cyclonic storm · Red",
    );
    expect(screen.getByTestId("calc-mode")).toHaveTextContent("Chronic risk");
  });

  it("a preset fills peril, intensity and footprint, with the exposure inside", () => {
    setup();
    fireEvent.click(
      screen.getByRole("button", { name: "Odisha coast cyclone" }),
    );
    expect(footprintHeading()).toHaveTextContent("7 districts");
    expect(screen.getByTestId("footprint-exposure")).toHaveTextContent(
      "1 loans (EAD ₹50.00 cr) and 1 policies (sum insured ₹20.00 cr)",
    );
    expect(screen.getByRole("radio", { name: "cyclone" })).toBeChecked();
    expect(screen.getByLabelText(/^Intensity/)).toHaveValue("85");
  });

  it("the label follows the slider and the peril (A-28)", () => {
    setup();
    fireEvent.change(screen.getByLabelText(/^Intensity/), {
      target: { value: "50" },
    });
    expect(screen.getByTestId("intensity-label")).toHaveTextContent(
      "Cyclonic storm · Amber",
    );
    fireEvent.click(screen.getByRole("radio", { name: "rain" }));
    expect(screen.getByTestId("intensity-label")).toHaveTextContent(
      "Very heavy rain · Amber",
    );
    fireEvent.change(screen.getByLabelText(/^Intensity/), {
      target: { value: "20" },
    });
    expect(screen.getByTestId("intensity-label")).toHaveTextContent(
      "Heavy rain · Below Amber: no event claims",
    );
  });

  it("adds a whole state, a single district, and removes one", () => {
    setup();
    fireEvent.change(screen.getByLabelText("State"), {
      target: { value: "Tamil Nadu" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Add all districts of Tamil Nadu" }),
    );
    expect(footprintHeading()).toHaveTextContent("2 districts");
    fireEvent.click(
      screen.getByRole("button", { name: "Remove Coimbatore, Tamil Nadu" }),
    );
    expect(footprintHeading()).toHaveTextContent("1 district");
    fireEvent.change(screen.getByLabelText("District"), {
      target: { value: "569" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add district" }));
    fireEvent.click(screen.getByRole("button", { name: "Add district" }));
    expect(footprintHeading()).toHaveTextContent("2 districts");
  });

  it("Run event switches the app to event mode, named after the preset; Back to chronic clears it", () => {
    const { store } = setup();
    fireEvent.click(
      screen.getByRole("button", { name: "Odisha coast cyclone" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run event" }));
    const s = store.getState();
    expect(s.mode).toBe("event");
    expect(s.event).toMatchObject({
      name: "Odisha coast cyclone",
      peril: "cyclone",
      intensity: 85,
    });
    expect([...s.event!.footprint].sort()).toEqual(odisha);
    expect(
      screen.getByRole("button", { name: "This event is running" }),
    ).toBeDisabled();
    const chip = screen.getByTestId("calc-mode");
    expect(chip).toHaveTextContent("Event: Odisha coast cyclone · 7 districts");

    fireEvent.click(
      within(chip).getByRole("button", { name: "Back to chronic" }),
    );
    expect(store.getState().mode).toBe("chronic");
    expect(screen.getByTestId("calc-mode")).toHaveTextContent("Chronic risk");
    expect(screen.getByRole("button", { name: "Run event" })).toBeEnabled();
  });

  it("an edited preset runs as a custom event", () => {
    const { store } = setup();
    fireEvent.click(
      screen.getByRole("button", { name: "Odisha coast cyclone" }),
    );
    fireEvent.change(screen.getByLabelText(/^Intensity/), {
      target: { value: "60" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Run event" }));
    expect(store.getState().event?.name).toBe(
      "Custom cyclone event, intensity 60",
    );
  });

  it("shows the group event loss once the engine has run", () => {
    const { store } = setup();
    fireEvent.click(
      screen.getByRole("button", { name: "Odisha coast cyclone" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run event" }));
    expect(screen.getByRole("status")).toHaveTextContent("Running the event");
    const input = store.getState().engineInput("2026-12-18T00:00:00Z")!;
    act(() =>
      store.setState({
        results: { status: "ready", output: runEngine(input) },
      }),
    );
    const result = screen.getByRole("region", {
      name: "Odisha coast cyclone: results",
    });
    expect(within(result).getByText("Group event loss")).toBeInTheDocument();
    // 20 cr SI × 8% Red property damage ratio.
    expect(
      within(result).getByRole("row", { name: /^\+ Illustrative claims/ }),
    ).toHaveTextContent("₹1.60 cr");
  });
});

describe("Event simulator: side panel in the dashboard look (ADR-085)", () => {
  function runOdisha() {
    const { store } = setup();
    const before = within(
      screen.getByRole("complementary", { name: "Event panel" }),
    );
    expect(before.getByRole("button", { name: "Event setup" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      before.getByRole("button", { name: "Largest losses" }),
    ).toBeDisabled();
    expect(screen.queryByTestId("event-waterfall")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Odisha coast cyclone" }),
    );
    expect(
      screen.getByRole("button", { name: "Odisha coast cyclone" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Run event" }));
    const input = store.getState().engineInput("2026-12-18T00:00:00Z")!;
    act(() =>
      store.setState({
        results: { status: "ready", output: runEngine(input) },
      }),
    );
    return within(screen.getByRole("complementary", { name: "Event panel" }));
  }

  it("opens on the setup, then shows the largest losses once the event has run", () => {
    const after = runOdisha();
    expect(after.getByText("Cyclone 85/100 · 7 districts")).toBeInTheDocument();
    expect(
      after.getByRole("button", { name: "Largest losses" }),
    ).toHaveAttribute("aria-pressed", "true");
    // The only district with exposure is selected: its loss is the whole group loss.
    expect(
      after.getByRole("heading", { name: "Odisha 7" }),
    ).toBeInTheDocument();
    expect(
      after.getByText("Share of group loss").nextSibling,
    ).toHaveTextContent("100.0%");
    const list = after.getByRole("list", { name: "Largest event losses" });
    expect(within(list).getAllByRole("button")).toHaveLength(1);
    expect(within(list).getByRole("button")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("switches to the suggested actions and back to the setup", () => {
    const panel = runOdisha();
    fireEvent.click(panel.getByRole("button", { name: "Suggested actions" }));
    expect(
      panel.getByRole("region", { name: "Suggested actions" }),
    ).toHaveTextContent(/not advice/);
    fireEvent.click(panel.getByRole("button", { name: "Event setup" }));
    expect(
      panel.getByRole("button", { name: "This event is running" }),
    ).toBeDisabled();
    expect(
      panel.getByText(/Illustrative, not a catastrophe model/),
    ).toBeInTheDocument();
  });

  it("draws the waterfall bars over the map once the event has run", () => {
    runOdisha();
    expect(
      screen.getByTestId("event-waterfall").querySelectorAll("[data-step]"),
    ).toHaveLength(4);
  });
});
