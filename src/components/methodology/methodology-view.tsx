/**
 * The in-app methodology page (ADR-094): the pilot and version-freeze notes for trial users, a
 * contents list of the numbered sections, then METHODOLOGY.md rendered as escaped text in a
 * panel on the dark ground (ADR-092). Headings keep the anchors the ⓘ references link to.
 */
import { Fragment } from "react";
import {
  METHODOLOGY_STAGE,
  METHODOLOGY_TRIAL_TEXT,
  METHODOLOGY_VERSION,
} from "@/config/version";
import type { Inline } from "@/lib/ask/markdown";
import { tableOfContents, type DocBlock } from "@/lib/methodology-doc";

function Inlines({ nodes }: { nodes: readonly Inline[] }) {
  return (
    <>
      {nodes.map((n, i) => (
        <Fragment key={i}>
          {n.t === "text" && n.v}
          {n.t === "strong" && <strong className="font-semibold">{n.v}</strong>}
          {n.t === "em" && <em>{n.v}</em>}
          {n.t === "code" && (
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
              {n.v}
            </code>
          )}
          {n.t === "link" && n.label}
        </Fragment>
      ))}
    </>
  );
}

const HEADING_CLASS: Record<number, string> = {
  1: "text-2xl font-semibold tracking-tight",
  2: "mt-6 border-t border-border pt-6 text-xl font-semibold",
  3: "mt-4 text-base font-semibold",
  4: "mt-3 text-sm font-semibold",
  5: "mt-3 text-sm font-semibold",
  6: "mt-3 text-sm font-semibold",
};

function Block({ block }: { block: DocBlock }) {
  switch (block.t) {
    case "h": {
      const Tag = `h${Math.min(6, block.level + 1)}` as "h2";
      return (
        <Tag
          id={block.id}
          className={`scroll-mt-28 ${HEADING_CLASS[block.level]}`}
        >
          {block.text}
        </Tag>
      );
    }
    case "p":
      return (
        <p className="text-sm leading-6">
          <Inlines nodes={block.inl} />
        </p>
      );
    case "quote":
      return (
        <div className="flex flex-col gap-2 border-l-2 border-border pl-4 text-sm leading-6 text-muted-foreground">
          {block.paras.map((p, i) => (
            <p key={i}>
              <Inlines nodes={p} />
            </p>
          ))}
        </div>
      );
    case "ul":
      return (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-6">
          {block.items.map((it, i) => (
            <li key={i}>
              <Inlines nodes={it} />
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol
          start={block.start}
          className="flex list-decimal flex-col gap-1 pl-5 text-sm leading-6"
        >
          {block.items.map((it, i) => (
            <li key={i}>
              <Inlines nodes={it} />
            </li>
          ))}
        </ol>
      );
    case "table":
      return (
        <div className="relative overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                {block.head.map((c, i) => (
                  <th key={i} scope="col" className="py-2 pr-4 font-medium">
                    <Inlines nodes={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r, i) => (
                <tr key={i} className="border-b border-border/60 align-top">
                  {r.map((c, j) => (
                    <td key={j} className="py-2 pr-4">
                      <Inlines nodes={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "code":
      return (
        <pre
          tabIndex={0}
          className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-5"
        >
          {block.text}
        </pre>
      );
    case "hr":
      return null;
  }
}

export function MethodologyView({ blocks }: { blocks: readonly DocBlock[] }) {
  const toc = tableOfContents(blocks);
  // The document's own title is replaced by the page's h1.
  const body = blocks.filter((b) => !(b.t === "h" && b.level === 1));
  const panel = "rounded-lg border border-border bg-card p-5";
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
          Methodology {METHODOLOGY_VERSION}
          <span className="rounded-full border border-dashed border-muted-foreground px-2.5 py-0.5 text-xs font-medium">
            {METHODOLOGY_STAGE}
          </span>
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {METHODOLOGY_TRIAL_TEXT.pageIntro}
        </p>
      </header>

      <section
        aria-labelledby="trial-notes"
        className={`${panel} flex flex-col gap-2 text-sm`}
      >
        <h2 id="trial-notes" className="text-base font-semibold">
          For trial participants
        </h2>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>{METHODOLOGY_TRIAL_TEXT.pilot}</li>
          <li data-testid="version-freeze">{METHODOLOGY_TRIAL_TEXT.freeze}</li>
          <li>{METHODOLOGY_TRIAL_TEXT.cite}</li>
        </ul>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[16rem_minmax(0,1fr)]">
        <nav
          aria-label="Methodology sections"
          className={`${panel} h-fit text-sm xl:sticky xl:top-28`}
        >
          <ol className="flex flex-col gap-1.5">
            {toc.map((t) => (
              <li key={t.id}>
                <a
                  href={`#${t.id}`}
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  {t.text}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <article
          aria-label="Methodology document"
          className={`${panel} flex min-w-0 flex-col gap-3`}
        >
          {body.map((b, i) => (
            <Block key={i} block={b} />
          ))}
        </article>
      </div>
    </div>
  );
}
