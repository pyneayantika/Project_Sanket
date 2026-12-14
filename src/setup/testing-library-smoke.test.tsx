import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

function SmokeMark() {
  return <p>Sanket</p>;
}

describe("testing library", () => {
  it("renders a trivial element", () => {
    render(<SmokeMark />);
    expect(screen.getByText("Sanket")).toBeInTheDocument();
  });
});
