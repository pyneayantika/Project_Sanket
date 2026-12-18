/** Backtest Lab store slice (ROADMAP 4.5.5, 4.5.5b): lazy load, settings, the user's DPD history. */
import { describe, expect, it, vi } from "vitest";
import { DATA_FILES } from "@/config";
import { DEFAULT_STRESS_SETTINGS } from "@/engine/backtest";
import { backtestFixture } from "@/lib/__tests__/backtest-fixture";
import {
  createAppStore,
  DEFAULT_BACKTEST_SETTINGS,
  DEFAULT_BUSINESS_CASE_SETTINGS,
  selectBacktestDataMode,
  selectDataMode,
} from "@/store/app-store";
import { loan } from "@/engine/__tests__/fixtures";
import type { Fetcher } from "@/data/loaders";

const { data } = backtestFixture();
const header = "entity,segment,district_code,month,exposure_inr,dpd30_rate";
const csv = [header, ...data.dpd.map((r) => Object.values(r).join(","))].join(
  "\n",
);

function fetcher(over: Record<string, string | number> = {}): Fetcher {
  return vi.fn(async (url: string) => {
    const o = over[url];
    if (typeof o === "number") return new Response("", { status: o });
    if (typeof o === "string") return new Response(o);
    if (url === DATA_FILES.hazardDailyEvents)
      return new Response(JSON.stringify(data.events));
    if (url === DATA_FILES.demoDpd) return new Response(csv);
    return new Response("", { status: 404 });
  });
}

describe("backtest store slice", () => {
  it("starts idle with the default preset and stress settings", () => {
    const s = createAppStore().getState();
    expect(s.backtestLoad).toEqual({ status: "idle" });
    expect(s.backtestData).toBeNull();
    expect(s.backtestSettings).toEqual({
      presetId: "heat_2024",
      stress: DEFAULT_STRESS_SETTINGS,
    });
    expect(DEFAULT_BACKTEST_SETTINGS.presetId).toBe("heat_2024");
  });

  it("loads both files once", async () => {
    const store = createAppStore();
    const f = fetcher();
    await store.getState().loadBacktestData(f);
    const s = store.getState();
    expect(s.backtestLoad).toEqual({ status: "ready" });
    expect(s.backtestData!.events.windows.map((w) => w.id)).toEqual([
      "heat_2024",
      "chennai_floods_2023",
    ]);
    expect(s.backtestData!.dpd).toEqual(data.dpd);
    await store.getState().loadBacktestData(f);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("uses the loader it is given (the Lab's worker loader, 4.6)", async () => {
    const store = createAppStore();
    const files = { events: data.events, dpd: data.dpd };
    const load = vi.fn(async () => files);
    await store.getState().loadBacktestData(undefined, load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(store.getState().backtestData).toEqual(files);
  });

  it("reports a failed load and can retry", async () => {
    const store = createAppStore();
    await store
      .getState()
      .loadBacktestData(fetcher({ [DATA_FILES.demoDpd]: 500 }));
    const s = store.getState().backtestLoad;
    expect(s.status).toBe("error");
    expect(s.status === "error" && s.error.message).toMatch(/HTTP 500/);
    await store.getState().loadBacktestData(fetcher());
    expect(store.getState().backtestLoad.status).toBe("ready");
  });

  it("stores the Lab's settings", () => {
    const store = createAppStore();
    const next = {
      presetId: "chennai_floods_2023" as const,
      stress: { ...DEFAULT_STRESS_SETTINGS, thresholdPp: 2 },
    };
    store.getState().setBacktestSettings(next);
    expect(store.getState().backtestSettings).toEqual(next);
  });

  it("holds the user's DPD history with its own data label, apart from the portfolio's", () => {
    const store = createAppStore();
    expect(selectBacktestDataMode(store.getState())).toBe("demo");
    const upload = {
      rows: data.dpd,
      fileName: "dpd.csv",
      months: 24,
      evaluatedMonths: 12,
    };
    store.getState().setBacktestUpload(upload);
    expect(store.getState().backtestUpload).toBe(upload);
    expect(selectBacktestDataMode(store.getState())).toBe("your-data");
    expect(selectDataMode(store.getState())).toBe("demo");
    store.getState().clearBacktestUpload();
    expect(store.getState().backtestUpload).toBeNull();
    expect(selectBacktestDataMode(store.getState())).toBe("demo");
  });

  it('"Clear my data" drops the DPD history as well as the portfolio', () => {
    const store = createAppStore();
    store
      .getState()
      .setUpload({ loans: [loan()], policies: [], fileName: "p.csv" });
    store.getState().setBacktestUpload({
      rows: data.dpd,
      fileName: "dpd.csv",
      months: 24,
      evaluatedMonths: 12,
    });
    store.getState().clearUpload();
    expect(store.getState().upload).toBeNull();
    expect(store.getState().backtestUpload).toBeNull();
  });

  it("keeps the Lab's last hit rate until the DPD history changes", () => {
    const store = createAppStore();
    const recall = {
      recall: 0.7,
      method: "acute" as const,
      dataMode: "demo" as const,
      eventLabel: "x",
    };
    const upload = {
      rows: [],
      fileName: "d.csv",
      months: 24,
      evaluatedMonths: 12,
    };
    store.getState().setLabRecall(recall);
    expect(store.getState().labRecall).toBe(recall);
    store.getState().setBacktestUpload(upload);
    expect(store.getState().labRecall).toBeNull();
    store.getState().setLabRecall(recall);
    store.getState().clearBacktestUpload();
    expect(store.getState().labRecall).toBeNull();
    store.getState().setLabRecall(recall);
    store.getState().clearUpload();
    expect(store.getState().labRecall).toBeNull();
  });

  it("holds the Business Case inputs and resets them (4.5.7)", () => {
    const store = createAppStore();
    expect(store.getState().businessCase).toEqual(
      DEFAULT_BUSINESS_CASE_SETTINGS,
    );
    expect(DEFAULT_BUSINESS_CASE_SETTINGS.values.exposedPremiumInr).toBe(5e9);
    expect(DEFAULT_BUSINESS_CASE_SETTINGS.levers.greenGrowth).toBe(false);
    store.getState().setBusinessCase({
      ...DEFAULT_BUSINESS_CASE_SETTINGS,
      case: "optimistic",
    });
    expect(store.getState().businessCase.case).toBe("optimistic");
    store.getState().resetBusinessCase();
    expect(store.getState().businessCase.case).toBe("base");
  });
});
