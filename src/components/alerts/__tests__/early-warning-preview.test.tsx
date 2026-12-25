import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EarlyWarningPreview } from "@/components/alerts/early-warning-preview";
import { EARLY_WARNING_PREVIEW as P } from "@/config/early-warning-preview";

describe("Early Warning preview (ADR-097)", () => {
  it("names the page, marks it as coming in V1 and says nothing is live", () => {
    render(<EarlyWarningPreview />);
    expect(
      screen.getByRole("heading", { level: 1, name: /Early Warning/ }),
    ).toHaveTextContent("Coming in V1");
    expect(
      screen.getByRole("note", { name: "Release status" }),
    ).toHaveTextContent(/no forecasts are fetched and no alerts are issued/);
  });

  it("shows the Backtest Lab finding with its method-demo caveat", () => {
    render(<EarlyWarningPreview />);
    const why = screen.getByRole("region", { name: P.why.title });
    expect(why).toHaveTextContent("0.9×");
    expect(why).toHaveTextContent("2.8×");
    expect(why).toHaveTextContent(/method demo on synthetic repayment data/);
    expect(
      within(why).getByRole("link", { name: /Backtest Lab/ }),
    ).toHaveAttribute("href", "/backtest");
  });

  it("previews the alert table layout with no values", () => {
    render(<EarlyWarningPreview />);
    const table = screen.getByRole("table");
    for (const c of P.preview.columns)
      expect(
        within(table).getByRole("columnheader", { name: c }),
      ).toBeInTheDocument();
    // Only band names appear in the body; no rupee figures or district names.
    expect(table).not.toHaveTextContent(/₹|cr\b/);
  });

  it("lists every V1a and V1b feature, with priorities, and marks Ask Sanket as live", () => {
    render(<EarlyWarningPreview />);
    const v1a = screen.getByRole("region", { name: P.public.title });
    const v1b = screen.getByRole("region", { name: P.pilot.title });
    expect(within(v1a).getAllByRole("listitem")).toHaveLength(11);
    expect(within(v1b).getAllByRole("listitem")).toHaveLength(7);
    expect(v1a).toHaveTextContent("P0 · Must ship");
    expect(within(v1a).getByRole("link", { name: "Live now" })).toHaveAttribute(
      "href",
      "/ask",
    );
  });

  it("points to the pages that work today", () => {
    render(<EarlyWarningPreview />);
    const today = screen.getByRole("region", { name: P.today.title });
    expect(
      within(today)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(["/simulator", "/backtest", "/map", "/scenarios"]);
  });
});
