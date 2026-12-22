"use client";
/**
 * Hits / misses map (PRD M12): districts coloured by outcome for one method. Leaflet and the
 * boundary file load only when this mounts (ADR-049). In the command view (ADR-089) the map is
 * dark and fills the column; the legend with the counts floats top right and the method switch
 * top left. The register beside the map lists every flagged or stressed district, so the map is
 * not the only way to read the result.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { BACKTEST_OUTCOME_STYLE, MAP } from "@/config";
import type { BacktestOutcomeCode } from "@/config";
import type { BacktestResult } from "@/engine/backtest";
import {
  outcomeByDistrict,
  outcomeColour,
  outcomeDetail,
  outcomeFill,
} from "@/lib/backtest-lab";
import { escapeHtml, type DistrictView } from "@/lib/hazard-map";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  { ssr: false, loading: () => <Placeholder text="Loading the map…" /> },
);

export const OUTCOME_MAP_HEIGHT =
  "h-[560px] xl:h-[calc(100vh-12rem)] xl:min-h-[680px]";
const NO_VIEWS = new Map<string, DistrictView>();
const ORDER = ["TP", "FN", "FP", "TN", "none"] as const;

function Placeholder({ text }: { text: string }) {
  return (
    <div
      className={`flex ${OUTCOME_MAP_HEIGHT} w-full items-center justify-center rounded-md border border-dashed border-border px-6 text-center text-sm text-muted-foreground`}
    >
      {text}
    </div>
  );
}

export function OutcomeMap({
  result,
  methodLabel,
  names,
  controls,
}: {
  result: BacktestResult;
  methodLabel: string;
  /** District code → "District, State". */
  names: ReadonlyMap<string, string>;
  /** The method switch, floated top left on wide screens. */
  controls?: ReactNode;
}) {
  const boundaries = useAppStore((s) => s.boundaries);
  const boundariesLoad = useAppStore((s) => s.boundariesLoad);
  const loadBoundaries = useAppStore((s) => s.loadBoundaries);
  useEffect(() => {
    void loadBoundaries();
  }, [loadBoundaries]);

  const outcomes = useMemo(() => outcomeByDistrict(result), [result]);
  const colourOf = useCallback(
    (code: string | null) => outcomeColour(outcomes, code, true),
    [outcomes],
  );
  const tooltipOf = useCallback(
    (code: string) =>
      `<strong>${escapeHtml(names.get(code) ?? code)}</strong><br>${escapeHtml(outcomeDetail(result, code))}`,
    [names, result],
  );
  const counts = useMemo(() => {
    const c: Record<BacktestOutcomeCode, number> = {
      TP: 0,
      FP: 0,
      FN: 0,
      TN: 0,
    };
    for (const o of outcomes.values()) c[o]++;
    return c;
  }, [outcomes]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative flex flex-col gap-2">
        {controls && (
          <div className="lg:absolute lg:top-3 lg:left-3 lg:z-[500]">
            {controls}
          </div>
        )}
        <div className="rounded-md border border-border bg-card p-3 lg:absolute lg:top-3 lg:right-3 lg:z-[500] lg:w-60">
          <p className="text-sm font-semibold">{methodLabel}</p>
          <p className="text-xs text-muted-foreground">
            Districts by flag and later stress
          </p>
          <ul
            aria-label="Map legend"
            className="mt-2 flex flex-col gap-1 text-xs"
          >
            {ORDER.map((k) => (
              <li key={k} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="inline-block size-3 shrink-0 rounded-full border border-border"
                  style={{ background: outcomeFill(k, true) }}
                />
                <span className="flex-1">
                  {BACKTEST_OUTCOME_STYLE[k].label}
                </span>
                {k !== "none" && (
                  <span className="tabular-nums">({counts[k]})</span>
                )}
              </li>
            ))}
          </ul>
        </div>
        {boundariesLoad.status === "error" ? (
          <Placeholder
            text={`The map could not be drawn (${boundariesLoad.error.message}). The register lists the same districts.`}
          />
        ) : boundaries ? (
          <LeafletMap
            shapes={boundaries}
            views={NO_VIEWS}
            selected={null}
            onSelect={() => {}}
            colourOf={colourOf}
            tooltipOf={tooltipOf}
            heightClass={OUTCOME_MAP_HEIGHT}
            tone="dark"
            zoomPosition="bottomright"
            label={`Map of India's districts coloured by ${methodLabel} backtest outcome: ${counts.TP} hits, ${counts.FN} misses, ${counts.FP} false alarms, ${counts.TN} all clear. The register lists the same districts.`}
          />
        ) : (
          <Placeholder text="Loading the map…" />
        )}
      </div>
      <p className="text-xs text-muted-foreground">{MAP.attribution[0]}</p>
    </div>
  );
}

/** Every district flagged, stressed or both for one method: the map's table alternative. */
export function OutcomeRegister({
  result,
  methodLabel,
  names,
}: {
  result: BacktestResult;
  methodLabel: string;
  names: ReadonlyMap<string, string>;
}) {
  const listed = result.outcomes.filter((o) => o.outcome !== "TN");
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={`${methodLabel} register, scrollable`}
      className="max-h-[calc(100vh-14rem)] min-h-64 overflow-auto rounded-md bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <table className="w-full text-xs">
        <caption className="sr-only">
          {methodLabel}: districts that were flagged, stressed, or both
        </caption>
        <thead className="sticky top-0 bg-card">
          <tr className="border-b border-border">
            <th scope="col" className="px-3 py-2 text-left font-medium">
              District
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Outcome
            </th>
          </tr>
        </thead>
        <tbody>
          {listed.map((o) => (
            <tr
              key={o.district_code}
              className="border-b border-border/50 align-top"
            >
              <td className="px-3 py-1.5">
                <span className="flex items-start gap-2">
                  <span
                    aria-hidden
                    className="mt-1 inline-block size-2.5 shrink-0 rounded-full"
                    style={{ background: outcomeFill(o.outcome, true) }}
                  />
                  {names.get(o.district_code) ?? o.district_code}
                </span>
              </td>
              <td className="px-3 py-1.5 text-muted-foreground">
                {outcomeDetail(result, o.district_code)}
              </td>
            </tr>
          ))}
          {listed.length === 0 && (
            <tr>
              <td colSpan={2} className="px-3 py-3 text-muted-foreground">
                No district was flagged or stressed.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
