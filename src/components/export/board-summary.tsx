"use client";
/**
 * Board summary (PRD M11, ROADMAP 4.5, ADR-060): two printable A4 pages. "Download PDF" opens
 * the browser's print dialog ("Save as PDF"). Page 1 is the chronic headline for the header's
 * horizon and scenario; page 2 the event in use. Both are run in a short-lived worker, so the
 * summary is complete whichever mode the app is in. Every page carries the disclaimer, the
 * methodology version, data mode, assumptions state and date (RULES §6–7).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { BandBadge } from "@/components/kpi";
import {
  DISCLAIMER,
  ILLUSTRATIVE_CLAIMS_LABEL,
  SUGGESTED_ACTIONS_NOTE,
} from "@/config";
import { boardData, type BoardData } from "@/lib/export/board";
import { assumptionsState, contextLabel } from "@/lib/export/workbook";
import { DATA_MODE_LABELS, METHODOLOGY_VERSION } from "@/config";
import { formatCrore, formatPercent } from "@/lib/format";
import {
  selectDataMode,
  type AppState,
  type AppStore,
} from "@/store/app-store";
import { useAppStore } from "@/store/provider";
import { useSideRuns, type CreateEngine } from "@/store/use-side-runs";

const depsOf = (s: AppState) => [
  s.hazard,
  s.demo,
  s.upload,
  s.horizon,
  s.scenario,
  s.assumptions,
  s.mode,
  s.event,
];

const activeEvent = (s: AppState) => (s.mode === "event" ? s.event : null);

const build = (s: AppStore, at: string) => {
  const chronic = s.chronicInput(at);
  if (!chronic) return null;
  const ev = activeEvent(s);
  const event = ev ? s.eventInput(ev, at) : null;
  return event ? [chronic, event] : [chronic];
};

const th = "py-1 pr-2 text-left font-medium";
const thr = "py-1 pr-2 text-right font-medium";
const td = "py-1 pr-2 text-right tabular-nums";

function Page({
  title,
  page,
  stamp,
  children,
}: {
  title: string;
  page: number;
  stamp: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`board-page-${page}`}
      className={`${page === 1 ? "print:break-after-page " : ""}flex flex-col gap-4 rounded-md border border-border p-6 print:min-h-[265mm] print:rounded-none print:border-0 print:p-0`}
    >
      <header className="flex flex-col gap-1 border-b border-border pb-2">
        <p className="text-xs text-muted-foreground">
          Sanket · Board summary · page {page} of 2
        </p>
        <h2 id={`board-page-${page}`} className="text-xl font-semibold">
          {title}
        </h2>
        <p className="text-xs text-muted-foreground">{stamp}</p>
      </header>
      <div className="flex flex-1 flex-col gap-4">{children}</div>
      <footer className="border-t border-border pt-2 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">{DISCLAIMER}</p>
        <p>{stamp}</p>
      </footer>
    </section>
  );
}

function Kpis({
  items,
}: {
  items: { label: string; value: ReactNode; note?: string }[];
}) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map((k) => (
        <div
          key={k.label}
          className="rounded-xl border border-border p-2 bg-card"
        >
          <dt className="text-xs text-muted-foreground">{k.label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{k.value}</dd>
          {k.note && (
            <dd className="text-[11px] text-muted-foreground">{k.note}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}

function ChronicPage({ data }: { data: BoardData }) {
  const k = data.kpis;
  return (
    <>
      <Kpis
        items={[
          {
            label: "Group exposure",
            value: formatCrore(k.exposure),
            note: "EAD + sum insured",
          },
          {
            label: "Exposure-weighted climate risk score",
            value: (
              <span className="flex items-center gap-2">
                {k.ewcrs === null ? "—" : k.ewcrs.toFixed(1)}
                <BandBadge band={k.band} />
              </span>
            ),
          },
          {
            label: "Concentration CI10",
            value: formatPercent(k.ci10),
            note: "Exposure in the top 10% districts by score",
          },
          {
            label: "ΔECL lending",
            value: formatCrore(k.deltaEcl),
            note: "Climate-adjusted minus base ECL",
          },
          {
            label: "AAL insurance",
            value: formatCrore(k.insuranceLoss),
            note: "Illustrative",
          },
          {
            label: "Group climate loss",
            value: formatCrore(k.loss),
            note: k.lossLabel,
          },
        ]}
      />
      <div>
        <h3 className="mb-1 text-sm font-semibold">By entity</h3>
        <table className="w-full text-xs">
          <caption className="sr-only">Board summary by entity</caption>
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th scope="col" className={th}>
                Entity
              </th>
              <th scope="col" className={thr}>
                Exposure
              </th>
              <th scope="col" className={thr}>
                In Red
              </th>
              <th scope="col" className={thr}>
                Score
              </th>
              <th scope="col" className={thr}>
                ΔECL
              </th>
              <th scope="col" className={thr}>
                AAL
              </th>
              <th scope="col" className={thr}>
                Loss
              </th>
            </tr>
          </thead>
          <tbody>
            {data.entities.map((e) => (
              <tr key={e.label} className="border-b border-border/60">
                <th scope="row" className="py-1 pr-2 text-left font-normal">
                  {e.label}
                </th>
                <td className={td}>{formatCrore(e.exposure)}</td>
                <td className={td}>
                  {e.redShare === null ? "—" : formatPercent(e.redShare)}
                </td>
                <td className={td}>
                  {e.ewcrs === null ? "—" : e.ewcrs.toFixed(1)}
                </td>
                <td className={td}>{formatCrore(e.deltaEcl)}</td>
                <td className={td}>{formatCrore(e.insuranceLoss)}</td>
                <td className={td}>{formatCrore(e.loss)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h3 className="mb-1 text-sm font-semibold">
          Group hotspots ({data.hotspotCount}
          {data.hotspotCount > data.hotspots.length
            ? `, top ${data.hotspots.length} by exposure`
            : ""}
          )
        </h3>
        {data.hotspots.length === 0 ? (
          <p className="text-xs">
            No district is a group hotspot for this horizon and scenario.
          </p>
        ) : (
          <table className="w-full text-xs">
            <caption className="sr-only">Group hotspots</caption>
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className={th}>
                  District
                </th>
                <th scope="col" className={th}>
                  State
                </th>
                <th scope="col" className={thr}>
                  Score
                </th>
                <th scope="col" className={thr}>
                  Exposure
                </th>
                <th scope="col" className={th}>
                  Top-decile entities
                </th>
              </tr>
            </thead>
            <tbody>
              {data.hotspots.map((h) => (
                <tr key={h.code} className="border-b border-border/60">
                  <th scope="row" className="py-1 pr-2 text-left font-normal">
                    {h.name}
                  </th>
                  <td className="py-1 pr-2">{h.state}</td>
                  <td className={td}>{h.score.toFixed(1)}</td>
                  <td className={td}>{formatCrore(h.exposure)}</td>
                  <td className="py-1 pr-2">
                    {h.byEntity
                      .filter((e) => e.topDecile)
                      .map((e) => e.entity)
                      .join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-1 text-[11px] text-muted-foreground">
          Hotspot: Red on the group district score and in the top 10% of
          exposure for at least two entities (METHODOLOGY §6.5).
        </p>
      </div>
    </>
  );
}

function EventPage({ data }: { data: BoardData }) {
  const ev = data.event;
  if (!ev)
    return (
      <p className="text-sm">
        No event is running. Run one in the{" "}
        <Link href="/simulator" className="underline underline-offset-2">
          Event Simulator
        </Link>{" "}
        to add its result to this page.
      </p>
    );
  const r = ev.results;
  return (
    <>
      <p className="text-sm">
        <span className="font-semibold">{ev.name}</span>: {ev.definition}.
      </p>
      <Kpis
        items={[
          {
            label: "Group event loss",
            value: formatCrore(r.groupLoss),
            note: "ΔECL lending + illustrative claims",
          },
          { label: "ΔECL lending", value: formatCrore(r.deltaEcl) },
          {
            label: "Illustrative claims",
            value: formatCrore(r.claims),
            note: ILLUSTRATIVE_CLAIMS_LABEL,
          },
          {
            label: "Exposure in the footprint",
            value: formatCrore(r.footprintExposure),
          },
          { label: "Base ECL in the footprint", value: formatCrore(r.baseEcl) },
          {
            label: "Expected loss with the event",
            value: formatCrore(r.totalWithBase),
          },
        ]}
      />
      <div className="grid grid-cols-2 gap-4">
        <div>
          <h3 className="mb-1 text-sm font-semibold">By entity</h3>
          <table className="w-full text-xs">
            <caption className="sr-only">Event loss by entity</caption>
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className={th}>
                  Entity
                </th>
                <th scope="col" className={thr}>
                  Loss
                </th>
                <th scope="col" className={thr}>
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {r.byEntity.map((e) => (
                <tr key={e.key} className="border-b border-border/60">
                  <th scope="row" className="py-1 pr-2 text-left font-normal">
                    {e.label}
                  </th>
                  <td className={td}>{formatCrore(e.loss)}</td>
                  <td className={td}>
                    {e.share === null ? "—" : formatPercent(e.share)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold">Top districts</h3>
          <table className="w-full text-xs">
            <caption className="sr-only">
              Event loss by district, top districts
            </caption>
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th scope="col" className={th}>
                  District
                </th>
                <th scope="col" className={thr}>
                  Loss
                </th>
              </tr>
            </thead>
            <tbody>
              {ev.topDistricts.map((d) => (
                <tr key={d.key} className="border-b border-border/60">
                  <th scope="row" className="py-1 pr-2 text-left font-normal">
                    {d.label}
                  </th>
                  <td className={td}>{formatCrore(d.loss)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3 className="mb-1 text-sm font-semibold">Suggested actions</h3>
        <p className="mb-1 text-[11px] text-muted-foreground">
          {SUGGESTED_ACTIONS_NOTE}
        </p>
        {ev.actions.length === 0 ? (
          <p className="text-xs">No rule fires for this event.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-xs">
            {ev.actions.map((a, i) => (
              <li key={a.id}>
                <span className="font-medium">{a.action}.</span>{" "}
                {a.districts.length}{" "}
                {a.districts.length === 1 ? "district" : "districts"},{" "}
                {formatCrore(a.exposure)} exposure (
                {ev.actionDistricts[i]!.join(", ")}
                {a.districts.length > ev.actionDistricts[i]!.length
                  ? ", …"
                  : ""}
                )
                {a.reserve !== null &&
                  `; reserve basis ${formatCrore(a.reserve)}`}
                .
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function BoardSummary({
  createEngine,
}: {
  createEngine?: CreateEngine;
}) {
  const hazard = useAppStore((s) => s.hazard);
  const stamp = useAppStore((s) =>
    [
      `Methodology ${METHODOLOGY_VERSION}`,
      DATA_MODE_LABELS[selectDataMode(s)],
      assumptionsState(s.assumptions),
      s.horizon === "baseline"
        ? "Baseline (observed)"
        : `${s.horizon}, ${s.scenario} scenario`,
    ].join(" · "),
  );
  const run = useSideRuns(
    depsOf,
    build,
    (outputs, s) => {
      const ev = activeEvent(s);
      return {
        data: boardData(
          outputs[0]!,
          s.hazard ?? [],
          ev && outputs[1] ? { output: outputs[1], spec: ev } : null,
        ),
        context: contextLabel(outputs[0]!.meta),
        date: new Date().toISOString().slice(0, 10),
      };
    },
    createEngine,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2 print:hidden">
        <h1 className="text-2xl font-semibold tracking-tight">Board summary</h1>
        <p className="text-sm text-muted-foreground">
          Two A4 pages for the board pack. &quot;Download PDF&quot; opens your
          browser&apos;s print dialog: choose &quot;Save as PDF&quot;. Page 1 is
          chronic risk for the horizon and scenario in the header; page 2 is the
          event running in the Event Simulator.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            disabled={run.status !== "ready"}
            className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            Download PDF
          </button>
          <Link href="/export" className="text-sm underline underline-offset-2">
            Back to exports
          </Link>
          <p role="status" className="text-sm text-muted-foreground">
            {run.status === "error"
              ? `The summary could not be prepared: ${run.message}`
              : run.status === "ready"
                ? "Summary ready."
                : hazard
                  ? "Preparing the summary…"
                  : "Loading the data…"}
          </p>
        </div>
      </div>

      {run.status === "ready" && (
        <>
          <Page
            page={1}
            title={`Group climate risk: ${run.value.context}`}
            stamp={`${run.value.date} · ${stamp}`}
          >
            <ChronicPage data={run.value.data} />
          </Page>
          <Page
            page={2}
            title="Event result"
            stamp={`${run.value.date} · ${stamp}`}
          >
            <EventPage data={run.value.data} />
          </Page>
        </>
      )}
    </div>
  );
}
