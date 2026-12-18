/** Export page and board summary (ROADMAP 4.5, PRD M11). */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import readXlsxFile from "read-excel-file/universal-single-thread";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { BoardSummary, ExportView } from "@/components/export";
import { DISCLAIMER, METHODOLOGY_VERSION, RUPEES_PER_CRORE } from "@/config";
import { runEngine } from "@/engine";
import { districtHazard, loan, policy } from "@/engine/__tests__/fixtures";
import { createAppStore } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";
import { engineApi } from "@/workers/engine-api";

const cr = RUPEES_PER_CRORE;
const hazard = ["301", "302"].map((c, i) => ({
  ...districtHazard(c, { heat: 80, rain: 80, cyclone: 80 }),
  district_name: `Town ${i + 1}`,
  state_name: "S",
}));
const demo = {
  loans: [
    loan({ district_code: "301", ead_inr: 40 * cr }),
    loan({
      loan_id: "L2",
      entity: "HFC",
      segment: "HFC_HOME",
      district_code: "302",
      ead_inr: 60 * cr,
      secured: true,
    }),
  ],
  policies: [policy({ district_code: "301", sum_insured_inr: 20 * cr })],
};

function storeWithResults() {
  const store = createAppStore({ load: { status: "ready" }, hazard, demo });
  const input = store.getState().engineInput("2026-12-18T00:00:00Z")!;
  store.setState({ results: { status: "ready", output: runEngine(input) } });
  return store;
}

const wrap = (store: ReturnType<typeof createAppStore>, ui: ReactNode) =>
  render(<AppStoreProvider store={store}>{ui}</AppStoreProvider>);

const engine = () => ({ engine: engineApi, terminate: vi.fn() });

describe("ExportView", () => {
  it("waits for results before offering the workbook", () => {
    wrap(
      createAppStore({ load: { status: "ready" }, hazard, demo }),
      <ExportView save={vi.fn()} />,
    );
    expect(
      screen.getByRole("button", { name: "Download Excel" }),
    ).toBeDisabled();
    expect(screen.getByText("Waiting for results…")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open the board summary" }),
    ).toHaveAttribute("href", "/export/board");
  });

  it("saves an .xlsx with the five sheets and the disclaimer", async () => {
    const save = vi.fn();
    wrap(storeWithResults(), <ExportView save={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Download Excel" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [blob, name] = save.mock.calls[0]! as [Blob, string];
    expect(name).toMatch(/^sanket-\d{4}-\d{2}-\d{2}\.xlsx$/);
    const sheets = await readXlsxFile(await blob.arrayBuffer());
    expect(sheets.map((s) => s.sheet)).toEqual([
      "Metadata",
      "Districts",
      "Segments",
      "Entities",
      "Assumptions",
    ]);
    const metadata = sheets[0]!.data.flat();
    expect(metadata).toContain(METHODOLOGY_VERSION);
    expect(metadata).toContain("DEMO · synthetic data");
    expect(metadata).toContain(DISCLAIMER);
    expect(screen.getByText(`Saved ${name}.`)).toBeInTheDocument();
  });

  it("reports a failure to write", async () => {
    const save = vi.fn(() => {
      throw new Error("disk full");
    });
    wrap(storeWithResults(), <ExportView save={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Download Excel" }));
    await screen.findByText("The workbook could not be written: disk full");
  });
});

describe("BoardSummary", () => {
  it("two pages, each with the disclaimer, version, data mode and assumptions", async () => {
    const store = storeWithResults();
    wrap(store, <BoardSummary createEngine={engine} />);
    await screen.findByText("Summary ready.");
    const pages = [1, 2].map((n) =>
      screen.getByRole("region", {
        name: n === 1 ? /^Group climate risk/ : "Event result",
      }),
    );
    for (const p of pages) {
      expect(p).toHaveTextContent(DISCLAIMER);
      expect(p).toHaveTextContent(`Methodology ${METHODOLOGY_VERSION}`);
      expect(p).toHaveTextContent("DEMO · synthetic data");
      expect(p).toHaveTextContent("Default assumptions");
      expect(p).toHaveTextContent(/\d{4}-\d{2}-\d{2}/);
    }
    expect(pages[0]).toHaveTextContent(
      "Group climate risk: Baseline (observed)",
    );
    expect(
      within(pages[0]!).getByRole("table", { name: "Board summary by entity" }),
    ).toBeInTheDocument();
    expect(pages[1]).toHaveTextContent("No event is running.");
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });

  it("page 1 stays chronic while an event runs; page 2 shows the event and actions", async () => {
    const store = storeWithResults();
    act(() =>
      store
        .getState()
        .setEvent({
          name: "Test flood",
          peril: "rain",
          intensity: 85,
          footprint: ["301", "302"],
        }),
    );
    wrap(store, <BoardSummary createEngine={engine} />);
    await screen.findByText("Summary ready.");
    const p1 = screen.getByRole("region", { name: /^Group climate risk/ });
    expect(p1).toHaveTextContent("AAL insurance");
    const chronic = runEngine(store.getState().chronicInput("x")!);
    expect(p1).toHaveTextContent(`₹${(chronic.group.loss / cr).toFixed(2)} cr`);
    const p2 = screen.getByRole("region", { name: "Event result" });
    expect(p2).toHaveTextContent(
      "Test flood: Rain, intensity 85 (Red: Extremely heavy rain), 2 districts.",
    );
    expect(p2).toHaveTextContent(
      "Prepare moratorium / restructuring readiness",
    );
    expect(p2).toHaveTextContent("reserve basis");
  });

  it("Download PDF prints", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    wrap(storeWithResults(), <BoardSummary createEngine={engine} />);
    await screen.findByText("Summary ready.");
    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(print).toHaveBeenCalledOnce();
  });

  it("shows an engine failure", async () => {
    const failing = () => ({
      engine: { run: () => Promise.reject(new Error("worker died")) },
      terminate: vi.fn(),
    });
    wrap(storeWithResults(), <BoardSummary createEngine={failing} />);
    await screen.findByText("The summary could not be prepared: worker died");
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
  });
});
