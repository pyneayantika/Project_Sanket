/**
 * District name lookup for uploads without `district_code` (DATA.md §3.2, TESTING V-04).
 * An exact match of the normalised name within the state is accepted; anything else gets
 * the closest district as a suggestion, and its rows wait until the user confirms.
 * Pure: the caller passes the district list (the hazard file's 792 records).
 */
import { UPLOAD_RULES } from "@/config";

export type DistrictRef = {
  district_code: string;
  district_name: string;
  state_name: string;
};

const MATCH_THRESHOLDS = UPLOAD_RULES.districtMatch;

/** Lower case, no accents, "&" → "and", letters and digits only, "district" dropped. */
export function normaliseName(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(district|dist|distt)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, "");
}

/** Levenshtein distance (two rows). */
function distance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/** 1 − distance / longer length; 1 for equal strings, 0 for nothing in common. */
export function similarity(a: string, b: string): number {
  const n = Math.max(a.length, b.length);
  return n === 0 ? 1 : 1 - distance(a, b) / n;
}

export type DistrictIndex = {
  byState: Map<string, { key: string; ref: DistrictRef }[]>;
  all: { key: string; ref: DistrictRef }[];
};

export function buildDistrictIndex(
  districts: readonly DistrictRef[],
): DistrictIndex {
  const byState: DistrictIndex["byState"] = new Map();
  const all = districts.map((ref) => ({
    key: normaliseName(ref.district_name),
    ref,
  }));
  for (const d of all) {
    const state = normaliseName(d.ref.state_name);
    const list = byState.get(state) ?? [];
    list.push(d);
    byState.set(state, list);
  }
  return { byState, all };
}

export type DistrictMatch =
  | { status: "exact"; ref: DistrictRef }
  | { status: "suggest"; ref: DistrictRef; score: number }
  | { status: "none" };

function best(
  key: string,
  candidates: readonly { key: string; ref: DistrictRef }[],
): { ref: DistrictRef; score: number } | null {
  let top: { ref: DistrictRef; score: number } | null = null;
  for (const c of candidates) {
    const score = similarity(key, c.key);
    if (
      !top ||
      score > top.score ||
      (score === top.score && c.ref.district_code < top.ref.district_code)
    ) {
      top = { ref: c.ref, score };
    }
  }
  return top;
}

/** Matches a district and state name to the list (exact within the state, else closest). */
export function matchDistrict(
  index: DistrictIndex,
  districtName: string,
  stateName: string,
): DistrictMatch {
  const key = normaliseName(districtName);
  if (!key) return { status: "none" };
  const stateKey = normaliseName(stateName);
  let inState = index.byState.get(stateKey);
  let stateExact = inState !== undefined;
  if (!inState) {
    let top: { key: string; score: number } | null = null;
    for (const s of index.byState.keys()) {
      const score = similarity(stateKey, s);
      if (!top || score > top.score) top = { key: s, score };
    }
    if (top && top.score >= MATCH_THRESHOLDS.state) {
      inState = index.byState.get(top.key);
      stateExact = false;
    }
  }
  const pool = inState ?? index.all;
  if (stateExact) {
    const exact = pool.filter((c) => c.key === key);
    if (exact.length === 1) return { status: "exact", ref: exact[0]!.ref };
  }
  const top = best(key, pool);
  return top && top.score >= MATCH_THRESHOLDS.district
    ? { status: "suggest", ref: top.ref, score: top.score }
    : { status: "none" };
}
