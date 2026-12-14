import { describe, expect, it } from "vitest";
import { formatCrore } from "@/lib/format";

describe("formatCrore", () => {
  it("formats rupees as crore with Indian grouping", () => {
    expect(formatCrore(0)).toBe("₹0.00 cr");
    expect(formatCrore(10_000_000)).toBe("₹1.00 cr");
    expect(formatCrore(12_34_56_78_900_000)).toBe("₹12,34,567.89 cr");
    expect(formatCrore(-10_000_000)).toBe("₹-1.00 cr");
  });

  it("does not invent a figure for a non-finite amount", () => {
    expect(formatCrore(Number.NaN)).toBe("—");
    expect(formatCrore(Number.POSITIVE_INFINITY)).toBe("—");
  });
});
