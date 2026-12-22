import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { METHODOLOGY_TRIAL_TEXT, METHODOLOGY_VERSION } from "@/config/version";
import { parseMethodology } from "@/lib/methodology-doc";
import { MethodologyView } from "./methodology-view";

const DOC = [
  "# Sanket: Scoring Methodology (v0.12)",
  "",
  "> **v0.12:** a note.",
  "",
  "## 1. Framework",
  "",
  "Text with **bold**.",
  "",
  "### 6.3 Expected credit loss",
  "",
  "```",
  "ΔECL = a − b",
  "```",
  "",
  "| Segment | heat |",
  "|---|---|",
  "| `NBFC_MSME` | 0.8 |",
].join("\n");

describe("MethodologyView (ADR-094)", () => {
  it("shows the version, the pilot stage and the trial notes", () => {
    render(<MethodologyView blocks={parseMethodology(DOC)} />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent(`Methodology ${METHODOLOGY_VERSION}`);
    expect(h1).toHaveTextContent("Pilot");
    expect(screen.getByTestId("version-freeze")).toHaveTextContent(
      METHODOLOGY_TRIAL_TEXT.freeze,
    );
    expect(screen.getByText(METHODOLOGY_TRIAL_TEXT.pilot)).toBeInTheDocument();
  });

  it("links the contents to the section anchors the ⓘ references use", () => {
    render(<MethodologyView blocks={parseMethodology(DOC)} />);
    const nav = screen.getByRole("navigation", {
      name: "Methodology sections",
    });
    expect(
      within(nav).getByRole("link", { name: "1. Framework" }),
    ).toHaveAttribute("href", "#1-framework");
    expect(
      screen.getByRole("heading", { name: "6.3 Expected credit loss" }),
    ).toHaveAttribute("id", "63-expected-credit-loss");
  });

  it("renders the document's formulas and tables, without its own title", () => {
    render(<MethodologyView blocks={parseMethodology(DOC)} />);
    const doc = screen.getByRole("article", { name: "Methodology document" });
    expect(within(doc).getByText("ΔECL = a − b")).toBeInTheDocument();
    expect(within(doc).getByRole("table")).toHaveTextContent("NBFC_MSME");
    expect(within(doc).queryByText(/Scoring Methodology/)).toBeNull();
  });
});
