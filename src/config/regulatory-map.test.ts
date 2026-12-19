/**
 * Regulatory mapping (PRD M9, ADR-076): the config mirrors METHODOLOGY.md §15 row for row, links
 * go to the issuers' own sites, and the wording never claims compliance (RULES §4).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  REGULATORY_MAPPINGS,
  REGULATORY_NOT_COVERED,
  REGULATORY_SOURCES,
  SANKET_OUTPUTS,
} from "@/config/regulatory-map";
import { NAV_ITEMS } from "@/components/layout/nav";

const doc = readFileSync(join(process.cwd(), "docs/METHODOLOGY.md"), "utf8");
const section = doc.slice(doc.indexOf("## 15. Regulatory mapping (M9)"));

/** Rows of the markdown table under `heading` (cells trimmed, header and rule dropped). */
function tableRows(heading: string): string[][] {
  const start = section.indexOf(heading);
  expect(start, heading).toBeGreaterThanOrEqual(0);
  const lines = section.slice(start).split("\n");
  const first = lines.findIndex((l) => l.startsWith("|"));
  const rows: string[][] = [];
  for (const line of lines.slice(first)) {
    if (!line.startsWith("|")) break;
    rows.push(
      line
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim()),
    );
  }
  return rows.slice(2);
}

describe("regulatory mapping mirrors METHODOLOGY §15", () => {
  it("has the §15.1 sources with the same reference, status and checked flag", () => {
    const rows = tableRows("### 15.1 Sources");
    const byId = new Map(rows.map((r) => [r[0], r]));
    expect([...byId.keys()].sort()).toEqual(
      REGULATORY_SOURCES.map((s) => s.id).sort(),
    );
    for (const s of REGULATORY_SOURCES) {
      const row = byId.get(s.id)!;
      expect(row[1], s.id).toBe(s.title);
      expect(row[2], s.id).toBe(s.reference);
      expect(row[3], s.id).toBe(s.status);
      expect(row[4], s.id).toBe(s.appliesTo);
      expect(row[5], s.id).toBe(s.checked ? "Checked" : "To verify");
    }
  });

  it("has every §15.2 row with the same output, source, reference, relation and checked flag", () => {
    const rows = tableRows("### 15.2 Mapping");
    expect(rows.map((r) => r[0])).toEqual(REGULATORY_MAPPINGS.map((m) => m.id));
    rows.forEach((row, i) => {
      const m = REGULATORY_MAPPINGS[i];
      expect(row.slice(1), m.id).toEqual([
        m.output,
        m.source,
        m.reference,
        m.relation,
        m.checked ? "Checked" : "To verify",
      ]);
    });
  });

  it("lists every §15.3 item", () => {
    const bullets = section
      .slice(section.indexOf("### 15.3 Not covered"))
      .split("\n")
      .filter((l) => l.startsWith("- **"));
    expect(bullets).toHaveLength(REGULATORY_NOT_COVERED.length);
  });

  it("names each output in §15.2's key and links it to a real page", () => {
    const hrefs = NAV_ITEMS.map((n) => n.href as string);
    for (const o of SANKET_OUTPUTS) {
      expect(section, o.id).toContain(`\`${o.id}\``);
      expect(hrefs, o.id).toContain(o.href);
    }
    const used = new Set(REGULATORY_MAPPINGS.map((m) => m.output));
    expect([...used].sort()).toEqual(SANKET_OUTPUTS.map((o) => o.id).sort());
  });

  it("keeps ids unique and every mapping pointing at a known source", () => {
    const ids = REGULATORY_MAPPINGS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    const sources = new Set(REGULATORY_SOURCES.map((s) => s.id));
    for (const m of REGULATORY_MAPPINGS)
      expect(sources.has(m.source)).toBe(true);
    // Every source is used, so no column on the page is empty.
    expect(new Set(REGULATORY_MAPPINGS.map((m) => m.source))).toEqual(sources);
  });

  it("links only to the issuers' own sites over https", () => {
    const hosts = new Set([
      "www.rbi.org.in",
      "irdai.gov.in",
      "www.ifrs.org",
      "www.sebi.gov.in",
    ]);
    for (const s of REGULATORY_SOURCES) {
      const url = new URL(s.url);
      expect(url.protocol, s.id).toBe("https:");
      expect(hosts.has(url.host), `${s.id}: ${url.host}`).toBe(true);
    }
  });

  it("never claims compliance or validation (RULES §4)", () => {
    const text = JSON.stringify({
      REGULATORY_SOURCES,
      REGULATORY_MAPPINGS,
      REGULATORY_NOT_COVERED,
      SANKET_OUTPUTS,
    }).toLowerCase();
    expect(text).not.toMatch(/complian|validated|certified/);
    const sectionText = section.toLowerCase();
    expect(sectionText).not.toMatch(
      /\bcompliant\b|\bcompliance\b|\bvalidated\b|\bcertified\b/,
    );
    for (const m of REGULATORY_MAPPINGS) {
      expect(["supports", "mapped to"]).toContain(m.relation);
    }
  });
});
