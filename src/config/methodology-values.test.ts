import { describe, expect, it } from "vitest";
import {
  ASSUMPTION_IDS,
  BACKTEST,
  BETA,
  BUSINESS_CASE_DEFAULTS,
  BUSINESS_CASE_EXAMPLE,
  CAPS,
  CONCENTRATION,
  CYCLONE_INTENSITY_WEIGHTS,
  DAMAGE_RATIO_BELOW_AMBER,
  DAMAGE_RATIOS,
  EXPLAIN,
  FORECAST_THRESHOLDS,
  FREQUENCY_SCALARS,
  GAMMA,
  HAZARD,
  INSURANCE_SEGMENTS,
  LENDING_SEGMENTS,
  METHODOLOGY_VERSION,
  RAG,
  REGULATORY_FRAMEWORKS,
  REGULATORY_MAPPINGS,
  RUPEES_PER_CRORE,
  SCENARIO_PROXIES,
  SEGMENTS,
} from "@/config";

describe("methodology values", () => {
  it("uses methodology v0.12 and assumptions A-01 through A-16 only", () => {
    expect(METHODOLOGY_VERSION).toBe("v0.12");
    expect(ASSUMPTION_IDS).toEqual([
      "A-01",
      "A-02",
      "A-03",
      "A-04",
      "A-05",
      "A-06",
      "A-07",
      "A-08",
      "A-09",
      "A-10",
      "A-11",
      "A-12",
      "A-13",
      "A-14",
      "A-15",
      "A-16",
    ]);
    expect(ASSUMPTION_IDS).not.toContain("A-17");
  });

  it("lists the six segments from METHODOLOGY.md §2", () => {
    expect(Object.keys(SEGMENTS)).toEqual([
      "NBFC_MSME",
      "NBFC_2W",
      "NBFC_CONSUMER",
      "HFC_HOME",
      "GI_MOTOR",
      "GI_PROPERTY",
    ]);
    expect(LENDING_SEGMENTS).toHaveLength(4);
    expect(INSURANCE_SEGMENTS).toEqual(["GI_MOTOR", "GI_PROPERTY"]);
  });

  it("matches the β matrix, γ matrix, caps, and frequency scalars", () => {
    expect(BETA).toEqual({
      NBFC_MSME: { heat: 0.8, rain: 0.6, cyclone: 0.9 },
      NBFC_2W: { heat: 0.6, rain: 0.5, cyclone: 0.6 },
      NBFC_CONSUMER: { heat: 0.3, rain: 0.3, cyclone: 0.4 },
      HFC_HOME: { heat: 0.1, rain: 0.3, cyclone: 0.4 },
    });
    expect(BETA).not.toHaveProperty("GI_MOTOR");
    expect(BETA).not.toHaveProperty("GI_PROPERTY");
    expect(GAMMA).toEqual({
      HFC_HOME: { rain: 0.08, cyclone: 0.12 },
      NBFC_2W: { rain: 0.05, cyclone: 0.05 },
    });
    expect(CAPS).toEqual({
      upliftMax: 3,
      pdCap: 0.99,
      lgdCap: 1,
      insuredCollateralFactor: 0.5,
      uninsuredCollateralFactor: 1,
      pdHorizonMonths: 12,
    });
    expect(FREQUENCY_SCALARS).toEqual({ rain: 0.1, cyclone: 0.05 });
  });

  it("stores damage ratios as decimals from the percent table in §6.4", () => {
    expect(DAMAGE_RATIOS.GI_MOTOR.rain).toEqual({ amber: 0.005, red: 0.02 });
    expect(DAMAGE_RATIOS.GI_MOTOR.cyclone).toEqual({ amber: 0.01, red: 0.04 });
    expect(DAMAGE_RATIOS.GI_PROPERTY.rain).toEqual({ amber: 0.01, red: 0.03 });
    expect(DAMAGE_RATIOS.GI_PROPERTY.cyclone).toEqual({
      amber: 0.02,
      red: 0.08,
    });
    expect(DAMAGE_RATIOS.GI_MOTOR.heat).toEqual({ amber: 0, red: 0 });
    expect(DAMAGE_RATIOS.GI_PROPERTY.heat).toEqual({ amber: 0, red: 0 });
    expect(DAMAGE_RATIO_BELOW_AMBER).toBe(0);
  });

  it("matches RAG bands, hazard thresholds, and cyclone weights", () => {
    expect(RAG).toEqual({
      greenBelow: 40,
      amberMin: 40,
      amberMax: 70,
      redAbove: 70,
    });
    expect(HAZARD.hotDayTmaxC).toBe(40);
    expect(HAZARD.veryHeavyRainMm).toBe(115.6);
    expect(HAZARD.extremelyHeavyRainMm).toBe(204.5);
    expect(HAZARD.cycloneFutureMultiplier).toBe(1);
    expect(HAZARD.cycloneRadiusKm).toBe(100);
    expect(HAZARD.cycloneYearStart).toBe(1980);
    expect(HAZARD.cycloneYearEnd).toBe(2024);
    expect(CYCLONE_INTENSITY_WEIGHTS.map((row) => row.weight)).toEqual([
      0, 1, 2, 4,
    ]);
    expect(SCENARIO_PROXIES.orderly.ssp).toBe("SSP1-2.6");
    expect(SCENARIO_PROXIES.delayed.ssp).toBe("SSP2-4.5");
    expect(SCENARIO_PROXIES.hothouse.ssp).toBe("SSP3-7.0");
  });

  it("matches forecast bands, concentration, and backtest defaults", () => {
    expect(FORECAST_THRESHOLDS.heat).toEqual({ amberTmaxC: 42, redTmaxC: 45 });
    expect(FORECAST_THRESHOLDS.rain).toEqual({ amberMm: 115.6, redMm: 204.5 });
    expect(FORECAST_THRESHOLDS.wind).toEqual({
      amberGustKmh: 89,
      redGustKmh: 118,
    });
    expect(CONCENTRATION).toEqual({
      ci10DistrictCount: 10,
      hotspotTopDecile: 0.1,
      hotspotMinEntities: 2,
    });
    expect(BACKTEST.stressThresholdPp).toBe(1.5);
    expect(BACKTEST.acuteMinDays).toEqual({ heat: 3, rain: 1 });
    expect(BACKTEST.acuteRollingWindowDays).toBe(14);
    expect(BACKTEST.observationWindowStartMonth).toBe(1);
    expect(BACKTEST.observationWindowEndMonth).toBe(3);
    expect(BACKTEST.kappaPpPerExcessHotDay).toEqual({
      NBFC_MSME: 0.42,
      NBFC_2W: 0.35,
      NBFC_CONSUMER: 0.14,
      HFC_HOME: 0.035,
    });
    expect(BACKTEST.epsilonSdPp).toBe(0.3);
    expect(BACKTEST.dpdLagMonths).toBe(1);
    expect(BACKTEST.nonClimateShockShare).toBe(0.05);
    expect(BACKTEST.districtSegmentExposureShare).toBe(0.05);
  });

  it("matches business-case defaults and the §13.4 crore example", () => {
    expect(BUSINESS_CASE_DEFAULTS.preventableShare).toBe(0.2);
    expect(BUSINESS_CASE_DEFAULTS.lossRatioImprovement).toBe(0.005);
    expect(BUSINESS_CASE_DEFAULTS.costOfCapital).toBe(0.12);
    expect(BUSINESS_CASE_DEFAULTS.referenceRecall).toBe(0.75);
    expect(BUSINESS_CASE_DEFAULTS.preventableShareCap).toBe(0.5);
    expect(BUSINESS_CASE_DEFAULTS.caseMultipliers).toEqual({
      conservative: 0.5,
      base: 1,
      optimistic: 1.5,
    });
    expect(BUSINESS_CASE_DEFAULTS.greenGrowthEnabled).toBe(false);
    expect(BUSINESS_CASE_DEFAULTS.leversEnabled).toEqual({
      creditLossAvoided: true,
      lossRatioImprovement: true,
      provisioningPrecision: true,
      reportingEfficiency: true,
      greenGrowth: false,
    });
    expect(BUSINESS_CASE_EXAMPLE.climateCreditCostInr / RUPEES_PER_CRORE).toBe(
      20,
    );
    expect(BUSINESS_CASE_EXAMPLE.exposedPremiumInr / RUPEES_PER_CRORE).toBe(
      500,
    );
    expect(BUSINESS_CASE_EXAMPLE.capitalFreedInr / RUPEES_PER_CRORE).toBe(30);
    expect(
      (BUSINESS_CASE_EXAMPLE.currentBlanketBufferInr -
        BUSINESS_CASE_EXAMPLE.climateCreditCostInr) /
        RUPEES_PER_CRORE,
    ).toBe(30);
    expect(BUSINESS_CASE_EXAMPLE.consultantSavedInr / RUPEES_PER_CRORE).toBe(
      0.3,
    );
    expect(BUSINESS_CASE_EXAMPLE.teamDaysSaved).toBe(50);
    expect(BUSINESS_CASE_EXAMPLE.loadedDayCostInr / RUPEES_PER_CRORE).toBe(
      0.002,
    );
    expect(BUSINESS_CASE_EXAMPLE.oneTimeCostInr / RUPEES_PER_CRORE).toBe(0.5);
    expect(BUSINESS_CASE_EXAMPLE.annualRunCostInr / RUPEES_PER_CRORE).toBe(0.2);
  });

  it("names the §1 frameworks and does not claim compliance", () => {
    expect(REGULATORY_FRAMEWORKS.map((framework) => framework.id)).toEqual([
      "bcbs-2022",
      "ngfs",
      "ifrs-s2",
      "rbi-draft",
      "ind-as-109",
    ]);
    expect(REGULATORY_MAPPINGS).toEqual([]);
    const text = JSON.stringify(REGULATORY_FRAMEWORKS).toLowerCase();
    expect(text).not.toContain("compliant");
  });

  it("labels peril contributions as score points, not rupees (§3.4, A-25)", () => {
    expect(EXPLAIN).toEqual({
      label: "Contribution to climate risk score",
      unit: "points",
    });
    expect(EXPLAIN.label.toLowerCase()).not.toMatch(/loss|rupee|₹|crore/);
  });
});
