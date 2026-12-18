/**
 * Backtest Lab wording (METHODOLOGY v0.12 §12.2, §12.4, §12.6, §13.1; ADR-064): the config text
 * the Lab shows must say what the methodology says, and the acute rule fills from config.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BACKTEST,
  BACKTEST_ACUTE_THRESHOLDS,
  BACKTEST_RECALL_LINK,
  BACKTEST_TEXT,
  DATA_MODE_LABELS,
  RAG,
} from "@/config";

const doc = readFileSync(join(process.cwd(), "docs/METHODOLOGY.md"), "utf8");
const section = (from: string, to: string) =>
  doc.slice(doc.indexOf(from), doc.indexOf(to, doc.indexOf(from)));

describe("backtest wording matches METHODOLOGY v0.12", () => {
  it("§12.6: method roles and the synthetic-data line, word for word", () => {
    const s126 = section("### 12.6", "## 13.");
    expect(s126).toContain(BACKTEST_TEXT.syntheticNote);
    expect(s126).toContain(
      "The chronic score shows **where** risk lives. It is not designed to catch short-term anomalies.",
    );
    expect(BACKTEST_TEXT.methodRoles.chronic).toBe(
      "The chronic score shows where risk lives. It is not designed to catch short-term anomalies.",
    );
    expect(s126).toContain(
      "Anomaly-based early warning (acute) shows **when** it bites.",
    );
    // Never framed as a failure.
    expect(JSON.stringify(BACKTEST_TEXT).toLowerCase()).not.toMatch(/\bfail/);
  });

  it("§12.2 and §12.4: rules and lift baseline use the configured values", () => {
    const s12 = section("## 12. Backtest method", "## 13.");
    expect(s12).toContain(`\`CRS ≥ ${RAG.amberMin}\``);
    expect(s12).toContain(`${BACKTEST_ACUTE_THRESHOLDS.heat} °C`);
    expect(s12).toContain(`${BACKTEST_ACUTE_THRESHOLDS.rain} mm`);
    expect(s12).toContain(`${BACKTEST.acuteRollingWindowDays} calendar days`);
    expect(s12).toContain("**unflagged districts in the same backtest**");
    expect(BACKTEST_TEXT.definitions.lift).toContain(
      "stress rate among unflagged districts in the same backtest",
    );
    expect(BACKTEST_TEXT.definitions.rule.chronic).toContain(
      `${Math.round(BACKTEST.districtSegmentExposureShare * 100)}%`,
    );
    expect(BACKTEST_TEXT.definitions.rule.acute).toMatch(
      /\{minDays\}.*\{threshold\}.*\{span\}/,
    );
  });

  it("§13.1: the recall link is early warning on the user's own data only", () => {
    expect(BACKTEST_RECALL_LINK).toEqual({
      method: "acute",
      dataMode: "your-data",
    });
    expect(Object.keys(DATA_MODE_LABELS)).toContain(
      BACKTEST_RECALL_LINK.dataMode,
    );
    expect(section("### 13.1", "### 13.2")).toContain(
      "Only for recall measured by the early-warning (acute) method on the user's own uploaded DPD history",
    );
  });
});
