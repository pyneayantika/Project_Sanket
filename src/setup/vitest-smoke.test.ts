import { cn } from "@/lib/utils";
import { describe, expect, it } from "vitest";

describe("vitest", () => {
  it("joins class names", () => {
    expect(cn("a", "b")).toBe("a b");
  });
});
