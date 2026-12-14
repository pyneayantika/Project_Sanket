export const ENTITIES = ["NBFC", "HFC", "GI"] as const;

export type EntityCode = (typeof ENTITIES)[number];

export const SEGMENTS = {
  NBFC_MSME: {
    entity: "NBFC",
    book: "lending",
    label: "MSME / small business loans",
  },
  NBFC_2W: {
    entity: "NBFC",
    book: "lending",
    label: "Two-wheeler loans",
  },
  NBFC_CONSUMER: {
    entity: "NBFC",
    book: "lending",
    label: "Consumer durable loans",
  },
  HFC_HOME: {
    entity: "HFC",
    book: "lending",
    label: "Home loans",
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
