import fc from "fast-check";
import { describe, it } from "vitest";

describe("fast-check", () => {
  it("integer addition is commutative", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (a, b) => a + b === b + a),
    );
  });
});
