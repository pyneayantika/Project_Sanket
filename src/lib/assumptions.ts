/**
 * Pure helpers for the Assumptions Panel (PRD M8, ROADMAP 3.5, ADR-053): every editable
 * value as a "cell", read and write without mutation, input checks, the list of cells that
 * differ from METHODOLOGY.md, β scaling for the sensitivity run and its summary.
 * Values are stored as decimals; damage ratios are shown and typed as percent, as in §6.4.
 */
import {
  ASSUMPTION_LIMITS,
  ENTITIES,
  GAMMA,
  INSURANCE_SEGMENTS,
  LENDING_SEGMENTS,
  PERILS,
  type EntityCode,
  type Peril,
} from "@/config";
import {
  DEFAULT_ENGINE_ASSUMPTIONS,
  type EngineAssumptions,
  type EngineOutput,
} from "@/engine";

type LendingSegment = (typeof LENDING_SEGMENTS)[number];
type InsuranceSegment = (typeof INSURANCE_SEGMENTS)[number];
type GammaSegment = keyof typeof GAMMA;
/** Perils with γ, damage ratios that matter and frequencies (heat damage is 0 by method). */
export const LOSS_PERILS = ["rain", "cyclone"] as const;
type LossPeril = (typeof LOSS_PERILS)[number];
export const DR_BANDS = ["amber", "red"] as const;
type DrBand = (typeof DR_BANDS)[number];

export type Cell =
  | { kind: "beta"; segment: LendingSegment; peril: Peril }
  | { kind: "gamma"; segment: GammaSegment; peril: LossPeril }
  | { kind: "upliftMax" }
  | { kind: "insuredCollateralFactor" }
  | {
      kind: "damageRatio";
      segment: InsuranceSegment;
      peril: LossPeril;
      band: DrBand;
    }
  | { kind: "frequency"; peril: LossPeril };

export const GAMMA_SEGMENTS = Object.keys(GAMMA) as GammaSegment[];

/** Every editable cell, in the order the panel shows them. */
export const ALL_CELLS: readonly Cell[] = [
  ...LENDING_SEGMENTS.flatMap((segment) =>
    PERILS.map((peril): Cell => ({ kind: "beta", segment, peril })),
  ),
  ...GAMMA_SEGMENTS.flatMap((segment) =>
    LOSS_PERILS.map((peril): Cell => ({ kind: "gamma", segment, peril })),
  ),
  { kind: "upliftMax" },
  { kind: "insuredCollateralFactor" },
  ...INSURANCE_SEGMENTS.flatMap((segment) =>
    LOSS_PERILS.flatMap((peril) =>
      DR_BANDS.map((band): Cell => ({
        kind: "damageRatio",
        segment,
        peril,
        band,
      })),
    ),
  ),
  ...LOSS_PERILS.map((peril): Cell => ({ kind: "frequency", peril })),
];

/** Stable id, e.g. `beta.NBFC_MSME.heat` or `damageRatio.GI_MOTOR.rain.red`. */
export function cellId(c: Cell): string {
  switch (c.kind) {
    case "beta":
    case "gamma":
      return `${c.kind}.${c.segment}.${c.peril}`;
    case "damageRatio":
      return `${c.kind}.${c.segment}.${c.peril}.${c.band}`;
    case "frequency":
      return `${c.kind}.${c.peril}`;
    default:
      return c.kind;
  }
}

export function readCell(a: EngineAssumptions, c: Cell): number {
  switch (c.kind) {
    case "beta":
      return a.credit.beta[c.segment][c.peril];
    case "gamma":
      return a.credit.gamma[c.segment]![c.peril];
    case "upliftMax":
      return a.credit.caps.upliftMax;
    case "insuredCollateralFactor":
      return a.credit.caps.insuredCollateralFactor;
    case "damageRatio":
      return a.insurance.damageRatios[c.segment][c.peril][c.band];
    case "frequency":
      return a.insurance.frequency[c.peril];
  }
}

/** A copy of `a` with one value changed; `a` is left as it was. */
export function writeCell(
  a: EngineAssumptions,
  c: Cell,
  value: number,
): EngineAssumptions {
  const credit = a.credit;
  const insurance = a.insurance;
  switch (c.kind) {
    case "beta":
      return {
        ...a,
        credit: {
          ...credit,
          beta: {
            ...credit.beta,
            [c.segment]: { ...credit.beta[c.segment], [c.peril]: value },
          },
        },
      };
    case "gamma":
      return {
        ...a,
        credit: {
          ...credit,
          gamma: {
            ...credit.gamma,
            [c.segment]: { ...credit.gamma[c.segment]!, [c.peril]: value },
          },
        },
      };
    case "upliftMax":
    case "insuredCollateralFactor":
      return {
        ...a,
        credit: { ...credit, caps: { ...credit.caps, [c.kind]: value } },
      };
    case "damageRatio": {
      const seg = insurance.damageRatios[c.segment];
      return {
        ...a,
        insurance: {
          ...insurance,
          damageRatios: {
            ...insurance.damageRatios,
            [c.segment]: {
              ...seg,
              [c.peril]: { ...seg[c.peril], [c.band]: value },
            },
          },
        },
      };
    }
    case "frequency":
      return {
        ...a,
        insurance: {
          ...insurance,
          frequency: { ...insurance.frequency, [c.peril]: value },
        },
      };
  }
}

