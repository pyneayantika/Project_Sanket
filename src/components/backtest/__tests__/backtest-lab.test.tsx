/** Backtest Lab and slide (ROADMAP 4.5.5, 4.5.5b, PRD M12, METHODOLOGY §12 v0.12). */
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
import { BacktestLab, BacktestSlide } from "@/components/backtest";
import { BACKTEST_TEXT, DISCLAIMER, METHODOLOGY_VERSION } from "@/config";
import { eventSeries, runBacktest } from "@/engine/backtest";
import { backtestInputs, metricRows } from "@/lib/backtest-lab";
import { backtestFixture } from "@/lib/__tests__/backtest-fixture";
import { createAppStore } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";
import { engineApi } from "@/workers/engine-api";
import { createUploadApi } from "@/workers/upload-api";
import type { DpdRow } from "@/data/schemas";

function storeWithData() {
  const { data, hazard } = backtestFixture();
  return createAppStore({
    load: { status: "ready" },
    hazard,
    backtestData: data,
    backtestLoad: { status: "ready" },
    // The map's boundaries are not needed here; "loading" keeps it from fetching.
    boundariesLoad: { status: "loading" },
  });
}

const wrap = (store: ReturnType<typeof createAppStore>, ui: ReactNode) =>
  render(<AppStoreProvider store={store}>{ui}</AppStoreProvider>);

const engine = () => ({ engine: engineApi, terminate: vi.fn() });

