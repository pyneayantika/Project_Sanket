/**
 * M7 Early Warning preview (ADR-097): until V1 ships the live alerts, /alerts says what is
 * coming, why, and what to use today. Static text from EARLY_WARNING_PREVIEW; nothing is
 * fetched and no alert is shown. Panels on the dark ground (ADR-092).
 */
import Link from "next/link";
import { BandBadge } from "@/components/kpi/band-badge";
import {
  EARLY_WARNING_PREVIEW as P,
  type PlanFeature,
} from "@/config/early-warning-preview";

const panel = "rounded-lg border border-border bg-card p-5";

const PRIORITY_LABEL = {
  P0: "Must ship",
  P1: "Should ship",
  P2: "If time allows",
} as const;

function FeatureCard({ f }: { f: PlanFeature }) {
  return (
    <li className="flex flex-col gap-1.5 rounded-md border border-border bg-background/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground">{f.id}</span>
        <span className="text-sm font-semibold">{f.title}</span>
        {f.liveHref ? (
          <Link
            href={f.liveHref}
            className="ml-auto rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-brand-foreground"
          >
            Live now
          </Link>
        ) : (
          f.priority && (
            <span className="ml-auto rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
              {f.priority} · {PRIORITY_LABEL[f.priority]}
            </span>
          )
        )}
      </div>
      <p className="text-xs leading-5 text-muted-foreground">{f.what}</p>
    </li>
  );
}

/** Grey bars where values will be: the layout, with nothing that reads as a real alert. */
function Bar({ w }: { w: string }) {
  return (
    <span aria-hidden className={`block h-2.5 rounded-full bg-muted ${w}`} />
  );
}

export function EarlyWarningPreview() {
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
          {P.title}
          <span className="rounded-full border border-dashed border-muted-foreground px-2.5 py-0.5 text-xs font-medium">
            {P.stage}
          </span>
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{P.lead}</p>
        <p
          role="note"
          aria-label="Release status"
          className="w-fit rounded-md border border-border bg-card px-3 py-2 text-sm"
        >
          {P.notLive}
        </p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section
          aria-labelledby="ew-why"
          className={`${panel} flex flex-col gap-3`}
        >
          <h2 id="ew-why" className="text-base font-semibold">
            {P.why.title}
          </h2>
          <p className="text-sm text-muted-foreground">{P.why.text}</p>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border [&>div]:bg-background/40">
            {P.why.tiles.map((t, i) => (
              <div key={t.label} className="flex flex-col gap-1 p-3">
                <dt className="text-xs text-muted-foreground">{t.label}</dt>
                <dd
                  className={`text-2xl font-semibold tabular-nums ${i === 1 ? "text-brand" : ""}`}
                >
                  {t.value}
                </dd>
                <dd className="text-xs text-muted-foreground">{t.note}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">
            {P.why.caveat}{" "}
            <Link href="/backtest" className="underline underline-offset-2">
              Open the Backtest Lab
            </Link>
          </p>
        </section>

        <section
          aria-labelledby="ew-how"
          className={`${panel} flex flex-col gap-3`}
        >
          <h2 id="ew-how" className="text-base font-semibold">
            How it will work
          </h2>
          <ol className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 2xl:grid-cols-4">
            {P.steps.map((s, i) => (
              <li
                key={s.title}
                className="relative flex flex-col gap-1.5 rounded-md border border-border bg-background/40 p-3"
              >
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="grid size-6 place-items-center rounded-full bg-brand text-xs font-bold text-brand-foreground"
                  >
                    {i + 1}
                  </span>
                  <span className="text-sm font-semibold">{s.title}</span>
                  {i < P.steps.length - 1 && (
                    <span
                      aria-hidden
                      className="ml-auto hidden text-muted-foreground 2xl:inline"
                    >
                      →
                    </span>
                  )}
                </span>
                <span className="text-xs leading-5 text-muted-foreground">
                  {s.text}
                </span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">{P.privacy}</p>
        </section>
      </div>

      <section
        aria-labelledby="ew-preview"
        className={`${panel} flex flex-col gap-3`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="ew-preview" className="text-base font-semibold">
            {P.preview.title}
          </h2>
          <p className="text-xs text-muted-foreground">{P.preview.note}</p>
        </div>
        <div
          className="relative overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label="Alert layout preview"
        >
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">
              Layout of the future alert table: {P.preview.columns.join(", ")}.
              No values yet.
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                {P.preview.columns.map((c) => (
                  <th key={c} scope="col" className="py-2 pr-4 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {P.preview.bands.map((band, i) => (
                <tr key={i} className="border-b border-border/60">
                  <td className="py-3 pr-4">
                    <Bar w="w-28" />
                  </td>
                  <td className="py-3 pr-4">
                    <Bar w="w-12" />
                  </td>
                  <td className="py-3 pr-4">
                    <BandBadge band={band} />
                  </td>
                  <td className="py-3 pr-4">
                    <Bar w="w-10" />
                  </td>
                  <td className="py-3 pr-4">
                    <Bar w="w-20" />
                  </td>
                  <td className="py-3 pr-4">
                    <Bar w="w-40" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section
          aria-labelledby="ew-v1a"
          className={`${panel} flex flex-col gap-3`}
        >
          <div>
            <h2 id="ew-v1a" className="text-base font-semibold">
              {P.public.title}
            </h2>
            <p className="text-sm text-muted-foreground">{P.public.text}</p>
          </div>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2">
            {P.public.features.map((f) => (
              <FeatureCard key={f.id} f={f} />
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="ew-v1b"
          className={`${panel} flex flex-col gap-3`}
        >
          <div>
            <h2 id="ew-v1b" className="text-base font-semibold">
              {P.pilot.title}
            </h2>
            <p className="text-sm text-muted-foreground">{P.pilot.text}</p>
          </div>
          <ul className="flex flex-col gap-2">
            {P.pilot.features.map((f) => (
              <FeatureCard key={f.id} f={f} />
            ))}
          </ul>
        </section>
      </div>

      <section
        aria-labelledby="ew-today"
        className={`${panel} flex flex-col gap-3`}
      >
        <h2 id="ew-today" className="text-base font-semibold">
          {P.today.title}
        </h2>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {P.today.links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="flex h-full flex-col gap-1 rounded-md border border-border bg-background/40 p-3 hover:border-brand"
              >
                <span className="text-sm font-semibold text-brand">
                  {l.label} →
                </span>
                <span className="text-xs text-muted-foreground">{l.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-xs text-muted-foreground">{P.footer}</p>
    </div>
  );
}
