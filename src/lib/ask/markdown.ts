/**
 * Minimal Markdown for Ask Sanket answers (ADR-082): paragraphs, bold, italics, inline code,
 * bullet and numbered lists, tables and links to allowed in-app screens. No raw HTML:
 * the output is data that React renders as escaped text.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "strong"; v: string }
  | { t: "em"; v: string }
  | { t: "code"; v: string }
  | { t: "link"; label: string; href: string };

export type Block =
  | { t: "p"; inl: Inline[] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; items: Inline[][] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] };

const INLINE =
  /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\*([^*\s](?:[^*]*[^*\s])?)\*/g;

/** Parse inline marks. Links survive only when `href` is in `allowedHrefs`. */
export function parseInline(
  text: string,
  allowedHrefs: ReadonlySet<string>,
): Inline[] {
  const out: Inline[] = [];
  const push = (node: Inline) => {
    const last = out[out.length - 1];
    if (node.t === "text" && last?.t === "text") last.v += node.v;
    else if (node.t !== "text" || node.v) out.push(node);
  };
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    push({ t: "text", v: text.slice(at, m.index) });
    if (m[1] !== undefined) push({ t: "strong", v: m[1] });
    else if (m[2] !== undefined) push({ t: "code", v: m[2] });
    else if (m[5] !== undefined) push({ t: "em", v: m[5] });
    else if (allowedHrefs.has(m[4]!)) {
      push({ t: "link", label: m[3]!, href: m[4]! });
    } else push({ t: "text", v: m[3]! });
    at = m.index + m[0].length;
  }
  push({ t: "text", v: text.slice(at) });
  return out;
}

const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

export function parseMarkdown(
  text: string,
  allowedHrefs: ReadonlySet<string>,
): Block[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  const inl = (s: string) => parseInline(s, allowedHrefs);
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", inl: inl(para.join(" ")) });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.trim()) {
      flush();
      continue;
    }
    if (TABLE_ROW.test(line) && TABLE_RULE.test(lines[i + 1] ?? "")) {
      flush();
      const head = cells(line).map(inl);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i]!)) {
        rows.push(cells(lines[i]!).map(inl));
        i++;
      }
      i--;
      blocks.push({ t: "table", head, rows });
      continue;
    }
    const listKind = BULLET.test(line)
      ? "ul"
      : NUMBERED.test(line)
        ? "ol"
        : null;
    if (listKind) {
      flush();
      const re = listKind === "ul" ? BULLET : NUMBERED;
      const items: Inline[][] = [];
      while (i < lines.length && re.test(lines[i]!)) {
        items.push(inl(re.exec(lines[i]!)![1]!));
        i++;
      }
      i--;
      blocks.push({ t: listKind, items });
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      blocks.push({ t: "p", inl: [{ t: "strong", v: heading[1]! }] });
      continue;
    }
    para.push(line.trim());
  }
  flush();
  return blocks;
}
