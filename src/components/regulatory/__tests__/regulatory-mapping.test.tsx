/** Regulatory mapping page (PRD M9, ROADMAP 5.2, ADR-076). */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RegulatoryMapping } from "@/components/regulatory";
import { formatIsoDate } from "@/components/regulatory/regulatory-mapping";
import {
  REGULATORY_MAPPINGS,
  REGULATORY_SOURCES,
  SANKET_OUTPUTS,
} from "@/config";

describe("Regulatory mapping", () => {
  it("opens on the all-frameworks matrix: one row per output, one column per source", () => {
    render(<RegulatoryMapping />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Regulatory mapping" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "All frameworks" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const table = screen.getByRole("table", {
      name: "Sanket outputs against each regulatory framework",
    });
    const headers = within(table).getAllByRole("columnheader");
    expect(headers).toHaveLength(REGULATORY_SOURCES.length + 1);
    expect(headers[1]).toHaveTextContent("RBI draft disclosure framework");
    expect(within(table).getAllByRole("rowheader")).toHaveLength(
      SANKET_OUTPUTS.length,
    );
    // IFRS S2 para 29(c) sits on the Amber/Red exposure row.
    const row = within(table)
      .getByRole("rowheader", { name: /Exposure in Amber and Red/ })
      .closest("tr")!;
    expect(row).toHaveTextContent("Para 29(c)supports");
    // Ind AS 109 is not read in the source yet: tagged in the header and the cell.
    expect(within(table).getAllByText("To verify")).toHaveLength(2);
  });

  it("the lenders tab lists the RBI documents with every row, links and the not-covered box", () => {
    render(<RegulatoryMapping />);
    fireEvent.click(screen.getByRole("tab", { name: "For lenders (RBI)" }));
    const draft = screen.getByRole("region", {
      name: "Draft Disclosure framework on Climate-related Financial Risks, 2024",
    });
    const rows = within(within(draft).getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(
      1 +
        REGULATORY_MAPPINGS.filter((m) => m.source === "rbi-draft-2024").length,
    );
    expect(
      within(draft).getByRole("link", { name: /Source document/ }),
    ).toHaveAttribute(
      "href",
      "https://www.rbi.org.in/Scripts/bs_viewcontent.aspx?Id=4393",
    );
    expect(
      within(draft).getByRole("link", { name: /Source document/ }),
    ).toHaveAttribute("rel", "noopener noreferrer");
    const directions = screen.getByRole("region", {
      name: /Climate Finance and Management of Climate Change Risks\) Directions, 2025/,
    });
    expect(directions).toHaveTextContent(
      "Deposit-taking NBFCs and deposit-taking HFCs",
    );
    expect(directions).toHaveTextContent("mapped to");
    expect(
      screen.queryByRole("region", { name: /IRDAI/ }),
    ).not.toBeInTheDocument();
    const gaps = screen.getByRole("region", { name: "Not covered by Sanket" });
    expect(gaps).toHaveTextContent("Sanket does not track green deposits");
  });

  it("the insurers tab lists IRDAI Regulation 11 and flags the self-assessment wording", () => {
    render(<RegulatoryMapping />);
    fireEvent.click(screen.getByRole("tab", { name: "For insurers (IRDAI)" }));
    const irdai = screen.getByRole("region", {
      name: "IRDAI (Corporate Governance for Insurers) Regulations, 2024",
    });
    expect(irdai).toHaveTextContent("Regulation 11(2)");
    expect(irdai).toHaveTextContent("Regulation 11(1)");
    expect(
      screen.queryByRole("region", { name: /RBI|Draft Disclosure/ }),
    ).toBeNull();
    expect(
      screen.getByRole("region", { name: "Not covered by Sanket" }),
    ).toHaveTextContent("IRDAI climate risk self-assessment");
  });

  it("moves between tabs with the arrow, Home and End keys", () => {
    render(<RegulatoryMapping />);
    const all = screen.getByRole("tab", { name: "All frameworks" });
    fireEvent.keyDown(all, { key: "ArrowRight" });
    expect(
      screen.getByRole("tab", { name: "For lenders (RBI)" }),
    ).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "For lenders (RBI)" }), {
      key: "End",
    });
    expect(
      screen.getByRole("tab", { name: "For insurers (IRDAI)" }),
    ).toHaveFocus();
    fireEvent.keyDown(
      screen.getByRole("tab", { name: "For insurers (IRDAI)" }),
      {
        key: "ArrowRight",
      },
    );
    expect(all).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(all, { key: "ArrowLeft" });
    fireEvent.keyDown(
      screen.getByRole("tab", { name: "For insurers (IRDAI)" }),
      {
        key: "Home",
      },
    );
    expect(all).toHaveFocus();
    fireEvent.keyDown(all, { key: "a" });
    expect(all).toHaveAttribute("aria-selected", "true");
  });

  it("never says compliant or validated", () => {
    const { container } = render(<RegulatoryMapping />);
    for (const tab of [
      "All frameworks",
      "For lenders (RBI)",
      "For insurers (IRDAI)",
    ]) {
      fireEvent.click(screen.getByRole("tab", { name: tab }));
      expect(container.textContent!.toLowerCase()).not.toMatch(
        /complian|validated|certified/,
      );
    }
  });
});

describe("formatIsoDate", () => {
  it("prints day, short month and year without Intl", () => {
    expect(formatIsoDate("2026-12-19")).toBe("19 Dec 2026");
    expect(formatIsoDate("2024-01-05")).toBe("5 Jan 2024");
  });
});

describe("heading order (axe heading-order)", () => {
  it("puts each regulator's documents at level 2 under the level-1 title", () => {
    render(<RegulatoryMapping />);
    fireEvent.click(screen.getByRole("tab", { name: "For insurers (IRDAI)" }));
    expect(screen.queryAllByRole("heading", { level: 3 })).toHaveLength(0);
    expect(
      screen.getByRole("heading", { level: 2, name: "Not covered by Sanket" }),
    ).toBeInTheDocument();
  });
});

describe("valid nesting (hydration)", () => {
  it("never puts a <details> or block element inside a <p>", () => {
    const { container } = render(<RegulatoryMapping />);
    for (const tab of [
      "All frameworks",
      "For lenders (RBI)",
      "For insurers (IRDAI)",
    ]) {
      fireEvent.click(screen.getByRole("tab", { name: tab }));
      expect(
        container.querySelectorAll("p details, p div, p ul, p table, p p"),
      ).toHaveLength(0);
    }
  });
});
