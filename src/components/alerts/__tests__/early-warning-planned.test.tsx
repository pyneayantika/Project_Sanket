import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EarlyWarningPlanned } from "@/components/alerts";

describe("Early Warning placeholder (V1, ADR-084)", () => {
  it("says it is planned for V1 and shows no alerts", () => {
    render(<EarlyWarningPlanned />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Early Warning" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/planned for V1/i)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("points to the pages that work today", () => {
    render(<EarlyWarningPlanned />);
    expect(
      screen.getByRole("link", { name: "Event Simulator" }),
    ).toHaveAttribute("href", "/simulator");
    expect(screen.getByRole("link", { name: "Backtest Lab" })).toHaveAttribute(
      "href",
      "/backtest",
    );
    expect(screen.getByText(/not evidence/)).toBeInTheDocument();
  });
});
