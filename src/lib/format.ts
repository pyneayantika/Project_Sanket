import { RUPEES_PER_CRORE } from "@/config/coefficients";

const croreAmount = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Rupees in, crore out, with Indian digit grouping. */
export function formatCrore(rupees: number): string {
  if (!Number.isFinite(rupees)) {
    return "—";
  }
  return `₹${croreAmount.format(rupees / RUPEES_PER_CRORE)} cr`;
}

/** A 0–1 rate as a percentage, e.g. 0.425 → "42.5%". */
export function formatPercent(rate: number, digits = 1): string {
  if (!Number.isFinite(rate)) {
    return "—";
  }
  return `${(rate * 100).toFixed(digits)}%`;
}