describe("BacktestLab", () => {
  it("shows the method-demo banner and the synthetic-data line before any result", () => {
    wrap(storeWithData(), <BacktestLab createEngine={engine} />);
    const note = screen.getByRole("note", { name: "Method demo" });
    expect(note).toHaveTextContent(BACKTEST_TEXT.methodDemoBanner);
    expect(note).toHaveTextContent(BACKTEST_TEXT.syntheticNote);
  });

  it("runs both methods side by side with roles, rules, cut-offs and headlines", async () => {
    wrap(storeWithData(), <BacktestLab createEngine={engine} />);
    await screen.findByRole("heading", { name: /two methods side by side/ });
    const chronic = screen.getByRole("region", { name: "Chronic score" });
    const acute = screen.getByRole("region", { name: "Early warning" });
    expect(chronic).toHaveTextContent(BACKTEST_TEXT.methodRoles.chronic);
    expect(acute).toHaveTextContent(BACKTEST_TEXT.methodRoles.acute);
    expect(chronic).toHaveTextContent(
      "Flags dated 1 Apr 2024, from 1991–2020 climatology only",
    );
    expect(acute).toHaveTextContent("first 3 May 2024, last 8 May 2024");
    expect(acute).toHaveTextContent(
      "3 or more days at or above 42 °C within 14 days",
    );

    const { data, hazard } = backtestFixture();
    const r = runBacktest({
      method: "acute",
      seasonStart: "2024-04-01",
      series: eventSeries(data.events, "heat_2024"),
      acuteRule: { threshold: 42, minDays: 3, spanDays: 14 },
      hazard,
      dpd: data.dpd,
    });
    expect(acute).toHaveTextContent(r.headline);
    const matrix = within(acute).getByRole("table");
    expect(
      within(matrix)
        .getAllByRole("cell")
        .map((c) => c.textContent),
    ).toEqual(["", "1Hit", "1False alarm", "1Miss", "1All clear"]);
  });

  it("shows metrics with their definitions and the segment breakdown", async () => {
    wrap(storeWithData(), <BacktestLab createEngine={engine} />);
    const table = await screen.findByRole("table", {
      name: "Backtest metrics for both methods, with definitions",
    });
    const lift = within(table).getByRole("row", { name: /^Lift/ });
    expect(lift).toHaveTextContent(BACKTEST_TEXT.definitions.lift);
    expect(
      within(table).getByRole("row", { name: /Hit rate \(recall\)/ }),
    ).toHaveTextContent("50.0%");
    expect(screen.getByRole("row", { name: /MSME/ })).toBeInTheDocument();
  });

  it("the map switch changes the listed outcomes; the list repeats the map", async () => {
    wrap(storeWithData(), <BacktestLab createEngine={engine} />);
    await screen.findByText(/Districts flagged or stressed/);
    expect(screen.getByRole("radio", { name: "Early warning" })).toBeChecked();
    const list = () =>
      screen.getByRole("table", { name: /districts that were flagged/ });
    expect(
      within(list()).getByRole("row", { name: /Alpha, North/ }),
    ).toHaveTextContent("Hit (flagged, then stressed) · flagged 3 May 2024");
    expect(screen.getByRole("list", { name: "Map legend" })).toHaveTextContent(
      "(1)",
    );
    fireEvent.click(screen.getByRole("radio", { name: "Chronic score" }));
    expect(
      within(list()).getByRole("row", { name: /Alpha, North/ }),
    ).toHaveTextContent("flagged 1 Apr 2024");
    expect(within(list()).queryByRole("row", { name: /Beta/ })).toBeNull();
  });

  it("command view (ADR-089): the tiles and key metrics follow the method switch and match the engine", async () => {
    const store = storeWithData();
    wrap(store, <BacktestLab createEngine={engine} />);
    const tiles = await screen.findByTestId("outcome-tiles");
    const { data, hazard } = backtestFixture();
    const inputs = backtestInputs(
      data,
      hazard,
      store.getState().assumptions,
      store.getState().backtestSettings,
    );
    const expected = {
      chronic: runBacktest(inputs.chronic),
      acute: runBacktest(inputs.acute),
    };
    const counts = () =>
      within(tiles)
        .getAllByRole("definition")
        .filter((_, i) => i % 2 === 0)
        .map((d) => Number(d.textContent));
    const m = expected.acute.metrics;
    expect(counts()).toEqual([m.tp, m.fn, m.fp, m.tn]);
    expect(within(tiles).getByText("Hits")).toBeInTheDocument();
    const metrics = screen.getByLabelText("Key metrics");
    const recall = metricRows(expected).find(
      (r) => r.label === "Hit rate (recall)",
    )!;
    expect(metrics).toHaveTextContent(`Hit rate (recall)${recall.acute}`);
    expect(
      screen.getByRole("heading", { name: "Outcomes: early warning" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Chronic score" }));
    const c = expected.chronic.metrics;
    expect(counts()).toEqual([c.tp, c.fn, c.fp, c.tn]);
    expect(metrics).toHaveTextContent(`Hit rate (recall)${recall.chronic}`);
    expect(
      screen.getByRole("heading", { name: "Outcomes: chronic score" }),
    ).toBeInTheDocument();
  });

  it("editing the stress definition reruns; an out-of-range value is flagged and not used", async () => {
    const store = storeWithData();
    wrap(store, <BacktestLab createEngine={engine} />);
    await screen.findByRole("heading", { name: /two methods side by side/ });
    const tau = screen.getByLabelText("Stress: DPD30+ rise of at least (pp)");
    fireEvent.change(tau, { target: { value: "9" } });
    expect(tau).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Enter 0.5 to 5")).toBeInTheDocument();
    expect(store.getState().backtestSettings.stress.thresholdPp).toBe(1.5);
    fireEvent.change(tau, { target: { value: "2.5" } });
    expect(store.getState().backtestSettings.stress.thresholdPp).toBe(2.5);
    // A 2 pp rise no longer counts: no district is stressed.
    await waitFor(() =>
      expect(
        screen.getByRole("region", { name: "Early warning" }),
      ).toHaveTextContent(BACKTEST_TEXT.noStress),
    );
    fireEvent.change(screen.getByLabelText("Watch from month"), {
      target: { value: "3" },
    });
    expect(store.getState().backtestSettings.stress).toMatchObject({
      windowStartMonth: 3,
      windowEndMonth: 3,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Reset stress to defaults" }),
    );
    expect(store.getState().backtestSettings.stress).toEqual({
      thresholdPp: 1.5,
      windowStartMonth: 1,
      windowEndMonth: 3,
      exposureShare: 0.05,
    });
    expect(tau).toHaveValue(1.5);
  });

  it("switching the event preset reruns on that window", async () => {
    const store = storeWithData();
    wrap(store, <BacktestLab createEngine={engine} />);
    await screen.findByRole("heading", { name: /North India heatwave 2024/ });
    fireEvent.change(screen.getByLabelText("Event"), {
      target: { value: "chennai_floods_2023" },
    });
    await screen.findByRole("heading", { name: /Chennai floods Dec 2023/ });
    expect(
      screen.getByRole("region", { name: "Early warning" }),
    ).toHaveTextContent("1 or more days at or above 115.6 mm of rain");
  });

  it("loads its data on mount and reports load and run failures", async () => {
    const { hazard } = backtestFixture();
    const store = createAppStore({
      load: { status: "ready" },
      hazard,
      backtestLoad: {
        status: "error",
        error: { kind: "network", message: "offline" },
      },
    });
    const loadSpy = vi.fn(async () => {});
    store.setState({ loadBacktestData: loadSpy });
    wrap(store, <BacktestLab createEngine={engine} />);
    expect(loadSpy).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "The backtest data could not be loaded (offline).",
    );

    const failing = () => ({
      engine: {
        backtest: () => {
          throw new Error("boom");
        },
      },
      terminate: vi.fn(),
    });
    wrap(storeWithData(), <BacktestLab createEngine={failing} />);
    expect(
      await screen.findByText("The backtest could not run (boom)."),
    ).toBeInTheDocument();
  });

  it("records the early-warning hit rate for the Business Case", async () => {
    const store = storeWithData();
    wrap(store, <BacktestLab createEngine={engine} />);
    await screen.findByRole("heading", { name: /two methods side by side/ });
    await waitFor(() =>
      expect(store.getState().labRecall).toEqual({
        recall: 0.5,
        method: "acute",
        dataMode: "demo",
        eventLabel: "North India heatwave 2024",
      }),
    );
  });

  it("links to the slide", async () => {
    wrap(storeWithData(), <BacktestLab createEngine={engine} />);
    expect(
      await screen.findByRole("link", { name: "Export slide" }),
    ).toHaveAttribute("href", "/backtest/slide");
  });
});

describe("BacktestSlide", () => {
  it("prints one slide with the banner, both methods, notes, disclaimer and stamp", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const store = storeWithData();
    store.getState().setBacktestSettings({
      ...store.getState().backtestSettings,
      stress: { ...store.getState().backtestSettings.stress, thresholdPp: 1.8 },
    });
    wrap(store, <BacktestSlide createEngine={engine} />);
    const slide = await screen.findByRole("region", {
      name: /North India heatwave 2024: would Sanket have flagged/,
    });
    expect(
      within(slide).getByRole("note", { name: "Method demo" }),
    ).toBeInTheDocument();
    expect(
      within(slide).getByRole("region", { name: "Chronic score" }),
    ).toHaveTextContent(BACKTEST_TEXT.methodRoles.chronic);
    expect(
      within(slide).getByRole("region", { name: "Early warning" }),
    ).toHaveTextContent("1 hits · 1 misses · 1 false alarms · 1 all clear");
    expect(
      within(slide).getByRole("region", { name: "Method notes" }),
    ).toHaveTextContent("DPD30+ up by at least 1.8 pp");
    expect(slide).toHaveTextContent("after 1 Apr 2024");
    expect(slide).toHaveTextContent(DISCLAIMER);
    expect(slide).toHaveTextContent(
      new RegExp(
        `Methodology ${METHODOLOGY_VERSION} · DEMO · synthetic data · Default assumptions`,
      ),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    });
    expect(print).toHaveBeenCalled();
    print.mockRestore();
  });

  it("waits for the run before offering the PDF", () => {
    const { hazard } = backtestFixture();
    const store = createAppStore({
      load: { status: "ready" },
      hazard,
      backtestLoad: { status: "loading" },
    });
    wrap(store, <BacktestSlide createEngine={engine} />);
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Running the backtest…",
    );
  });
});

