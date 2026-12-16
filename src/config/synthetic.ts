/**
 * Synthetic demo data generator settings. DATA.md §4 and METHODOLOGY.md §12.5.
 * Read by `pipeline/20_synthetic_portfolio.py` and `pipeline/21_synthetic_dpd.py`
 * through `pipeline/ts_config.py`, so these values live in one place only.
 * Demo-only values: they shape the illustrative portfolio, not the engine (ADR-031).
 * Rates are decimals except where the name says Pp (percentage points).
 */

/** "Synthetic, illustrative" label carried by every synthetic output. */
export const SYNTHETIC_LABEL =
  "Synthetic, illustrative, not representative of any institution.";

export const SYNTHETIC_PORTFOLIO = {
  seed: 42,
  /**
   * Per segment: rows; ticket (EAD or sum insured) range in rupees, read as the
   * 5th and 95th percentile of a log-normal and clipped to the range; PD and LGD
   * drawn uniformly in their ranges; geography weighting (see `weighting`);
   * secured and insured-collateral shares for lending.
   */
  segments: {
    NBFC_MSME: {
      rows: 15000,
      ticketMinInr: 200000,
      ticketMaxInr: 2500000,
      pdMin: 0.02,
      pdMax: 0.06,
      lgdMin: 0.55,
      lgdMax: 0.7,
      weighting: "rural",
      securedShare: 0,
      collateralInsuredShare: 0,
    },
    NBFC_2W: {
      rows: 15000,
      ticketMinInr: 60000,
      ticketMaxInr: 150000,
      pdMin: 0.02,
      pdMax: 0.05,
      lgdMin: 0.4,
      lgdMax: 0.55,
      weighting: "population",
      securedShare: 1,
      collateralInsuredShare: 0.6,
    },
    NBFC_CONSUMER: {
      rows: 10000,
      ticketMinInr: 20000,
      ticketMaxInr: 100000,
      pdMin: 0.01,
      pdMax: 0.03,
      lgdMin: 0.6,
      lgdMax: 0.75,
      weighting: "urban",
      securedShare: 0,
      collateralInsuredShare: 0,
    },
    HFC_HOME: {
      rows: 8000,
      ticketMinInr: 1500000,
      ticketMaxInr: 6000000,
      pdMin: 0.005,
      pdMax: 0.015,
      lgdMin: 0.15,
      lgdMax: 0.3,
      weighting: "urban_coastal",
      securedShare: 1,
      collateralInsuredShare: 0.7,
    },
    GI_MOTOR: {
      rows: 15000,
      ticketMinInr: 50000,
      ticketMaxInr: 1000000,
      weighting: "population",
    },
    GI_PROPERTY: {
      rows: 7000,
      ticketMinInr: 1000000,
      ticketMaxInr: 10000000,
      weighting: "urban_coastal",
    },
  },
  /**
   * Weight = population × (density ÷ median density) ^ exponent, × coastalMultiplier
   * where the district's cyclone index > 0 (proxy for coastal). Densities from the
   * population grid over the district polygon.
   */
  weighting: {
    population: { densityExponent: 0, coastalMultiplier: 1 },
    rural: { densityExponent: -0.3, coastalMultiplier: 1 },
    urban: { densityExponent: 0.5, coastalMultiplier: 1 },
    urban_coastal: { densityExponent: 0.5, coastalMultiplier: 1.5 },
  },
  /**
   * Deliberate concentrations so demo hotspots are meaningful (DATA.md §4).
   * A cluster is either a list of LGD district codes (coastal clusters: the
   * cyclone score is not a coastal proxy, it also covers inland districts within
   * 100 km of a track) or the districts in `states` whose baseline score for
   * `peril` is above `minScore`. Members' weights are multiplied by `multiplier`
   * in every segment.
   */
  clusters: [
    {
      id: "odisha_coast",
      // Baleshwar, Bhadrak, Ganjam, Jagatsinghapur, Kendrapada, Khordha, Puri
      districtCodes: ["346", "348", "354", "355", "360", "362", "369"],
      multiplier: 3,
    },
    {
      id: "tamil_nadu_coast",
      // Chennai, Cuddalore, Kancheepuram, Nagapattinam, Thiruvallur, Viluppuram, Chengalpattu, Mayiladuthurai
      districtCodes: ["568", "570", "574", "579", "589", "596", "730", "735"],
      multiplier: 3,
    },
    {
      id: "heat_belt",
      states: ["Uttar Pradesh", "Rajasthan"],
      peril: "heat",
      minScore: 70,
      multiplier: 2,
    },
  ],
} as const;

/** METHODOLOGY.md §12.5. κ, lag, ε and the shock share are in BACKTEST (thresholds.ts). */
export const SYNTHETIC_DPD = {
  seed: 7,
  firstMonth: "2023-01",
  lastMonth: "2024-12",
  /** DPD30 level before season, heat effect, shocks and noise (pp). */
  basePp: {
    NBFC_MSME: 4,
    NBFC_2W: 5,
    NBFC_CONSUMER: 3,
    HFC_HOME: 1,
  },
  /** Seasonal term by calendar month, Jan to Dec (pp); same each year, so it cancels year on year. */
  seasonPp: [0.2, 0.1, -0.1, -0.2, -0.3, -0.2, 0, 0.1, 0.2, 0.3, 0.2, 0.1],
  /** Non-climate shock: one month, same for every segment in the district (pp). */
  shockMinPp: 1.5,
  shockMaxPp: 3,
  /** Exposure grows this much a month, ending at the synthetic portfolio's exposure in the last month. */
  monthlyExposureGrowth: 0.01,
} as const;
