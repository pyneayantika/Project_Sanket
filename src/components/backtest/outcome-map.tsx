"use client";
/**
 * Hits / misses map (PRD M12): districts coloured by outcome for one method. Leaflet and the
 * boundary file load only when this mounts (ADR-049). The legend carries the counts and the
 * table below the map lists every flagged or stressed district, so the map is not the only
 * way to read the result.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo } from "react";
import { BACKTEST_OUTCOME_STYLE, MAP } from "@/config";
import type { BacktestOutcomeCode } from "@/config";
import type { BacktestResult } from "@/engine/backtest";
import {
  outcomeByDistrict,
  outcomeColour,
  outcomeDetail,
} from "@/lib/backtest-lab";
import { escapeHtml, type DistrictView } from "@/lib/hazard-map";
import { useAppStore } from "@/store/provider";

const LeafletMap = dynamic(
  () => import("@/components/map/leaflet-map").then((m) => m.LeafletMap),
  { ssr: false, loading: () => <Placeholder text="Loading the map…" /> },
);

const HEIGHT = "h-[440px]";
const NO_VIEWS = new Map<string, DistrictView>();
const ORDER = ["TP", "FN", "FP", "TN", "none"] as const;

function Placeholder({ text }: { text: string }) {
  return (
    <div
      className={`flex ${HEIGHT} w-full items-center justify-center rounded-md border border-border text-center text-sm text-muted-foreground`}
    >
      {text}
    </div>
  );
}

export function OutcomeMap({
  result,
  methodLabel,
  names,
}: {
  result: BacktestResult;
  methodLabel: string;
  /** District code → "District, State". */
  names: ReadonlyMap<string, string>;
}) {
  const boundaries = useAppStore((s) => s.boundaries);
  const boundariesLoad = useAppStore((s) => s.boundariesLoad);
  const loadBoundaries = useAppStore((s) => s.loadBoundaries);
  useEffect(() => {
    void loadBoundaries();
  }, [loadBoundaries]);

  const outcomes = useMemo(() => outcomeByDistrict(result), [result]);
  const colourOf = useCallback(
    (code: string | null) => outcomeColour(outcomes, code),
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
  const listed = result.outcomes.filter((o) => o.outcome !== "TN");

  return (
    <div className="flex flex-col gap-2">
      {boundariesLoad.status === "error" ? (
        <Placeholder
          text={`The map could not be drawn (${boundariesLoad.error.message}). The table below lists the same districts.`}
        />
      ) : boundaries ? (
        <LeafletMap
          shapes={boundaries}
          views={NO_VIEWS}
          selected={null}
          onSelect={() => {}}
          colourOf={colourOf}
          tooltipOf={tooltipOf}
          heightClass={HEIGHT}
          label={`Map of India's districts coloured by ${methodLabel} backtest outcome: ${counts.TP} hits, ${counts.FN} misses, ${counts.FP} false alarms, ${counts.TN} all clear. The table below lists the same districts.`}
        />
      ) : (
        <Placeholder text="Loading the map…" />
      )}
      <ul
        aria-label="Map legend"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs"
      >
        {ORDER.map((k) => (
          <li key={k} className="inline-flex items-center gap-1">
            <span
              aria-hidden
              className="inline-block size-2.5 rounded-sm border border-border"
              style={{ background: BACKTEST_OUTCOME_STYLE[k].colour }}
            />
            {BACKTEST_OUTCOME_STYLE[k].label}
            {k !== "none" && (
              <span className="tabular-nums">({counts[k]})</span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{MAP.attribution[0]}</p>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium">
          Districts flagged or stressed ({listed.length})
        </summary>
        <div className="max-h-80 overflow-auto">
          <table className="w-full text-xs">
            <caption className="sr-only">
              {methodLabel}: districts that were flagged, stressed, or both
            </caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="py-1 pr-2 text-left font-medium">
                  District
                </th>
                <th scope="col" className="py-1 pr-2 text-left font-medium">
                  Outcome
                </th>
              </tr>
            </thead>
            <tbody>
              {listed.map((o) => (
                <tr key={o.district_code} className="border-b border-border/50">
                  <td className="py-1 pr-2">
                    {names.get(o.district_code) ?? o.district_code}
                  </td>
                  <td className="py-1 pr-2">
                    {outcomeDetail(result, o.district_code)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
