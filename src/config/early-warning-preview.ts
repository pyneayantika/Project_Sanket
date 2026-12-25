/**
 * Early Warning preview (ADR-097): what V1 adds, from docs/V1-PLAN.md, shown on /alerts until
 * M7 ships. Text only; no forecast is fetched and no alert is issued in this release.
 */

export type PlanPriority = "P0" | "P1" | "P2";

export type PlanFeature = {
  id: string;
  title: string;
  what: string;
  priority?: PlanPriority;
  /** Already in the product: shown as "Live now" with a link. */
  liveHref?: string;
};

export const EARLY_WARNING_PREVIEW = {
  title: "Early Warning",
  stage: "Coming in V1",
  lead: "Sanket shows where climate risk lives today. V1 adds when: 7-day district alerts on the group's exposed books, before an event lands.",
  notLive:
    "Not live in this release: no forecasts are fetched and no alerts are issued. This page shows what V1 will bring.",

  why: {
    title: "Why early warning comes next",
    text: "The Backtest Lab found that the chronic score shows where risk sits but misses a sudden heat spike. A method that compares each district with its own normal caught far more.",
    // Values from the Backtest Lab's 2024 heatwave method demo (synthetic DPD, PROGRESS.md).
    tiles: [
      {
        label: "Chronic score",
        value: "0.9×",
        note: "lift: no better than chance at catching the spike",
      },
      {
        label: "Early-warning method",
        value: "2.8×",
        note: "lift: about 2.8 times better than chance, 2.3 weeks ahead",
      },
    ],
    caveat:
      "2024 North India heatwave, method demo on synthetic repayment data. It shows how the methods behave, not evidence on a real book.",
  },

  steps: [
    {
      title: "Forecast",
      text: "7-day weather for every district centre, refreshed every 6 hours. Requests carry coordinates only.",
    },
    {
      title: "Detect",
      text: "Heat and rain compared with each district's own 1991–2020 normal, not one national threshold.",
    },
    {
      title: "Alert",
      text: "Amber or Red by district, peril and day, with the group's exposure by entity.",
    },
    {
      title: "Act",
      text: "Suggested options for collections and claims teams, before the event lands.",
    },
  ],

  preview: {
    title: "What an alert will look like",
    note: "Layout preview only. There are no alerts and no values until V1.",
    columns: [
      "District",
      "Peril",
      "Band",
      "Day",
      "Group exposure",
      "Suggested action",
    ],
    bands: ["red", "amber", "amber"] as const,
  },

  public: {
    title: "V1a: public release",
    text: "Buildable now on public climate data and the demo portfolio.",
    features: [
      {
        id: "A1",
        priority: "P0",
        title: "Early Warning, live",
        what: "Next-7-day alerts for districts with group exposure, filterable by entity, peril and band, with the last cached forecast shown if the source is down.",
      },
      {
        id: "A2",
        priority: "P0",
        title: "Early-warning method in the engine",
        what: "Heat and rain scored against each district's own normal, written into the methodology first, with golden and no-hindsight tests.",
      },
      {
        id: "A3",
        priority: "P0",
        title: "Historical event replay",
        what: "Past cyclones, floods and heatwaves (such as Fani 2019, Amphan 2020, Chennai 2023) replayed on today's book and ranked by group loss.",
      },
      {
        id: "A4",
        priority: "P1",
        title: "Why this score, in rupees",
        what: "ΔECL and claims split by peril and segment.",
      },
      {
        id: "A5",
        priority: "P1",
        title: "Ask Sanket",
        what: "Plain-language questions on aggregated results.",
        liveHref: "/ask",
      },
      {
        id: "A6",
        priority: "P1",
        title: "Catastrophe model import",
        what: "Upload an insurer's event losses by district and line to replace illustrative claims.",
      },
      {
        id: "A7",
        priority: "P1",
        title: "IRDAI self-assessment pack",
        what: "One export: exposure maps, scenario shifts, hotspots, methodology, assumptions and a sign-off page.",
      },
      {
        id: "A8",
        priority: "P2",
        title: "Drought hazard",
        what: "A fourth peril for agri-linked books.",
      },
      {
        id: "A9",
        priority: "P2",
        title: "Crop insurance exposure map",
        what: "District crop sum insured and claims against drought and excess rain, today and 2050.",
      },
      {
        id: "A10",
        priority: "P2",
        title: "Flood-hazard zones",
        what: "A river-flood layer alongside extreme rain.",
      },
      {
        id: "A11",
        priority: "P2",
        title: "Taxonomy tag",
        what: "An adaptation-relevant tag on green and resilience lending.",
      },
    ] satisfies PlanFeature[],
  },

  pilot: {
    title: "V1b: pilot on real data",
    text: "Starts when a sponsor is named and Risk and InfoSec approve the data.",
    features: [
      {
        id: "B1",
        title: "Real backtest",
        what: "Recall, precision, lift and lead time on 24+ months of real repayment history.",
      },
      {
        id: "B2",
        title: "Calibration",
        what: "Climate sensitivities estimated from the lender's own book.",
      },
      {
        id: "B3",
        title: "Real catastrophe numbers",
        what: "The insurer's outputs in the group view, for at least one line.",
      },
      {
        id: "B4",
        title: "A real alert",
        what: "Alerts issued on a real event, with collections or claims feedback.",
      },
      {
        id: "B5",
        title: "IRDAI pack in the annual cycle",
        what: "Used or reviewed by insurance risk.",
      },
      {
        id: "B6",
        title: "Enterprise basics",
        what: "Private hosting, access control and an audit log of runs and assumption changes.",
      },
      {
        id: "B7",
        title: "Self-hosted AI",
        what: "Ask Sanket on an open-weight model, with no external AI calls.",
      },
    ] satisfies PlanFeature[],
  },

  privacy:
    "Privacy stays the same in V1: forecast requests carry district coordinates only, and portfolio data never leaves the browser.",

  today: {
    title: "Try what is live today",
    links: [
      {
        href: "/simulator",
        label: "Event Simulator",
        text: "Run a cyclone, flood or heatwave on the book.",
      },
      {
        href: "/backtest",
        label: "Backtest Lab",
        text: "See both methods on the 2024 heatwave.",
      },
      {
        href: "/map",
        label: "Hazard Map",
        text: "Where heat, rain and cyclone risk sit.",
      },
      {
        href: "/scenarios",
        label: "Scenarios",
        text: "How the picture shifts by 2030 and 2050.",
      },
    ],
  },

  footer:
    "Planned scope from docs/V1-PLAN.md; it may change after the MVP gate interviews.",
} as const;
