"use client";
/**
 * M8 Assumptions Panel (PRD M8, ROADMAP 3.5, ADR-053): editable β, γ, U_MAX, k_ins, damage
 * ratios and frequency scalars; reset; changed cells marked; ±50% β sensitivity; thresholds
 * shown read-only; the assumptions register from METHODOLOGY §9. Edits live in memory only
 * and re-run the engine; the header shows "Custom assumptions" while any value differs.
 */
import { AssumptionInput } from "@/components/assumptions/assumption-input";
import {
  SensitivityPanel,
  type CreateEngine,
} from "@/components/assumptions/sensitivity-panel";
import { InfoRef } from "@/components/kpi/info-ref";
import {
  ASSUMPTIONS_REGISTER,
  HAZARD,
  INSURANCE_SEGMENTS,
  LENDING_SEGMENTS,
  MAP,
  PERILS,
  RAG,
  READ_ONLY_THRESHOLD_NOTES,
  SEGMENTS,
} from "@/config";
import {
  changedCells,
  DR_BANDS,
  GAMMA_SEGMENTS,
  LOSS_PERILS,
} from "@/lib/assumptions";
import { selectCustomAssumptions } from "@/store/app-store";
import { useAppStore } from "@/store/provider";
import { createEngineWorker } from "@/workers/engine-client";

const BAND_LABEL = { amber: "Amber (40–70)", red: "Red (> 70)" } as const;
const th = "py-2 pr-3 font-medium";
const td = "py-2 pr-3 align-top";

function Section({
  id,
  title,
  info,
  children,
}: {
  id: string;
  title: string;
  info?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="flex items-center gap-2 text-lg font-semibold">
        {title}
        {info}
      </h2>
      {children}
    </section>
  );
}

