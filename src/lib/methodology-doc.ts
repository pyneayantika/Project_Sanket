/**
 * METHODOLOGY.md for the in-app methodology page (ADR-094): headings with GitHub-style anchors
 * (so the ⓘ references keep their section links), paragraphs, block quotes, bullet and numbered
 * lists, tables, code blocks and rules. Inline marks reuse the Ask Sanket parser with no links
 * allowed, so links to other files become plain text. No raw HTML: the output is data that
 * React renders as escaped text. Pure: the page reads the file at build time.
 */
import { headingAnchor } from "@/config/methodology-refs";
import { parseInline, type Inline } from "@/lib/ask/markdown";

export type DocBlock =
  | { t: "h"; level: 1 | 2 | 3 | 4 | 5 | 6; id: string; text: string }
  | { t: "p"; inl: Inline[] }
  | { t: "quote"; paras: Inline[][] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; start: number; items: Inline[][] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] }
  | { t: "code"; text: string }
  | { t: "hr" };

export type TocEntry = { id: string; text: string };

const NO_LINKS: ReadonlySet<string> = new Set();
const inl = (s: string) => parseInline(s, NO_LINKS);

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*```/;
const RULE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const BULLET = /^[-*]\s+(.*)$/;
const NUMBERED = /^(\d+)[.)]\s+(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** Split a table row on "|", keeping "|" inside inline code. */
function cells(line: string): string[] {
  const body = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const out: string[] = [];
  let cur = "";
  let code = false;
  for (const ch of body) {
    if (ch === "`") code = !code;
    if (ch === "|" && !code) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** Heading text as shown: inline marks dropped. */
const plain = (s: string) => s.replace(/\*\*|`/g, "");

export function parseMethodology(source: string): DocBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: DocBlock[] = [];
  let i = 0;

  const isStart = (line: string) =>
    !line.trim() ||
    HEADING.test(line) ||
    FENCE.test(line) ||
    RULE.test(line) ||
    QUOTE.test(line) ||
    BULLET.test(line) ||
    NUMBERED.test(line) ||
    TABLE_ROW.test(line);

  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }

    if (FENCE.test(line)) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i]!)) body.push(lines[i++]!);
      i++; // closing fence (or end of file)
      blocks.push({ t: "code", text: body.join("\n") });
      continue;
    }

    const h = HEADING.exec(line);
    if (h) {
      const text = plain(h[2]!);
      blocks.push({
        t: "h",
        level: h[1]!.length as 1 | 2 | 3 | 4 | 5 | 6,
        id: headingAnchor(h[2]!.replace(/\*\*/g, "")),
        text,
      });
      i++;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ t: "hr" });
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const paras: string[][] = [[]];
      while (i < lines.length && QUOTE.test(lines[i]!)) {
        const text = QUOTE.exec(lines[i]!)![1]!;
        // A line starting with bold opens a new entry (the version history), as on GitHub
        // each "> **vX:**" line reads as its own paragraph.
        if (!text.trim()) paras.push([]);
        else if (/^\*\*/.test(text) && paras.at(-1)!.length) paras.push([text]);
        else paras.at(-1)!.push(text);
        i++;
      }
      blocks.push({
        t: "quote",
        paras: paras.filter((p) => p.length).map((p) => inl(p.join(" "))),
      });
      continue;
    }

    if (TABLE_ROW.test(line) && TABLE_SEP.test(lines[i + 1] ?? "")) {
      const head = cells(line).map(inl);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && TABLE_ROW.test(lines[i]!)) {
        rows.push(cells(lines[i++]!).map(inl));
      }
      blocks.push({ t: "table", head, rows });
      continue;
    }

    const bullet = BULLET.exec(line);
    const numbered = NUMBERED.exec(line);
    if (bullet || numbered) {
      const ordered = !bullet;
      const marker = ordered ? NUMBERED : BULLET;
      const items: string[][] = [];
      while (i < lines.length) {
        const l = lines[i]!;
        const m = marker.exec(l);
        if (m) {
          items.push([ordered ? m[2]! : m[1]!]);
          i++;
        } else if (l.trim() && /^\s+/.test(l) && items.length) {
          // Continuation line of the item above (indented).
          items.at(-1)!.push(l.trim());
          i++;
        } else break;
      }
      const parsed = items.map((it) => inl(it.join(" ")));
      blocks.push(
        ordered
          ? { t: "ol", start: Number(numbered![1]), items: parsed }
          : { t: "ul", items: parsed },
      );
      continue;
    }

    const para: string[] = [line.trim()];
    i++;
    while (i < lines.length && !isStart(lines[i]!))
      para.push(lines[i++]!.trim());
    blocks.push({ t: "p", inl: inl(para.join(" ")) });
  }
  return blocks;
}

/** The numbered sections (level 2) for the page's contents list. */
export function tableOfContents(blocks: readonly DocBlock[]): TocEntry[] {
  return blocks.flatMap((b) =>
    b.t === "h" && b.level === 2 ? [{ id: b.id, text: b.text }] : [],
  );
}
