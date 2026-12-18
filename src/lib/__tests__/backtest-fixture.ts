/**
 * Small Backtest Lab fixture (ROADMAP 4.5.5): 4 districts, both preset windows, 24 months of
 * DPD. Early warning (heat 2024): 1 flagged 3 May and stressed in June (hit), 2 flagged 8 May
 * and not stressed (false alarm), 3 stressed in June, not flagged (miss), 4 neither (all clear).
 * Chronic: 1 and 3 score Amber or Red at baseline; 2 and 4 Green. Synthetic only.
 */
import { addMonths } from "@/engine/backtest";
import { districtHazard } from "@/engine/__tests__/fixtures";
import type { DistrictHazard, DpdRow } from "@/data/schemas";
import { METHODOLOGY_VERSION } from "@/config";
import type { BacktestData } from "@/store/app-store";

const CODES = ["1", "2", "3", "4"];

function days(
  start: string,
  n: number,
  value: (day: number, district: number) => number | null,
) {
  const first = Date.parse(`${start}T00:00:00Z`) / 86_400_000;
  return Array.from({ length: n }, (_, d) => ({
    date: new Date((first + d) * 86_400_000).toISOString().slice(0, 10),
    values: CODES.map((_, i) => value(d, i)),
  }));
}

function dpd(code: string, stressedMonth: string | null): DpdRow[] {
  return Array.from({ length: 24 }, (_, i) => {
    const month = addMonths("2023-01", i);
    return {
      entity: "NBFC",
      segment: "NBFC_MSME",
      district_code: code,
      month,
      exposure_inr: 1_000_000,
      dpd30_rate: month === stressedMonth ? 0.04 : 0.02,
    };
  });
}

export function backtestFixture(): {
  data: BacktestData;
  hazard: DistrictHazard[];
} {
  const events: BacktestData["events"] = {
    methodology_version: METHODOLOGY_VERSION,
    source: "test",
    point_in_time_rule: "test",
    district_codes: CODES,
    inherited_from: {},
    windows: [
      {
        id: "heat_2024",
        label: "North India heatwave 2024",
        peril: "heat",
        variable: "tmax",
        unit: "degC",
        start: "2024-05-01",
        end: "2024-05-10",
        chronic_flag_date: "2024-04-01",
        nearest_cell_fills: {},
        days: days("2024-05-01", 10, (d, i) =>
          (i === 0 && d < 3) || (i === 1 && d >= 5 && d < 8) ? 45 : 30,
        ),
      },
      {
        id: "chennai_floods_2023",
        label: "Chennai floods Dec 2023",
        peril: "rain",
        variable: "rain",
        unit: "mm/day",
        start: "2023-12-01",
        end: "2023-12-05",
        chronic_flag_date: "2023-10-01",
        nearest_cell_fills: {},
        days: days("2023-12-01", 5, (d, i) => (i === 2 && d === 3 ? 200 : 0)),
      },
    ],
    monthly_hot_days: {
      threshold_c: 40,
      unit: "days",
      definition: "test",
      months: [],
      climatology_1991_2020: [],
    },
  };
  return {
    data: {
      events,
      dpd: [
        ...dpd("1", "2024-06"),
        ...dpd("2", null),
        ...dpd("3", "2024-06"),
        ...dpd("4", null),
      ],
    },
    hazard: [
      {
        ...districtHazard("1", { heat: 80, rain: 50, cyclone: 50 }),
        district_name: "Alpha",
        state_name: "North",
      },
      {
        ...districtHazard("2", { heat: 10, rain: 10, cyclone: 10 }),
        district_name: "Beta",
        state_name: "North",
      },
      {
        ...districtHazard("3", { heat: 60, rain: 60, cyclone: 60 }),
        district_name: "Gamma",
        state_name: "South",
      },
      {
        ...districtHazard("4", { heat: 10, rain: 10, cyclone: 10 }),
        district_name: "Delta",
        state_name: "South",
      },
    ],
  };
}
