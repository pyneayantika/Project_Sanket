"use client";

/**
 * Regulatory mapping page (PRD M9, METHODOLOGY §15, ADR-076): which Sanket output supports which
 * requirement. Three tabs: every framework as a matrix, then a view for lenders (RBI) and one for
 * insurers (IRDAI). Wording is "supports" / "mapped to" only (RULES §4).
 */
import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { InfoRef } from "@/components/kpi";
import {
  REGULATORY_CHECKED_ON,
  type RegulatoryMapping,
  type RegulatorySource,
  type RegulatoryView,
} from "@/config";
import {
  regulatoryMatrix,
  regulatoryView,
  shortReference,
} from "@/lib/regulatory";

type Tab = "all" | RegulatoryView;
const TABS: readonly { key: Tab; label: string }[] = [
  { key: "all", label: "All frameworks" },
  { key: "lenders", label: "For lenders (RBI)" },
  { key: "insurers", label: "For insurers (IRDAI)" },
];

// Fixed formatting (no Intl): the server and the browser must print the same text (hydration).
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m! - 1]} ${y}`;
}
const checkedOn = formatIsoDate(REGULATORY_CHECKED_ON);

function ToVerify() {
  return (
    <span className="ml-1 inline-block rounded border border-dashed border-muted-foreground px-1.5 py-0.5 align-middle text-[11px] font-medium text-foreground">
      To verify
    </span>
  );
}

function Relation({ mapping }: { mapping: RegulatoryMapping }) {
  return (
    <span
      className={
        mapping.relation === "supports"
          ? "font-medium"
          : "text-muted-foreground"
      }
    >
      {mapping.relation}
    </span>
  );
}

function SourceLink({ source }: { source: RegulatorySource }) {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className="text-brand underline underline-offset-2"
    >
      Source document
      <span className="sr-only">: {source.title} (opens in a new tab)</span>
    </a>
  );
}

function MatrixView() {
  const { sources, rows } = regulatoryMatrix();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Each cell names the part of the document a Sanket output supports or is
        mapped to. The tabs for lenders and insurers give the full wording and
        links.
      </p>
      {/* relative: keeps the cells' sr-only labels inside the scroll box on a phone. */}
      <div className="relative overflow-x-auto rounded-lg border border-border bg-card p-4">
        <table className="w-full min-w-[56rem] border-collapse text-sm">
          <caption className="sr-only">
            Sanket outputs against each regulatory framework
          </caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">
                Sanket output
              </th>
              {sources.map((s) => (
                <th key={s.id} scope="col" className="px-2 py-2 font-medium">
                  {s.short}
                  {!s.checked && <ToVerify />}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.output.id}
                className="border-b border-border align-top"
              >
                <th scope="row" className="py-2 pr-3 text-left font-normal">
                  <span className="block">{row.output.label}</span>
                  <Link
                    href={row.output.href}
                    className="text-xs text-brand underline underline-offset-2"
                  >
                    {row.output.page}
                  </Link>
                </th>
                {row.cells.map((cell, i) => (
                  <td key={sources[i]!.id} className="px-2 py-2">
                    {cell.length === 0 ? (
                      <span className="text-muted-foreground">
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">Not mapped</span>
                      </span>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {cell.map((m) => (
                          <li key={m.id}>
                            <span className="block">
                              {shortReference(m.reference)}
                            </span>
                            <span className="text-xs">
                              <Relation mapping={m} />
                              {!m.checked && <ToVerify />}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RegulatorView({ view }: { view: RegulatoryView }) {
  const { sections, notCovered } = regulatoryView(view);
  return (
    <div className="flex flex-col gap-6">
      {sections.map(({ source, rows }) => (
        <section
          key={source.id}
          aria-labelledby={`reg-${view}-${source.id}`}
          className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-5"
        >
          <div className="flex flex-col gap-0.5">
            <h2
              id={`reg-${view}-${source.id}`}
              className="text-base font-semibold"
            >
              {source.title}
              {!source.checked && <ToVerify />}
            </h2>
            <p className="text-xs text-muted-foreground">
              {source.reference} · {source.status} · Applies to:{" "}
              {source.appliesTo} · <SourceLink source={source} />
            </p>
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">
                Sanket outputs mapped to {source.short}
              </caption>
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="w-1/3 py-2 pr-3 font-medium">
                    Sanket output
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Requirement
                  </th>
                  <th scope="col" className="w-28 py-2 font-medium">
                    Relation
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ mapping, output }) => (
                  <tr
                    key={mapping.id}
                    className="border-b border-border align-top"
                  >
                    <td className="py-2 pr-3">
                      <span className="block">{output.label}</span>
                      <Link
                        href={output.href}
                        className="text-xs text-brand underline underline-offset-2"
                      >
                        {output.page}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">{mapping.reference}</td>
                    <td className="py-2">
                      <Relation mapping={mapping} />
                      {!mapping.checked && <ToVerify />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <section
        aria-labelledby={`reg-${view}-gaps`}
        className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5"
      >
        <h2 id={`reg-${view}-gaps`} className="text-base font-semibold">
          Not covered by Sanket
        </h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
          {notCovered.map((n) => (
            <li key={n.title}>
              <span className="font-medium">{n.title}:</span> {n.text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function RegulatoryMapping() {
  const [active, setActive] = useState<Tab>("all");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();

  function onKey(ev: KeyboardEvent<HTMLButtonElement>, i: number) {
    const step = ev.key === "ArrowRight" ? 1 : ev.key === "ArrowLeft" ? -1 : 0;
    if (ev.key === "Home" || ev.key === "End" || step !== 0) {
      ev.preventDefault();
      const next =
        ev.key === "Home"
          ? 0
          : ev.key === "End"
            ? TABS.length - 1
            : (i + step + TABS.length) % TABS.length;
      setActive(TABS[next]!.key);
      tabs.current[next]?.focus();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-xs tracking-wide text-muted-foreground">
          Regulatory
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Regulatory mapping
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Which Sanket output supports which requirement. &ldquo;Supports&rdquo;
          means the number is a direct input to the item; &ldquo;mapped
          to&rdquo; means it is relevant background only. Sanket does not make a
          firm meet any requirement: each disclosure stays the firm&rsquo;s own
          judgement, and the numbers here are illustrative.
        </p>
        {/* A div, not a p: InfoRef renders <details>, which a <p> cannot contain (hydration). */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          References read in each issuer&rsquo;s own text on {checkedOn}, except
          those tagged &ldquo;To verify&rdquo;.
          <InfoRef refKey="regulatory" />
        </div>
      </div>

      <div
        role="tablist"
        aria-label="View"
        className="flex gap-1 border-b border-border"
      >
        {TABS.map((t, i) => (
          <button
            key={t.key}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${t.key}`}
            aria-selected={active === t.key}
            aria-controls={`${id}-panel`}
            tabIndex={active === t.key ? 0 : -1}
            onClick={() => setActive(t.key)}
            onKeyDown={(ev) => onKey(ev, i)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              active === t.key
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-tab-${active}`}
      >
        {active === "all" ? <MatrixView /> : <RegulatorView view={active} />}
      </div>
    </div>
  );
}
