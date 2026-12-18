/** Saved events and comparison (ROADMAP 4.4): save, re-run on current settings, remove, run. */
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
import { EventSimulator } from "@/components/simulator";
import { EventComparison } from "@/components/simulator/event-comparison";
import { RUPEES_PER_CRORE } from "@/config";
import { runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { formatCrore } from "@/lib/format";
import { eventSummary } from "@/lib/event-compare";
import { createAppStore, type SavedEvent } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";
import { engineApi } from "@/workers/engine-api";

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
];
const demo = {
  loans: [
    loan({ district_code: "369", ead_inr: 50 * cr }),
    loan({
      loan_id: "L2",
      entity: "HFC",
      segment: "HFC_HOME",
      district_code: "568",
      ead_inr: 80 * cr,
      secured: true,
    }),
  ],
  policies: [policy({ district_code: "369", sum_insured_inr: 20 * cr })],
};

const saved: SavedEvent[] = [
  {
    id: "a",
    name: "Odisha cyclone",
    peril: "cyclone",
    intensity: 85,
    footprint: odisha,
  },
  {
    id: "b",
    name: "Chennai flood",
    peril: "rain",
    intensity: 80,
    footprint: ["568"],
  },
];

const makeStore = (savedEvents: SavedEvent[] = []) =>
  createAppStore({
    load: { status: "ready" },
    hazard,
    boundariesLoad: { status: "loading" },
    demo,
    savedEvents,
  });

function renderWith(store: ReturnType<typeof makeStore>, ui: ReactNode) {
  return render(<AppStoreProvider store={store}>{ui}</AppStoreProvider>);
}

const direct = (e: SavedEvent, horizon: "baseline" | "2050" = "baseline") =>
  eventSummary(
    runEngine({
      hazard,
      ...demo,
      context: {
        mode: "event",
        horizon,
        scenario: "delayed",
        event: {
          peril: e.peril,
          intensity: e.intensity,
          footprint: e.footprint,
        },
      },
      meta: { dataVersion: "v0.1", computedAt: "2026-12-18T00:00:00Z" },
    }),
    e,
  );

const engine = () => ({ engine: engineApi, terminate: vi.fn() });

const cell = (row: string, col: number) =>
  within(screen.getByRole("table", { name: "Saved events side by side" }))
    .getAllByRole("row")
    .find((r) => r.dataset.row === row)!
    .querySelectorAll("td")[col]!;

describe("Event comparison", () => {
  it("re-runs each saved event and shows them side by side", async () => {
    const store = makeStore(saved);
    renderWith(
      store,
      <EventComparison createEngine={engine} onRun={vi.fn()} />,
    );
    expect(
      screen.getByRole("heading", { name: "Compare events (2 of 3 saved)" }),
    ).toBeInTheDocument();
    await screen.findByRole("table", { name: "Saved events side by side" });
    const [a, b] = saved.map((e) => direct(e));
    expect(cell("groupLoss", 0)).toHaveTextContent(formatCrore(a!.groupLoss));
    expect(cell("groupLoss", 1)).toHaveTextContent(formatCrore(b!.groupLoss));
    expect(cell("definition", 1)).toHaveTextContent("Rain, 80 (Red)");
    expect(cell("claims", 0)).toHaveTextContent("(largest)");
    expect(screen.getByRole("status")).toHaveTextContent("Comparison ready.");
  });

  it("re-runs when the horizon changes, and uses the new horizon", async () => {
    const store = makeStore(saved);
    renderWith(
      store,
      <EventComparison createEngine={engine} onRun={vi.fn()} />,
    );
    await screen.findByRole("table", { name: "Saved events side by side" });
    act(() => store.getState().setHorizon("2050"));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Comparing the saved events…",
    );
    await screen.findByRole("table", { name: "Saved events side by side" });
    const a = direct(saved[0]!, "2050");
    expect(cell("groupLoss", 0)).toHaveTextContent(formatCrore(a.groupLoss));
  });

  it("one saved event asks for another; remove and run call the store / parent", () => {
    const store = makeStore(saved);
    const onRun = vi.fn();
    const create = vi.fn(engine);
    renderWith(store, <EventComparison createEngine={create} onRun={onRun} />);
    fireEvent.click(screen.getByRole("button", { name: "Run Chennai flood" }));
    expect(onRun).toHaveBeenCalledWith(saved[1]);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove Odisha cyclone from comparison",
      }),
    );
    expect(store.getState().savedEvents.map((e) => e.id)).toEqual(["b"]);
    expect(
      screen.getByText("Save one more event to compare."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("table", { name: "Saved events side by side" }),
    ).toBeNull();
  });

  it("shows an engine failure", async () => {
    const store = makeStore(saved);
    const failing = () => ({
      engine: { run: () => Promise.reject(new Error("worker died")) },
      terminate: vi.fn(),
    });
    renderWith(
      store,
      <EventComparison createEngine={failing} onRun={vi.fn()} />,
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "The comparison could not run: worker died",
      ),
    );
  });

  it("no saved events: says so and starts no worker", () => {
    const create = vi.fn(engine);
    renderWith(
      makeStore(),
      <EventComparison createEngine={create} onRun={vi.fn()} />,
    );
    expect(screen.getByText("No saved events yet.")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });
});

describe("Event simulator: saving and running saved events", () => {
  it("saves the running event once, then loads a saved event back into the form", () => {
    const store = makeStore();
    renderWith(store, <EventSimulator createEngine={engine} />);
    expect(
      screen.queryByRole("button", { name: "Save for comparison" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Odisha coast cyclone" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run event" }));
    const save = screen.getByRole("button", { name: "Save for comparison" });
    fireEvent.click(save);
    expect(screen.getByText("Saved for comparison.")).toBeInTheDocument();
    expect(save).toBeDisabled();
    expect(store.getState().savedEvents).toHaveLength(1);
    expect(store.getState().savedEvents[0]!.name).toBe("Odisha coast cyclone");

    fireEvent.click(screen.getByRole("button", { name: "Back to chronic" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Chennai urban flood" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Run Odisha coast cyclone" }),
    );
    expect(store.getState().event).toMatchObject({
      name: "Odisha coast cyclone",
      peril: "cyclone",
    });
    expect(
      screen.getByRole("heading", { name: /^In the footprint/ }),
    ).toHaveTextContent("7 districts");
    expect(
      screen.getByRole("button", { name: "This event is running" }),
    ).toBeDisabled();
  });

  it("refuses a fourth event", () => {
    const store = makeStore([
      { ...saved[0]!, intensity: 70 },
      saved[1]!,
      {
        id: "c",
        name: "Heat",
        peril: "heat",
        intensity: 90,
        footprint: ["568"],
      },
    ]);
    renderWith(store, <EventSimulator createEngine={engine} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Odisha coast cyclone" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Run event" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Save for comparison" }),
    );
    expect(
      screen.getByText("3 events are saved: remove one to save another."),
    ).toBeInTheDocument();
  });
});