const LIMIT_KEY = {
  beta: "beta",
  gamma: "gamma",
  upliftMax: "upliftMax",
  insuredCollateralFactor: "insuredCollateralFactor",
  damageRatio: "damageRatio",
  frequency: "frequency",
} as const satisfies Record<Cell["kind"], keyof typeof ASSUMPTION_LIMITS>;

/** Damage ratios are typed and shown in percent (§6.4); everything else as a decimal. */
export const isPercent = (c: Cell) => c.kind === "damageRatio";

/** Range and step in display units. */
export function limitsOf(c: Cell): { min: number; max: number; step: number } {
  const l = ASSUMPTION_LIMITS[LIMIT_KEY[c.kind]];
  const k = isPercent(c) ? 100 : 1;
  return { min: l.min * k, max: l.max * k, step: l.step * k };
}

/** Stored value in display units, without float noise (0.02 → "2"). */
export function displayValue(value: number, c: Cell): string {
  const v = isPercent(c) ? value * 100 : value;
  return String(Number(v.toPrecision(10)));
}

export type Checked =
  { ok: true; value: number } | { ok: false; message: string };

/** Checks typed text for a cell; `value` is the decimal to store. */
export function checkInput(
  a: EngineAssumptions,
  c: Cell,
  text: string,
): Checked {
  const trimmed = text.trim().replace(/%$/, "").trim();
  if (trimmed === "") return { ok: false, message: "Enter a number." };
  const shown = Number(trimmed);
  if (!Number.isFinite(shown)) return { ok: false, message: "Enter a number." };
  const { min, max } = limitsOf(c);
  const unit = isPercent(c) ? "%" : "";
  if (shown < min || shown > max) {
    return {
      ok: false,
      message: `Enter a value from ${min}${unit} to ${max}${unit}.`,
    };
  }
  const value = isPercent(c) ? Number((shown / 100).toPrecision(12)) : shown;
  if (c.kind === "damageRatio") {
    const other = a.insurance.damageRatios[c.segment][c.peril];
    if (c.band === "amber" && value > other.red) {
      return { ok: false, message: "Amber cannot be above Red." };
    }
    if (c.band === "red" && value < other.amber) {
      return { ok: false, message: "Red cannot be below Amber." };
    }
  }
  return { ok: true, value };
}

/** Ids of the cells that differ from METHODOLOGY.md (highlighted in the panel). */
export function changedCells(a: EngineAssumptions): Set<string> {
  return new Set(
    ALL_CELLS.filter(
      (c) => readCell(a, c) !== readCell(DEFAULT_ENGINE_ASSUMPTIONS, c),
    ).map(cellId),
  );
}

/** Every β × factor, all else unchanged (PRD M8 sensitivity: ±50% on all β). */
export function scaleBeta(
  a: EngineAssumptions,
  factor: number,
): EngineAssumptions {
  const beta = Object.fromEntries(
    Object.entries(a.credit.beta).map(([seg, w]) => [
      seg,
      {
        heat: w.heat * factor,
        rain: w.rain * factor,
        cyclone: w.cyclone * factor,
      },
    ]),
  ) as EngineAssumptions["credit"]["beta"];
  return { ...a, credit: { ...a.credit, beta } };
}

export type SensitivityRow = {
  /** `group` or an entity with lending. */
  key: "group" | EntityCode;
  low: number;
  current: number;
  high: number;
};

/** ΔECL for the group and each lending entity at β × low, current and β × high. */
export function sensitivityRows(
  low: EngineOutput,
  current: EngineOutput,
  high: EngineOutput,
): SensitivityRow[] {
  const entity = (o: EngineOutput, e: EntityCode) =>
    o.byEntity.find((x) => x.entity === e)?.deltaEcl ?? 0;
  const rows: SensitivityRow[] = [
    {
      key: "group",
      low: low.group.deltaEcl,
      current: current.group.deltaEcl,
      high: high.group.deltaEcl,
    },
  ];
  for (const e of ENTITIES) {
    if (!current.byEntity.some((x) => x.entity === e && x.lendingExposure > 0))
      continue;
    rows.push({
      key: e,
      low: entity(low, e),
      current: entity(current, e),
      high: entity(high, e),
    });
  }
  return rows;
}
