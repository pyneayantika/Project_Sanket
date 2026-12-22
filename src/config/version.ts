/** Methodology document version. Shown on every screen and export. */
export const METHODOLOGY_VERSION = "v0.12" as const;

/**
 * Trial setup (ADR-094): the stage shown beside the version, the in-app methodology page and
 * the notes trial users read there. Change the stage when the methodology leaves the pilot.
 */
export const METHODOLOGY_STAGE = "Pilot" as const;
export const METHODOLOGY_PAGE = "/methodology" as const;
export const METHODOLOGY_TRIAL_TEXT = {
  stageTitle:
    "A pilot model: the coefficients are illustrative assumptions, not validated parameters.",
  pageIntro:
    "Every formula, coefficient and threshold behind Sanket's figures. If the engine and this document disagree, this document wins until it is changed through a recorded decision.",
  pilot:
    "This is a pilot methodology. The coefficients are illustrative assumptions, not validated parameters, and the results are not regulatory, credit or investment advice.",
  freeze:
    "During a trial, this version stays fixed so that results can be compared over the trial. Any change gets a new version number, a dated note in the version history at the top of this page, and notice to trial participants before it goes live.",
  cite: "When you share a figure or give feedback, quote the methodology version shown in the header and on every export.",
} as const;

/**
 * Assumption ids defined in METHODOLOGY.md §9 and §13.
 * A-17 is not in the methodology and is intentionally absent.
 */
export const ASSUMPTION_IDS = [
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
] as const;
