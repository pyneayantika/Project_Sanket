/**
 * Ask Sanket without an AI key (ADR-098): what the feature does, what data it would send, example
 * questions with links to the live figures, and the admin steps folded away. Nothing is sent.
 */
import Link from "next/link";
import { ASK_EXAMPLE_LINKS, ASK_PREVIEW as P } from "@/config/ask-preview";
import { ASK_ILLUSTRATIVE_EXAMPLES } from "@/lib/ask/examples";

const panel = "rounded-lg border border-border bg-card p-5";

export function AskPreview() {
  return (
    <div className="flex flex-col gap-4">
      <div
        role="status"
        className="flex flex-col gap-1 rounded-lg border border-dashed border-muted-foreground/60 bg-card px-5 py-4 text-sm"
      >
        <p className="font-medium">{P.status.title}</p>
        <p className="text-muted-foreground">{P.status.text}</p>
      </div>

      <section
        aria-labelledby="ask-how"
        className={`${panel} flex flex-col gap-3`}
      >
        <h2 id="ask-how" className="text-base font-semibold">
          How it works
        </h2>
        <ol className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
          {P.steps.map((s, i) => (
            <li
              key={s.title}
              className="flex flex-col gap-1.5 rounded-md border border-border bg-background/40 p-3"
            >
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="grid size-6 place-items-center rounded-full bg-brand text-xs font-bold text-brand-foreground"
                >
                  {i + 1}
                </span>
                <span className="text-sm font-semibold">{s.title}</span>
              </span>
              <span className="text-xs leading-5 text-muted-foreground">
                {s.text}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="ask-data"
        className={`${panel} flex flex-col gap-3`}
      >
        <h2 id="ask-data" className="text-base font-semibold">
          {P.data.title}
        </h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          {[
            { ...P.data.sent, mark: "✓", tone: "text-brand" },
            { ...P.data.never, mark: "✕", tone: "text-muted-foreground" },
          ].map((col) => (
            <div
              key={col.label}
              className="rounded-md border border-border bg-background/40 p-3"
            >
              <h3 className="text-sm font-semibold">{col.label}</h3>
              <ul className="mt-2 flex flex-col gap-1.5 text-xs leading-5 text-muted-foreground">
                {col.items.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span aria-hidden className={`font-bold ${col.tone}`}>
                      {col.mark}
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="ask-examples-heading"
        className={`${panel} flex flex-col gap-3`}
      >
        <div>
          <h2 id="ask-examples-heading" className="text-base font-semibold">
            {P.examples.title}
          </h2>
          <p className="text-xs text-muted-foreground">{P.examples.note}</p>
        </div>
        <ul className="flex flex-col gap-3">
          {ASK_ILLUSTRATIVE_EXAMPLES.map((ex) => {
            const link = ASK_EXAMPLE_LINKS[ex.id];
            return (
              <li
                key={ex.id}
                className="flex flex-col gap-2 rounded-md border border-dashed border-border bg-background/40 p-4 text-sm"
              >
                <span className="w-fit rounded bg-muted px-2 py-0.5 text-xs font-medium">
                  Example
                </span>
                <p className="font-medium">{ex.question}</p>
                <p className="text-muted-foreground">{ex.answer}</p>
                {link && (
                  <Link
                    href={link.href}
                    className="w-fit text-xs font-semibold text-brand underline-offset-2 hover:underline"
                  >
                    {link.label} →
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <details className={`${panel} text-sm`}>
        <summary className="cursor-pointer font-medium">
          {P.admin.summary}
        </summary>
        <div className="mt-2 flex flex-col gap-1 text-xs leading-5 text-muted-foreground">
          {P.admin.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      </details>
    </div>
  );
}
