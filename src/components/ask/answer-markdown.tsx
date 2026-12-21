import Link from "next/link";
import { Fragment } from "react";
import { parseMarkdown, type Inline } from "@/lib/ask/markdown";
import { ASK_LINKABLE_SCREENS } from "@/lib/llm/prompt";

const ALLOWED = new Set(ASK_LINKABLE_SCREENS.map((s) => s.href));

function Inlines({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => (
        <Fragment key={i}>
          {n.t === "text" && n.v}
          {n.t === "strong" && <strong className="font-semibold">{n.v}</strong>}
          {n.t === "em" && <em>{n.v}</em>}
          {n.t === "code" && (
            <code className="rounded bg-muted px-1 font-mono text-xs">
              {n.v}
            </code>
          )}
          {n.t === "link" && (
            <Link
              href={n.href}
              className="font-medium underline underline-offset-2"
            >
              {n.label}
            </Link>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** Renders an Ask Sanket answer: safe Markdown subset, in-app links only (ADR-082). */
export function AnswerMarkdown({ text }: { text: string }) {
  const blocks = parseMarkdown(text, ALLOWED);
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      {blocks.map((b, i) => {
        if (b.t === "p") {
          return (
            <p key={i}>
              <Inlines nodes={b.inl} />
            </p>
          );
        }
        if (b.t === "ul" || b.t === "ol") {
          const List = b.t;
          return (
            <List
              key={i}
              className={`space-y-1 pl-5 ${b.t === "ul" ? "list-disc" : "list-decimal"}`}
            >
              {b.items.map((item, j) => (
                <li key={j}>
                  <Inlines nodes={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <div key={i} className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border">
                  {b.head.map((c, j) => (
                    <th key={j} scope="col" className="px-2 py-1 font-medium">
                      <Inlines nodes={c} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r} className="border-b border-border last:border-0">
                    {row.map((c, j) => (
                      <td key={j} className="px-2 py-1 tabular-nums">
                        <Inlines nodes={c} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
