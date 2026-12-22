import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { METHODOLOGY_REFS, headingAnchor } from "@/config/methodology-refs";
import { METHODOLOGY_VERSION } from "@/config/version";
import { parseMethodology, tableOfContents } from "@/lib/methodology-doc";

const SOURCE = readFileSync(
  path.join(process.cwd(), "docs", "METHODOLOGY.md"),
  "utf8",
);

describe("parseMethodology (ADR-094)", () => {
  it("parses headings with anchors, quotes, lists, tables, code and rules", () => {
    const blocks = parseMethodology(
      [
        "# Title (v1)",
        "",
        "> **v1:** first.",
        "> **v0:** before.",
        "",
        "## 2. Section",
        "",
        "Some `a | b` text,",
        "on two lines.",
        "",
        "- one",
        "  continued",
        "- two",
        "",
        "3. third",
        "4. fourth",
        "",
        "| A | B |",
        "|---|---|",
        "| `x|y` | **2** |",
        "",
        "```",
        "U = 1 + x",
        "```",
        "",
        "---",
      ].join("\n"),
    );
    expect(blocks.map((b) => b.t)).toEqual([
      "h",
      "quote",
      "h",
      "p",
      "ul",
      "ol",
      "table",
      "code",
      "hr",
    ]);
    expect(blocks[0]).toMatchObject({
      level: 1,
      id: "title-v1",
      text: "Title (v1)",
    });
    // Each "> **vX:**" line is its own paragraph, as the version history reads on GitHub.
    expect(blocks[1]).toMatchObject({ t: "quote" });
    expect((blocks[1] as { paras: unknown[] }).paras).toHaveLength(2);
    expect(blocks[3]).toEqual({
      t: "p",
      inl: [
        { t: "text", v: "Some " },
        { t: "code", v: "a | b" },
        { t: "text", v: " text, on two lines." },
      ],
    });
    expect(blocks[4]).toEqual({
      t: "ul",
      items: [[{ t: "text", v: "one continued" }], [{ t: "text", v: "two" }]],
    });
    expect(blocks[5]).toMatchObject({ t: "ol", start: 3 });
    expect(blocks[6]).toEqual({
      t: "table",
      head: [[{ t: "text", v: "A" }], [{ t: "text", v: "B" }]],
      rows: [[[{ t: "code", v: "x|y" }], [{ t: "strong", v: "2" }]]],
    });
    expect(blocks[7]).toEqual({ t: "code", text: "U = 1 + x" });
  });

  it("drops links: no link survives, only its label as text", () => {
    const [p] = parseMethodology("See [the brief](BRIEF.md) for more.");
    expect(p).toEqual({
      t: "p",
      inl: [{ t: "text", v: "See the brief for more." }],
    });
  });

  it("keeps raw HTML as text, never markup", () => {
    const [p] = parseMethodology("<script>alert(1)</script>");
    expect(p).toEqual({
      t: "p",
      inl: [{ t: "text", v: "<script>alert(1)</script>" }],
    });
  });
});

describe("METHODOLOGY.md on the in-app page", () => {
  const blocks = parseMethodology(SOURCE);
  const ids = new Set(blocks.flatMap((b) => (b.t === "h" ? [b.id] : [])));

  it("has the version the header shows in its title", () => {
    expect(blocks[0]).toMatchObject({ t: "h", level: 1 });
    expect((blocks[0] as { text: string }).text).toContain(
      `(${METHODOLOGY_VERSION})`,
    );
  });

  it("has an anchor for every section the ⓘ references link to", () => {
    for (const ref of Object.values(METHODOLOGY_REFS)) {
      expect(ids.has(headingAnchor(ref.heading)), ref.heading).toBe(true);
    }
  });

  it("has unique anchors", () => {
    const all = blocks.flatMap((b) => (b.t === "h" ? [b.id] : []));
    expect(new Set(all).size).toBe(all.length);
  });

  it("lists the numbered sections in the contents, in order", () => {
    const toc = tableOfContents(blocks);
    expect(toc[0]?.text).toBe("1. Framework");
    expect(toc.map((t) => t.text)).toContain("9. Assumptions register");
    expect(toc.map((t) => t.text)).toContain("14. Change control");
  });

  it("closes every code block (an odd fence count would swallow the rest)", () => {
    expect((SOURCE.match(/^\s*```/gm) ?? []).length % 2).toBe(0);
  });
});
