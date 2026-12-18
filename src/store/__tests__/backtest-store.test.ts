/** Backtest Lab store slice (ROADMAP 4.5.5): lazy load of the event windows and DPD, settings. */
import { describe, expect, it, vi } from "vitest";
import { DATA_FILES } from "@/config";
import { DEFAULT_STRESS_SETTINGS } from "@/engine/backtest";
import { backtestFixture } from "@/lib/__tests__/backtest-fixture";
import { createAppStore, DEFAULT_BACKTEST_SETTINGS } from "@/store/app-store";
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
});
