export const ENTITIES = ["NBFC", "HFC", "GI"] as const;

export type EntityCode = (typeof ENTITIES)[number];

/** Generic display names (RULES §1.8: no real institution names). */
export const ENTITY_LABELS: Record<EntityCode, string> = {
  NBFC: "NBFC lending",
  HFC: "Housing finance",
  GI: "General insurance",
};

/**
 * `securedByDefault`: value used when an upload leaves `secured` blank (DATA.md §3.2).
 * Secured segments are those with an LGD haircut in METHODOLOGY.md §6.2: home loans
 * (property) and two-wheeler loans (vehicle collateral).
 */
export const SEGMENTS = {
  NBFC_MSME: {
    entity: "NBFC",
    book: "lending",
    label: "MSME / small business loans",
    securedByDefault: false,
  },
  NBFC_2W: {
    entity: "NBFC",
    book: "lending",
    label: "Two-wheeler loans",
    securedByDefault: true,
  },
  NBFC_CONSUMER: {
    entity: "NBFC",
    book: "lending",
    label: "Consumer durable loans",
    securedByDefault: false,
  },
  HFC_HOME: {
    entity: "HFC",
    book: "lending",
    label: "Home loans",
    securedByDefault: true,
  },
  GI_MOTOR: {
    entity: "GI",
    book: "insurance",
    label: "Motor own-damage",
  },
  GI_PROPERTY: {
    entity: "GI",
    book: "insurance",
    label: "Property",
  },
} as const;

export type SegmentCode = keyof typeof SEGMENTS;

export const LENDING_SEGMENTS = [
  "NBFC_MSME",
  "NBFC_2W",
  "NBFC_CONSUMER",
  "HFC_HOME",
] as const satisfies readonly SegmentCode[];

export const INSURANCE_SEGMENTS = [
  "GI_MOTOR",
  "GI_PROPERTY",
] as const satisfies readonly SegmentCode[];