const DPD_HEADER = "entity,segment,district_code,month,exposure_inr,dpd30_rate";

function dpdFile(rows: readonly DpdRow[], name = "my-dpd.csv"): File {
  const text = [
    DPD_HEADER,
    ...rows.map((r) =>
      [
        r.entity,
        r.segment,
        r.district_code,
        r.month,
        r.exposure_inr,
        r.dpd30_rate,
      ].join(","),
    ),
  ].join("\n");
  const bytes = new TextEncoder().encode(text);
  const file = new File([bytes], name);
  Object.defineProperty(file, "arrayBuffer", {
    value: () => Promise.resolve(bytes.slice().buffer),
  });
  return file;
}

describe("BacktestLab: your DPD history (4.5.5b)", () => {
  const uploadWorker = () => ({
    upload: createUploadApi(),
    terminate: vi.fn(),
  });

  it("uploads, reports, switches the Lab to YOUR DATA, reruns on it and clears back", async () => {
    const store = storeWithData();
    wrap(
      store,
      <BacktestLab createEngine={engine} createUploadWorker={uploadWorker} />,
    );
    await screen.findByRole("heading", { name: /two methods side by side/ });

    // District 2 (the false alarm on the demo history) is stressed in June 2024 in "my" book.
    const mine = backtestFixture().data.dpd.map((r) =>
      r.district_code === "2" && r.month === "2024-06"
        ? { ...r, dpd30_rate: 0.04 }
        : r,
    );
    fireEvent.change(screen.getByLabelText(/Choose a file/), {
      target: { files: [dpdFile(mine)] },
    });
    await screen.findByText("Validation report: my-dpd.csv");
    expect(screen.getByText("24 (12)")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Use this DPD history (96 rows)" }),
      );
    });

    const note = screen.getByRole("note", { name: "Your data" });
    expect(note).toHaveTextContent(BACKTEST_TEXT.yourDataBanner);
    expect(note).toHaveTextContent(BACKTEST_TEXT.portfolioNote);
    expect(screen.queryByRole("note", { name: "Method demo" })).toBeNull();
    expect(store.getState().backtestUpload).toMatchObject({
      fileName: "my-dpd.csv",
      months: 24,
      evaluatedMonths: 12,
    });
    expect(
      screen.getByText(/from my-dpd.csv: 96 rows, 24 months/),
    ).toBeInTheDocument();

    await waitFor(() => {
      const acute = screen.getByRole("region", { name: "Early warning" });
      expect(
        within(within(acute).getByRole("table"))
          .getAllByRole("cell")
          .map((c) => c.textContent),
      ).toEqual(["", "2Hit", "0False alarm", "1Miss", "1All clear"]);
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Clear my DPD history" }),
    );
    expect(store.getState().backtestUpload).toBeNull();
    expect(
      screen.getByRole("note", { name: "Method demo" }),
    ).toBeInTheDocument();
  });

  it("refuses a history too short for a year-on-year comparison", async () => {
    wrap(
      storeWithData(),
      <BacktestLab createEngine={engine} createUploadWorker={uploadWorker} />,
    );
    const short = backtestFixture().data.dpd.filter((r) => r.month < "2024-01");
    fireEvent.change(screen.getByLabelText(/Choose a file/), {
      target: { files: [dpdFile(short)] },
    });
    await screen.findByText("Validation report: my-dpd.csv");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "no month with the same month a year earlier",
    );
    expect(
      screen.getByRole("button", { name: /Use this DPD history/ }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel this file" }));
    expect(screen.getByLabelText(/Choose a file/)).toBeInTheDocument();
  });

  it("asks for a column match when the headers differ, and blocks personal data", async () => {
    wrap(
      storeWithData(),
      <BacktestLab createEngine={engine} createUploadWorker={uploadWorker} />,
    );
    const text = `${DPD_HEADER},borrower_name\nNBFC,NBFC_MSME,1,2023-01,100,0.02,x`;
    const bytes = new TextEncoder().encode(text);
    const file = new File([bytes], "named.csv");
    Object.defineProperty(file, "arrayBuffer", {
      value: () => Promise.resolve(bytes.slice().buffer),
    });
    fireEvent.change(screen.getByLabelText(/Choose a file/), {
      target: { files: [file] },
    });
    await screen.findByText(/Match the columns of named.csv/);
    expect(screen.queryByLabelText("This file is")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Blocked for privacy: borrower_name",
    );
  });

  it("stamps the slide with the Lab's YOUR DATA label", async () => {
    const store = storeWithData();
    store.getState().setBacktestUpload({
      rows: backtestFixture().data.dpd,
      fileName: "my-dpd.csv",
      months: 24,
      evaluatedMonths: 12,
    });
    wrap(store, <BacktestSlide createEngine={engine} />);
    const slide = await screen.findByRole("region", {
      name: /would Sanket have flagged/,
    });
    expect(
      within(slide).getByRole("note", { name: "Your data" }),
    ).toBeInTheDocument();
    expect(slide).toHaveTextContent(
      `Methodology ${METHODOLOGY_VERSION} · YOUR DATA · processed in your browser only`,
    );
  });
});
