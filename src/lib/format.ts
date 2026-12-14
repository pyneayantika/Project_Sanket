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
