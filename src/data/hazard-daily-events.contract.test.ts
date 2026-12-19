// @vitest-environment node
/**
 * Data contract for public/data/hazard_daily_events.v0.1.json (ROADMAP 1.8, DATA.md §3.6).
 * Every day record carries its date, in order, so the backtest can drop anything after
 * `as_of` (METHODOLOGY §12.1). Nulls only for the islands with no IMD cell (ADR-023).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { METHODOLOGY_VERSION } from "@/config";

type Day = { date: string; values: (number | null)[] };
type Window = {
  id: string;
  peril: string;
  variable: string;
  start: string;
  end: string;
  days: Day[];
};

const dataDir = path.resolve(import.meta.dirname, "../../public/data");
const events = JSON.parse(
  readFileSync(path.join(dataDir, "hazard_daily_events.v0.1.json"), "utf-8"),
) as {
  methodology_version: string;
  district_codes: string[];
  inherited_from: Record<string, string[]>;
  windows: Window[];
  monthly_hot_days: {
    months: { month: string; values: (number | null)[] }[];
    climatology_1991_2020: { month: string; values: (number | null)[] }[];
  };
};
const hazard = JSON.parse(
  readFileSync(path.join(dataDir, "hazard_scores.v0.1.json"), "utf-8"),
) as {
  districts: { district_code: string; inherited_from: string[] | null }[];
};

/** Islands with no IMD cell within one grid step, per variable. */
const NULL_ALLOWED: Record<string, string[]> = {
  tmax: ["602", "603", "632"],
  rain: ["553", "602", "603", "632"],
};

const codes = events.district_codes;
const position = new Map(codes.map((code, index) => [code, index]));

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

describe("hazard_daily_events.v0.1.json", { timeout: 30_000 }, () => {
  it("matches the methodology version and the hazard file's districts", () => {
    expect(events.methodology_version).toBe(METHODOLOGY_VERSION);
    expect([...codes].sort()).toEqual(
      hazard.districts.map((row) => row.district_code).sort(),
    );
    const inherited = Object.fromEntries(
      hazard.districts
        .filter((row) => row.inherited_from !== null)
        .map((row) => [row.district_code, row.inherited_from]),
    );
    expect(events.inherited_from).toEqual(inherited);
  });

  it("has the two event windows with one record per consecutive day", () => {
    expect(events.windows.map((window) => window.id)).toEqual([
      "heat_2024",
      "chennai_floods_2023",
    ]);
    for (const window of events.windows) {
      expect(window.days[0]?.date).toBe(window.start);
      expect(window.days.at(-1)?.date).toBe(window.end);
      window.days.forEach((day, index) => {
        expect(day.date).toBe(addDays(window.start, index));
        expect(day.values).toHaveLength(codes.length);
      });
    }
  });

  it("supports the point-in-time filter: records up to as_of never include a later date", () => {
    for (const window of events.windows) {
      for (let index = 0; index < window.days.length; index += 7) {
        const asOf = window.days[index]?.date ?? "";
        const kept = window.days.filter((day) => day.date <= asOf);
        expect(kept).toHaveLength(index + 1);
        expect(kept.every((day) => day.date <= asOf)).toBe(true);
      }
    }
  });

  it("has nulls only for the approved islands, and plausible values elsewhere", () => {
    for (const window of events.windows) {
      const allowed = NULL_ALLOWED[window.variable] ?? [];
      const [low, high] = window.variable === "tmax" ? [0, 55] : [0, 1000];
      for (const day of window.days) {
        day.values.forEach((value, index) => {
          const code = codes[index] ?? "";
          if (value === null) {
            expect(allowed).toContain(code);
          } else {
            expect(value).toBeGreaterThanOrEqual(low);
            expect(value).toBeLessThanOrEqual(high);
          }
        });
      }
    }
  });

  it("gives inherited districts the mean of their parents", () => {
    for (const window of events.windows) {
      for (const day of window.days) {
        for (const [code, parents] of Object.entries(events.inherited_from)) {
          const values = parents.map(
            (parent) => day.values[position.get(parent) ?? -1] ?? null,
          );
          const own = day.values[position.get(code) ?? -1] ?? null;
          if (values.includes(null)) {
            expect(own).toBeNull();
            continue;
          }
          const mean =
            (values as number[]).reduce((sum, value) => sum + value, 0) /
            values.length;
          expect(Math.abs((own ?? Number.NaN) - mean)).toBeLessThanOrEqual(
            0.051,
          );
        }
      }
    }
  });

  it("has 24 months of hot days for 2023–2024 and 12 climatology months", () => {
    expect(events.monthly_hot_days.months.map((row) => row.month)).toEqual(
      [2023, 2024].flatMap((year) =>
        Array.from(
          { length: 12 },
          (_, month) => `${year}-${String(month + 1).padStart(2, "0")}`,
        ),
      ),
    );
    expect(events.monthly_hot_days.climatology_1991_2020).toHaveLength(12);
    for (const row of [
      ...events.monthly_hot_days.months,
      ...events.monthly_hot_days.climatology_1991_2020,
    ]) {
      expect(row.values).toHaveLength(codes.length);
      for (const value of row.values) {
        if (value !== null) {
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(31);
        }
      }
    }
  });
});
