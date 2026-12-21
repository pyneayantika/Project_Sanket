"use client";
import { useEffect, useRef } from "react";
import { ENTITIES, MAP, PERILS, SEGMENTS } from "@/config";
import type { DistrictExposure, DistrictView } from "@/lib/hazard-map";
import { formatCrore } from "@/lib/format";

const TOP_SEGMENTS = 3;
const bandLabel = { green: "Green", amber: "Amber", red: "Red" } as const;

/** Side panel for a clicked district: scores, group exposure by entity, top segments. */
export function DistrictPanel({
  view,
  exposure,
  groupScore,
  onClose,
}: {
  view: DistrictView;
  exposure: DistrictExposure | undefined;
  /** Exposure-weighted group district score from the engine (A-23), when scored. */
  groupScore: number | null | undefined;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Move focus (and the page) to the panel when a district is chosen, e.g. from the table.
  useEffect(() => {
    heading.current?.focus();
  }, [view.code]);
  return (
    <section
      aria-labelledby="district-panel-title"
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 text-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2
            id="district-panel-title"
            ref={heading}
            tabIndex={-1}
            className="text-base font-semibold outline-none"
          >
            {view.name}
          </h2>
          <p className="text-muted-foreground">{view.state}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-border px-2 py-1 text-xs"
        >
          Close
        </button>
      </div>

      <div>
        <h3 className="mb-1 font-medium">Hazard scores</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {PERILS.map((p) => {
            const s = view.perils[p];
            return (
              <div key={p} className="contents">
                <dt>{MAP.perilLabels[p]}</dt>
                <dd className="tabular-nums">
                  {s === null ? MAP.noDataLabel(p) : s.toFixed(1)}
                </dd>
              </div>
            );
          })}
          <dt>Confidence</dt>
          <dd>{view.confidence}</dd>
          {groupScore !== undefined && (
            <>
              <dt>Group score</dt>
              <dd className="tabular-nums">
                {groupScore === null
                  ? "Not scored"
                  : `${groupScore.toFixed(1)} (exposure-weighted)`}
              </dd>
            </>
          )}
        </dl>
        {view.band && (
          <p className="mt-1 text-xs text-muted-foreground">
            Selected view: {view.score!.toFixed(1)}, {bandLabel[view.band]}
          </p>
        )}
      </div>

      <div>
        <h3 className="mb-1 font-medium">Group exposure here</h3>
        {exposure ? (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              {ENTITIES.map((e) => (
                <div key={e} className="contents">
                  <dt>{e}</dt>
                  <dd className="tabular-nums">
                    {formatCrore(exposure.byEntity[e] ?? 0)}
                  </dd>
                </div>
              ))}
              <dt className="font-medium">Total</dt>
              <dd className="font-medium tabular-nums">
                {formatCrore(exposure.total)}
              </dd>
            </dl>
            <h3 className="mt-3 mb-1 font-medium">Top segments</h3>
            <ol className="list-decimal pl-5">
              {exposure.segments.slice(0, TOP_SEGMENTS).map((s) => (
                <li key={s.segment}>
                  {SEGMENTS[s.segment].label}:{" "}
                  <span className="tabular-nums">
                    {formatCrore(s.exposure)}
                  </span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className="text-muted-foreground">
            The group has no exposure in this district.
          </p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Exposure is EAD for loans and sum insured for policies.
        </p>
      </div>
    </section>
  );
}
