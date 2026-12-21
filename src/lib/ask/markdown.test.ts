import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  parseInline,
  parseMarkdown,
  type Block,
  type Inline,
} from "./markdown";

const ALLOWED = new Set(["/", "/map"]);

/** The answer the live site gave on 2026-12-21 (ADR-082). */
const LIVE_ANSWER = `The three districts are:

| Rank | District code | Group climate‑risk score |
|------|---------------|--------------------------|
| 1    | **568**       | **89.96** |
| 2    | **730**       | **89.18** |

These scores come from the group summary.`;

describe("Ask answer Markdown (ADR-082)", () => {
  it("turns the live answer's table into a table, not pipes", () => {
    const blocks = parseMarkdown(LIVE_ANSWER, ALLOWED);
    expect(blocks.map((b) => b.t)).toEqual(["p", "table", "p"]);
    const table = blocks[1] as Extract<Block, { t: "table" }>;
    expect(table.head).toHaveLength(3);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]![1]).toEqual([{ t: "strong", v: "568" }]);
  });

  it("parses bold, code and allowed links", () => {
    expect(
      parseInline(
        "See **Red** `getTopDistricts` on the [Hazard Map](/map).",
        ALLOWED,
      ),
    ).toEqual([
      { t: "text", v: "See " },
      { t: "strong", v: "Red" },
      { t: "text", v: " " },
      { t: "code", v: "getTopDistricts" },
      { t: "text", v: " on the " },
      { t: "link", label: "Hazard Map", href: "/map" },
      { t: "text", v: "." },
    ]);
  });

  it("parses italics but leaves a lone asterisk or a list marker alone", () => {
    expect(parseInline("*Baseline · Delayed* view", ALLOWED)).toEqual([
      { t: "em", v: "Baseline · Delayed" },
      { t: "text", v: " view" },
    ]);
    expect(parseInline("5 * 3 = 15", ALLOWED)).toEqual([
      { t: "text", v: "5 * 3 = 15" },
    ]);
    expect(parseInline("**bold** and *it*", ALLOWED).map((n) => n.t)).toEqual([
      "strong",
      "text",
      "em",
    ]);
  });

  it("drops links that are not allowed in-app screens, keeping the label", () => {
    for (const href of [
      "https://example.com",
      "javascript:alert(1)",
      "//evil.test/map",
      "/map?x=1",
      "/alerts",
    ]) {
      const nodes = parseInline(`[Open](${href})`, ALLOWED);
      expect(nodes.some((n) => n.t === "link")).toBe(false);
      expect(nodes[0]).toMatchObject({
        t: "text",
        v: expect.stringMatching(/^Open/),
      });
    }
  });

  it("keeps HTML as plain text", () => {
    const blocks = parseMarkdown("<script>alert(1)</script> <b>x</b>", ALLOWED);
    expect(blocks).toEqual([
      { t: "p", inl: [{ t: "text", v: "<script>alert(1)</script> <b>x</b>" }] },
    ]);
  });

  it("parses bullet and numbered lists, and headings as bold lines", () => {
    const blocks = parseMarkdown(
      "### Top\n- one\n- **two**\n\n1. first\n2) second\nAfter",
      ALLOWED,
    );
    expect(blocks).toEqual([
      { t: "p", inl: [{ t: "strong", v: "Top" }] },
      {
        t: "ul",
        items: [[{ t: "text", v: "one" }], [{ t: "strong", v: "two" }]],
      },
      {
        t: "ol",
        items: [[{ t: "text", v: "first" }], [{ t: "text", v: "second" }]],
      },
      { t: "p", inl: [{ t: "text", v: "After" }] },
    ]);
  });

  it("joins wrapped lines into one paragraph and splits on blank lines", () => {
    expect(parseMarkdown("a\nb\n\nc", ALLOWED)).toEqual([
      { t: "p", inl: [{ t: "text", v: "a b" }] },
      { t: "p", inl: [{ t: "text", v: "c" }] },
    ]);
  });

  it("a pipe line without a rule row stays a paragraph", () => {
    expect(parseMarkdown("| not | a table |", ALLOWED)[0]!.t).toBe("p");
  });

  it("never throws, and every link it emits is allowed (property)", () => {
    const piece = fc.constantFrom(
      "**",
      "`",
      "[",
      "]",
      "(",
      ")",
      "|",
      "---",
      "\n",
      "- ",
      "1. ",
      "# ",
      "/map",
      "/x",
      "https://a.b",
      " ",
      "text",
    );
    fc.assert(
      fc.property(fc.array(piece, { maxLength: 60 }), (parts) => {
        const blocks = parseMarkdown(parts.join(""), ALLOWED);
        const inlines: Inline[] = blocks.flatMap((b) =>
          b.t === "p"
            ? b.inl
            : b.t === "table"
              ? [...b.head.flat(), ...b.rows.flat(2)]
              : b.items.flat(),
        );
        for (const n of inlines) {
          if (n.t === "link") expect(ALLOWED.has(n.href)).toBe(true);
        }
      }),
      { numRuns: 300 },
    );
  });
});