export function AssumptionsPanel({
  createEngine = createEngineWorker,
}: {
  createEngine?: CreateEngine;
}) {
  const assumptions = useAppStore((s) => s.assumptions);
  const custom = useAppStore(selectCustomAssumptions);
  const reset = useAppStore((s) => s.resetAssumptions);
  const changed = changedCells(assumptions).size;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Assumptions</h1>
        <p className="text-sm text-muted-foreground">
          Every coefficient here is an illustrative assumption (METHODOLOGY §9).
          Change a value and press Enter or leave the box: every page
          recalculates. Changes stay in this browser tab only and are lost on
          reload.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm" role="status">
            {custom
              ? `Custom assumptions: ${changed} ${changed === 1 ? "value" : "values"} changed from METHODOLOGY.md.`
              : "Default assumptions: every value matches METHODOLOGY.md."}
          </p>
          <button
            type="button"
            onClick={reset}
            disabled={!custom}
            className="h-9 rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
          >
            Reset to defaults
          </button>
        </div>
      </div>

      <Section
        id="beta"
        title="PD sensitivity β (A-01)"
        info={<InfoRef refKey="pd" />}
      >
        <p className="text-sm text-muted-foreground">
          PD uplift per unit of hazard (h = score / 100). β also weights the
          perils in each lending segment&apos;s climate risk score.
        </p>
        <div className="overflow-x-auto">
          <table className="text-left text-sm">
            <caption className="sr-only">
              β by lending segment and peril
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className={th}>
                  Segment
                </th>
                {PERILS.map((p) => (
                  <th key={p} scope="col" className={th}>
                    {MAP.perilLabels[p]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {LENDING_SEGMENTS.map((segment) => (
                <tr key={segment} className="border-b border-border">
                  <th scope="row" className={`${td} font-normal`}>
                    {SEGMENTS[segment].label}
                  </th>
                  {PERILS.map((peril) => (
                    <td key={peril} className={td}>
                      <AssumptionInput
                        cell={{ kind: "beta", segment, peril }}
                        label={`β ${SEGMENTS[segment].label}, ${MAP.perilLabels[peril]}`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        id="gamma"
        title="LGD haircut γ (A-02) and caps (A-03, A-10)"
        info={<InfoRef refKey="lgd" />}
      >
        <p className="text-sm text-muted-foreground">
          γ applies to secured loans only; unsecured segments keep their base
          LGD.
        </p>
        <div className="flex flex-wrap gap-8">
          <table className="text-left text-sm">
            <caption className="sr-only">
              γ by secured segment and peril
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className={th}>
                  Segment
                </th>
                {LOSS_PERILS.map((p) => (
                  <th key={p} scope="col" className={th}>
                    {MAP.perilLabels[p]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {GAMMA_SEGMENTS.map((segment) => (
                <tr key={segment} className="border-b border-border">
                  <th scope="row" className={`${td} font-normal`}>
                    {SEGMENTS[segment].label}
                  </th>
                  {LOSS_PERILS.map((peril) => (
                    <td key={peril} className={td}>
                      <AssumptionInput
                        cell={{ kind: "gamma", segment, peril }}
                        label={`γ ${SEGMENTS[segment].label}, ${MAP.perilLabels[peril]}`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="grid grid-cols-[auto_auto] items-start gap-x-4 gap-y-3 text-sm">
            <dt className="pt-1.5">PD uplift cap U_MAX (A-03)</dt>
            <dd>
              <AssumptionInput
                cell={{ kind: "upliftMax" }}
                label="PD uplift cap U_MAX"
              />
            </dd>
            <dt className="pt-1.5">
              Insured collateral keeps this share of γ, k_ins (A-10)
            </dt>
            <dd>
              <AssumptionInput
                cell={{ kind: "insuredCollateralFactor" }}
                label="Insured collateral factor k_ins"
              />
            </dd>
          </dl>
        </div>
      </Section>

      <Section
        id="insurance"
        title="Damage ratios (A-04) and frequency scalars (A-05)"
        info={<InfoRef refKey="aal" />}
      >
        <p className="text-sm text-muted-foreground">
          Share of sum insured lost, by line, peril and band; heat damage is 0
          by method. Red damage ratios also weight the perils in each
          line&apos;s climate risk score. Claims are illustrative, not a
          catastrophe model.
        </p>
        <div className="flex flex-wrap gap-8">
          <table className="text-left text-sm">
            <caption className="sr-only">
              Damage ratios in percent by line, peril and band
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className={th}>
                  Line
                </th>
                <th scope="col" className={th}>
                  Peril
                </th>
                {DR_BANDS.map((b) => (
                  <th key={b} scope="col" className={th}>
                    {BAND_LABEL[b]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {INSURANCE_SEGMENTS.flatMap((segment) =>
                LOSS_PERILS.map((peril) => (
                  <tr
                    key={`${segment}-${peril}`}
                    className="border-b border-border"
                  >
                    <th scope="row" className={`${td} font-normal`}>
                      {SEGMENTS[segment].label}
                    </th>
                    <td className={td}>{MAP.perilLabels[peril]}</td>
                    {DR_BANDS.map((band) => (
                      <td key={band} className={td}>
                        <AssumptionInput
                          cell={{ kind: "damageRatio", segment, peril, band }}
                          label={`Damage ratio ${SEGMENTS[segment].label}, ${MAP.perilLabels[peril]}, ${band === "amber" ? "Amber" : "Red"}`}
                        />
                      </td>
                    ))}
                  </tr>
                )),
              )}
            </tbody>
          </table>
          <dl className="grid grid-cols-[auto_auto] items-start gap-x-4 gap-y-3 text-sm">
            {LOSS_PERILS.map((peril) => (
              <div key={peril} className="contents">
                <dt className="pt-1.5">
                  {MAP.perilLabels[peril]} events per year (frequency)
                </dt>
                <dd>
                  <AssumptionInput
                    cell={{ kind: "frequency", peril }}
                    label={`${MAP.perilLabels[peril]} frequency scalar`}
                  />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>

      <Section id="sensitivity" title="Sensitivity: ±50% on all β">
        <SensitivityPanel createEngine={createEngine} />
      </Section>

      <Section id="thresholds" title="Thresholds (read-only)">
        <table className="w-full max-w-4xl text-left text-sm">
          <caption className="sr-only">
            Thresholds, their values and why they cannot be edited here
          </caption>
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th scope="col" className={th}>
                Threshold
              </th>
              <th scope="col" className={th}>
                Value
              </th>
              <th scope="col" className={th}>
                Why it is fixed here
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <th scope="row" className={`${td} font-normal`}>
                RAG bands (METHODOLOGY §3.4)
              </th>
              <td className={`${td} whitespace-nowrap`}>
                Green &lt; {RAG.greenBelow} · Amber {RAG.amberMin}–
                {RAG.amberMax} · Red &gt; {RAG.redAbove}
              </td>
              <td className={td}>{READ_ONLY_THRESHOLD_NOTES.rag}</td>
            </tr>
            {[
              ["Hot day (A-06)", `Tmax ≥ ${HAZARD.hotDayTmaxC} °C`],
              [
                "Very heavy rain day (A-07)",
                `≥ ${HAZARD.veryHeavyRainMm} mm/day`,
              ],
              [
                "Cyclone future multiplier (A-08)",
                String(HAZARD.cycloneFutureMultiplier.toFixed(1)),
              ],
            ].map(([name, value]) => (
              <tr key={name} className="border-b border-border">
                <th scope="row" className={`${td} font-normal`}>
                  {name}
                </th>
                <td className={`${td} whitespace-nowrap`}>{value}</td>
                <td className={td}>{READ_ONLY_THRESHOLD_NOTES.hazard}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section
        id="register"
        title="Assumptions register"
        info={<InfoRef refKey="register" />}
      >
        <p className="text-sm text-muted-foreground">
          As in METHODOLOGY.md §9. Business-case assumptions A-12 to A-16 are on
          the Business Case page.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              Assumptions register: ID, assumption, value, owner to validate and
              status
            </caption>
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th scope="col" className={th}>
                  ID
                </th>
                <th scope="col" className={th}>
                  Assumption
                </th>
                <th scope="col" className={th}>
                  Value
                </th>
                <th scope="col" className={th}>
                  Owner to validate
                </th>
                <th scope="col" className={th}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {ASSUMPTIONS_REGISTER.map((r) => (
                <tr key={r.id} className="border-b border-border">
                  <th
                    scope="row"
                    className={`${td} font-normal whitespace-nowrap`}
                  >
                    {r.id}
                  </th>
                  <td className={td}>{r.assumption.replaceAll("`", "")}</td>
                  <td className={td}>{r.value.replaceAll("`", "")}</td>
                  <td className={td}>{r.owner}</td>
                  <td className={td}>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
