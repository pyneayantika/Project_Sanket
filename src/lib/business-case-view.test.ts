/** Business Case view model (ROADMAP 4.5.7, PRD M13, METHODOLOGY §13). */
import { describe, expect, it } from "vitest";
import {
  BUSINESS_CASE_EXAMPLE,
  BUSINESS_CASE_FIELDS,
  BUSINESS_CASE_LINK_TEXT,
} from "@/config";
import { businessCase } from "@/engine/business-case";
import {
  businessCaseInput,
  displayValue,
  FIELD_KEYS,
  fieldsIn,
  fieldSource,
  kpis,
  leverRows,
  parseField,
  paybackText,
  recallLinkView,
  roiText,
  unitLabel,
} from "@/lib/business-case-view";
import {
  DEFAULT_BUSINESS_CASE_SETTINGS,
  type BusinessCaseSettings,
  type LabRecall,
} from "@/store/app-store";

const dEcl = BUSINESS_CASE_EXAMPLE.climateCreditCostInr;
const run = (
  s: BusinessCaseSettings = DEFAULT_BUSINESS_CASE_SETTINGS,
  r: LabRecall | null = null,
) => businessCase(businessCaseInput(s, dEcl, r));

describe("fields", () => {
  it("shows crore, percent and counts, and reads them back", () => {
    expect(displayValue("exposedPremiumInr", 5_000_000_000)).toBe("500");
    expect(displayValue("lossRatioImprovement", 0.005)).toBe("0.5");
    expect(displayValue("teamDaysSaved", 50)).toBe("50");
    expect(displayValue("loadedDayCostInr", 20_000)).toBe("0.002");
    expect(unitLabel("exposedPremiumInr")).toBe("₹ cr");
    expect(unitLabel("costOfCapital")).toBe("%");
    expect(unitLabel("teamDaysSaved")).toBe("");
    for (const k of FIELD_KEYS) {
      const v = BUSINESS_CASE_FIELDS[k].default;
      expect(parseField(k, displayValue(k, v))).toEqual({ ok: true, value: v });
    }
    expect(parseField("lossRatioImprovement", "0.7")).toEqual({
      ok: true,
      value: 0.007,
    });
  });

  it("refuses blanks, text, negatives and values above the limit", () => {
    for (const t of ["", "abc", "-1"]) {
      expect(parseField("exposedPremiumInr", t).ok).toBe(false);
    }
    expect(parseField("costOfCapital", "101")).toEqual({
      ok: false,
      message: "Enter a number from 0 to 100.",
    });
  });

  it("groups fields by lever and cost, and tags their source", () => {
    expect(fieldsIn("provisioningPrecision")).toEqual([
      "currentBlanketBufferInr",
      "costOfCapital",
    ]);
    expect(fieldsIn("oneTime")).toEqual(["buildInr", "buildTeamMonths"]);
    expect(fieldSource(DEFAULT_BUSINESS_CASE_SETTINGS, "costOfCapital")).toBe(
      "default",
    );
    const edited = {
      ...DEFAULT_BUSINESS_CASE_SETTINGS,
      values: { ...DEFAULT_BUSINESS_CASE_SETTINGS.values, costOfCapital: 0.1 },
    };
    expect(fieldSource(edited, "costOfCapital")).toBe("user");
  });
});

describe("businessCaseInput and outputs", () => {
  it("the defaults with a ₹20 cr ΔECL reproduce R-01", () => {
    const r = run();
    expect(r.annualBenefitInr / 1e7).toBeCloseTo(10.5, 9);
    expect(r.paybackMonths).toBeCloseTo(0.582524, 6);
    expect(r.roi3yr).toBeCloseTo(27.636364, 6);
    expect(kpis(r).map((k) => k.value)).toEqual([
      "₹10.50 cr",
      "₹10.30 cr",
      "0.6 months",
      "2,763.6%",
    ]);
    expect(
      leverRows(r).map((l) => [l.code, l.enabled, +l.share.toFixed(4)]),
    ).toEqual([
      ["B1", true, 0.381],
      ["B2", true, 0.2381],
      ["B3", true, 0.3429],
      ["B4", true, 0.0381],
      ["B5", false, 0],
    ]);
  });

  it("never passes a negative ΔECL to the engine", () => {
    expect(
      businessCaseInput(DEFAULT_BUSINESS_CASE_SETTINGS, -5, null)
        .climateCreditCostInr,
    ).toBe(0);
  });

  it("formats n/a and large ROI", () => {
    expect(paybackText(null)).toBe("n/a");
    expect(roiText(null)).toBe("n/a");
    expect(roiText(13.318182)).toBe("1,331.8%");
  });
});

describe("recallLinkView (§13.1, A-30)", () => {
  const own: LabRecall = {
    recall: 1,
    method: "acute",
    dataMode: "your-data",
    eventLabel: "North India heatwave 2024",
  };

  it("is unavailable, with the reason, before any Lab run and on demo data", () => {
    expect(recallLinkView(DEFAULT_BUSINESS_CASE_SETTINGS, null, run())).toEqual(
      {
        available: false,
        applied: false,
        text: BUSINESS_CASE_LINK_TEXT.noBacktest,
      },
    );
    const demo = { ...own, dataMode: "demo" as const };
    const on = { ...DEFAULT_BUSINESS_CASE_SETTINGS, useBacktestRecall: true };
    const v = recallLinkView(on, demo, run(on, demo));
    expect(v).toMatchObject({ available: false, applied: false });
    expect(v.text).toBe(BUSINESS_CASE_LINK_TEXT.demoData);
    expect(run(on, demo).preventableShare).toBe(0.2);
  });

  it("on your own DPD: says where the hit rate comes from, then how it changed the share", () => {
    const off = recallLinkView(DEFAULT_BUSINESS_CASE_SETTINGS, own, run());
    expect(off).toMatchObject({ available: true, applied: false });
    expect(off.text).toBe(
      "Early-warning hit rate 100.0% from the Lab's last run (North India heatwave 2024, YOUR DATA · processed in your browser only).",
    );
    const on = { ...DEFAULT_BUSINESS_CASE_SETTINGS, useBacktestRecall: true };
    const applied = recallLinkView(on, own, run(on, own));
    expect(applied).toMatchObject({ available: true, applied: true });
    expect(applied.text).toBe(
      "Preventable share 20.0% × hit rate 100.0% ÷ 75.0% = 26.7% (capped at 50.0%).",
    );
  });
});
