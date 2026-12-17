/** Upload modules (PRD M2, TESTING.md §4 V-01 to V-07, V-10, V-15; ROADMAP 3.6). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { NO_HAIRCUT_WARNING } from "@/data/upload-rules";
import {
  applyMapping,
  autoMap,
  buildDistrictIndex,
  checkColumns,
  createUploadSession,
  detectKind,
  finishUpload,
  isIdentityMapping,
  matchDistrict,
  normaliseHeader,
  normaliseName,
  readTable,
  similarity,
  validateUpload,
  type Cell,
} from "@/data/upload";

const DISTRICTS = [
  { district_code: "568", district_name: "Chennai", state_name: "Tamil Nadu" },
  {
    district_code: "569",
    district_name: "Coimbatore",
    state_name: "Tamil Nadu",
  },
  { district_code: "600", district_name: "Khordha", state_name: "Odisha" },
  { district_code: "601", district_name: "Ganjam", state_name: "Odisha" },
  {
    district_code: "700",
    district_name: "Aurangabad",
    state_name: "Maharashtra",
  },
  { district_code: "701", district_name: "Aurangabad", state_name: "Bihar" },
];

const enc = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
const LOAN_HEADER =
  "loan_id,entity,segment,district_code,ead_inr,pd_base,lgd_base,secured,collateral_insured";
const loanCsv = (...rows: string[]) => [LOAN_HEADER, ...rows].join("\n");
const loanRecords = (...rows: string[]): Record<string, Cell>[] => {
  const keys = LOAN_HEADER.split(",");
  return rows.map((r) =>
    Object.fromEntries(r.split(",").map((v, i) => [keys[i]!, v])),
  );
};

describe("columns", () => {
  it("normalises headers and maps template names and synonyms", () => {
    expect(normaliseHeader("  EAD (INR) ")).toBe("ead_inr");
    const headers = [
      "Loan ID",
      "Entity",
      "Segment",
      "LGD code",
      "EAD",
      "PD",
      "LGD",
    ];
    const mapping = autoMap(headers, "loans");
    expect(mapping).toMatchObject({
      loan_id: "Loan ID",
      entity: "Entity",
      segment: "Segment",
      district_code: "LGD code",
      ead_inr: "EAD",
      pd_base: "PD",
      lgd_base: "LGD",
      secured: null,
      district_name: null,
    });
    expect(isIdentityMapping(mapping)).toBe(false);
    expect(isIdentityMapping(autoMap(LOAN_HEADER.split(","), "loans"))).toBe(
      true,
    );
  });

  it("detects the template from the headers", () => {
    expect(detectKind(LOAN_HEADER.split(","))).toBe("loans");
    expect(
      detectKind([
        "policy_id",
        "entity",
        "segment",
        "district_code",
        "sum_insured_inr",
      ]),
    ).toBe("policies");
    expect(
      detectKind([
        "entity",
        "segment",
        "district_code",
        "exposure_inr",
        "count",
      ]),
    ).toBe("aggregated");
    expect(detectKind(["foo", "bar"])).toBeNull();
  });

  it("V-05 blocks a privacy column, and blocks unmapped, missing and doubly mapped columns", () => {
    const headers = [
      ...LOAN_HEADER.split(","),
      "PAN",
      "customer_name",
      "branch",
    ];
    const mapping = autoMap(headers, "loans");
    const check = checkColumns(headers, mapping, "loans");
    expect(check.forbidden).toEqual(["PAN", "customer_name"]);
    expect(check.unmapped).toEqual(["branch"]);
    expect(check.ok).toBe(false);

    const partial = ["loan_id", "entity", "segment", "ead_inr", "pd_base"];
    const c2 = checkColumns(partial, autoMap(partial, "loans"), "loans");
    expect(c2.missing).toEqual(["district_code", "lgd_base"]);

    const names = [
      "loan_id",
      "entity",
      "segment",
      "district_name",
      "state_name",
      "ead_inr",
      "pd_base",
      "lgd_base",
    ];
    expect(checkColumns(names, autoMap(names, "loans"), "loans").ok).toBe(true);

    const dup = {
      ...autoMap(LOAN_HEADER.split(","), "loans"),
      lgd_base: "pd_base",
    };
    expect(
      checkColumns(LOAN_HEADER.split(","), dup, "loans").duplicates,
    ).toEqual(["pd_base"]);
  });

  it("applies a mapping and never carries unmapped columns", () => {
    const out = applyMapping([{ "Loan ID": "L1", Extra: "secret" }], {
      loan_id: "Loan ID",
      entity: null,
    });
    expect(out).toEqual([{ loan_id: "L1" }]);
  });
});

describe("district names", () => {
  const index = buildDistrictIndex(DISTRICTS);

  it("normalises names and scores similarity", () => {
    expect(normaliseName("Khordha District")).toBe("khordha");
    expect(normaliseName("Jammu & Kashmir")).toBe("jammuandkashmir");
    expect(similarity("abc", "abc")).toBe(1);
    expect(similarity("", "")).toBe(1);
    fc.assert(
      fc.property(fc.string(), fc.string(), (a, b) => {
        const s = similarity(a, b);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(1);
        expect(similarity(b, a)).toBeCloseTo(s, 12);
      }),
    );
  });

  it("accepts an exact name within the state and keeps same-named districts apart", () => {
    expect(matchDistrict(index, "CHENNAI", "tamil nadu")).toEqual({
      status: "exact",
      ref: DISTRICTS[0],
    });
    expect(matchDistrict(index, "Aurangabad", "Bihar")).toMatchObject({
      status: "exact",
      ref: { district_code: "701" },
    });
  });

  it("V-04 suggests the closest district for a misspelling or a misspelt state", () => {
    expect(matchDistrict(index, "Khurda", "Odisha")).toMatchObject({
      status: "suggest",
      ref: { district_code: "600" },
    });
    expect(matchDistrict(index, "Chennai", "Tamil Nad")).toMatchObject({
      status: "suggest",
      ref: { district_code: "568" },
    });
    expect(matchDistrict(index, "Xyzzyq", "Odisha")).toEqual({
      status: "none",
    });
    expect(matchDistrict(index, "   ", "Odisha")).toEqual({ status: "none" });
  });
});

describe("validateUpload", () => {
  it("V-01 accepts every row of a valid loan file and applies segment defaults", () => {
    const v = validateUpload(
      "loans",
      loanRecords(
        "L1,NBFC,NBFC_MSME,568,1000000,0.04,0.6,false,false",
        "L2,HFC,HFC_HOME,569,5000000,0.01,0.2,,",
      ),
      DISTRICTS,
    );
    expect(v.report).toMatchObject({
      rowCount: 2,
      acceptedCount: 2,
      rejectedCount: 0,
      heldCount: 0,
      warnings: [],
    });
    const { loans, policies } = finishUpload(v, {});
    expect(policies).toEqual([]);
    expect(loans[1]).toEqual({
      loan_id: "L2",
      entity: "HFC",
      segment: "HFC_HOME",
      district_code: "569",
      ead_inr: 5000000,
      pd_base: 0.01,
      lgd_base: 0.2,
      secured: true,
      collateral_insured: false,
    });
  });

  it("V-02 and V-10 read a percent column as percentages with a warning", () => {
    const v = validateUpload(
      "loans",
      loanRecords(
        "L1,NBFC,NBFC_MSME,568,100,3,0.45,false,false",
        "L2,NBFC,NBFC_MSME,568,100,4,65,false,false",
      ),
      DISTRICTS,
    );
    expect(v.report.acceptedCount).toBe(2);
    expect(v.report.warnings).toEqual([
      "pd_base looks like percentages (values up to 4); divided by 100.",
      "lgd_base looks like percentages (values up to 65); divided by 100.",
    ]);
    const { loans } = finishUpload(v, {});
    expect(loans.map((l) => l.pd_base)).toEqual([0.03, 0.04]);
    expect(loans[0]!.lgd_base).toBeCloseTo(0.0045, 12);
    expect(loans[1]!.lgd_base).toBeCloseTo(0.65, 12);
  });

  it("V-03, V-06 and duplicates: rejects rows with the reason and the spreadsheet row number", () => {
    const v = validateUpload(
      "loans",
      loanRecords(
        "L1,NBFC,NBFC_MSME,568,-5,0.04,0.6,false,false",
        "L2,NBFC,NBFC_TRUCK,568,100,0.04,0.6,false,false",
        "L3,NBFC,NBFC_MSME,568,100,0.04,0.6,false,false",
        "L3,NBFC,NBFC_MSME,568,100,0.04,0.6,false,false",
        "L4,NBFC,NBFC_MSME,568,100,150,0.6,false,false",
      ),
      DISTRICTS,
    );
    expect(v.report.rejected).toEqual([
      { row: 2, reasons: ["ead_inr: must not be negative"] },
      {
        row: 3,
        reasons: [
          "segment: must be one of NBFC_MSME, NBFC_2W, NBFC_CONSUMER, HFC_HOME",
        ],
      },
      { row: 5, reasons: ["loan_id: duplicate of an earlier row (L3)"] },
      { row: 6, reasons: ["pd_base: must be between 0 and 1"] },
    ]);
    expect(v.report.acceptedCount).toBe(1);
  });

  it("V-15 warns once for secured loans in a segment without γ", () => {
    const v = validateUpload(
      "loans",
      loanRecords(
        "L1,NBFC,NBFC_MSME,568,100,0.04,0.6,true,false",
        "L2,NBFC,NBFC_CONSUMER,568,100,0.04,0.6,true,false",
      ),
      DISTRICTS,
    );
    expect(v.report.warnings).toEqual([
      `2 secured loans are in a segment without an LGD haircut: ${NO_HAIRCUT_WARNING}.`,
    ]);
  });

  it("warns about district codes outside the hazard data and keeps those rows", () => {
    const v = validateUpload(
      "loans",
      loanRecords("L1,NBFC,NBFC_MSME,99999,100,0.04,0.6,false,false"),
      DISTRICTS,
    );
    expect(v.report.unknownCodeRows).toBe(1);
    expect(v.report.acceptedCount).toBe(1);
    expect(v.report.warnings[0]).toMatch(/1 rows have a district_code/);
  });

  it("V-04 holds rows with a suggested district until confirmed; exact names pass", () => {
    const records: Record<string, Cell>[] = [
      {
        policy_id: "P1",
        entity: "GI",
        segment: "GI_MOTOR",
        district_name: "Chennai",
        state_name: "Tamil Nadu",
        sum_insured_inr: "100",
      },
      {
        policy_id: "P2",
        entity: "GI",
        segment: "GI_MOTOR",
        district_name: "Khurda",
        state_name: "Odisha",
        sum_insured_inr: "200",
      },
      {
        policy_id: "P3",
        entity: "GI",
        segment: "GI_PROPERTY",
        district_name: "khurda",
        state_name: "odisha",
        sum_insured_inr: "300",
      },
      {
        policy_id: "P4",
        entity: "GI",
        segment: "GI_MOTOR",
        district_name: "Nowhere",
        state_name: "Odisha",
        sum_insured_inr: "400",
      },
    ];
    const v = validateUpload("policies", records, DISTRICTS);
    expect(v.report).toMatchObject({
      acceptedCount: 1,
      heldCount: 2,
      rejectedCount: 1,
      exactNameRows: 1,
    });
    expect(v.report.nameMatches).toEqual([
      {
        key: "khurda|odisha",
        district_name: "Khurda",
        state_name: "Odisha",
        rows: 2,
        suggestion: DISTRICTS[2],
      },
    ]);
    expect(v.report.rejected[0]!.reasons[0]).toMatch(/district not found/);

    const confirmed = finishUpload(v, { "khurda|odisha": "600" });
    expect(
      confirmed.policies.map((p) => [p.policy_id, p.district_code]),
    ).toEqual([
      ["P1", "568"],
      ["P2", "600"],
      ["P3", "600"],
    ]);
    expect(confirmed.policies[0]).not.toHaveProperty("district_name");
    const declined = finishUpload(v, { "khurda|odisha": null });
    expect(declined.policies).toHaveLength(1);
    expect(declined.declinedRows).toBe(2);
  });

  it("turns aggregated rows into one loan or policy each and rejects repeats", () => {
    const records: Record<string, Cell>[] = [
      {
        entity: "NBFC",
        segment: "NBFC_2W",
        district_code: "568",
        exposure_inr: 1e8,
        count: 40,
        pd_base: 0.03,
        lgd_base: 0.5,
      },
      {
        entity: "GI",
        segment: "GI_PROPERTY",
        district_code: "568",
        exposure_inr: 5e8,
        count: null,
        pd_base: null,
        lgd_base: null,
      },
      {
        entity: "GI",
        segment: "GI_PROPERTY",
        district_code: "568",
        exposure_inr: 1,
        count: null,
        pd_base: null,
        lgd_base: null,
      },
      {
        entity: "GI",
        segment: "GI_MOTOR",
        district_code: "568",
        exposure_inr: 1,
        count: null,
        pd_base: 0.1,
        lgd_base: null,
      },
    ];
    const v = validateUpload("aggregated", records, DISTRICTS);
    expect(v.report.rejected.map((r) => r.row)).toEqual([4, 5]);
    expect(v.report.rejected[1]!.reasons).toEqual([
      "pd_base: must be blank for insurance segments",
    ]);
    const { loans, policies } = finishUpload(v, {});
    expect(loans).toEqual([
      {
        loan_id: "AGG-NBFC-NBFC_2W-568",
        entity: "NBFC",
        segment: "NBFC_2W",
        district_code: "568",
        ead_inr: 1e8,
        pd_base: 0.03,
        lgd_base: 0.5,
        secured: true,
        collateral_insured: false,
      },
    ]);
    expect(policies).toEqual([
      {
        policy_id: "AGG-GI-GI_PROPERTY-568",
        entity: "GI",
        segment: "GI_PROPERTY",
        district_code: "568",
        sum_insured_inr: 5e8,
      },
    ]);
  });

  it("caps the listed rejected rows but counts them all", () => {
    const rows = Array.from(
      { length: 250 },
      (_, i) => `L${i},NBFC,NBFC_MSME,568,-1,0.04,0.6,false,false`,
    );
    const v = validateUpload("loans", loanRecords(...rows), DISTRICTS);
    expect(v.report.rejectedCount).toBe(250);
    expect(v.report.rejected).toHaveLength(200);
  });

  it("notes a file with a header and no rows", () => {
    expect(validateUpload("loans", [], DISTRICTS).report.warnings).toEqual([
      "The file has a header but no rows.",
    ]);
  });
});

describe("readTable", () => {
  it("reads CSV (BOM, blank lines, missing trailing cells)", async () => {
    const t = await readTable("book.CSV", enc("\uFEFFa,b,c\n1,2,3\n\n4,5\n"));
    expect(t.headers).toEqual(["a", "b", "c"]);
    expect(t.records).toEqual([
      { a: "1", b: "2", c: "3" },
      { a: "4", b: "5", c: null },
    ]);
  });

  it("reads .xlsx: first sheet, numbers and booleans kept, blank rows skipped", async () => {
    const bytes = readFileSync(
      join(process.cwd(), "src/data/upload/__fixtures__/loans_mapped.xlsx"),
    );
    const t = await readTable("loans.xlsx", new Uint8Array(bytes));
    expect(t.headers).toEqual([
      "Loan ID",
      "Entity",
      "Segment",
      "LGD code",
      "EAD",
      "PD",
      "LGD",
      "secured",
      "collateral_insured",
    ]);
    expect(t.records).toHaveLength(2);
    expect(t.records[0]).toMatchObject({
      "Loan ID": "EXAMPLE-L-001",
      "LGD code": 568,
      EAD: 1554973,
      PD: 0.0442,
      secured: false,
    });
  });

  it("V-07 gives a friendly message for empty, wrong-format or broken files", async () => {
    const msg = (name: string, data: ArrayBuffer) =>
      readTable(name, data).then(
        () => "no error",
        (e: Error) => e.message,
      );
    expect(await msg("a.csv", new ArrayBuffer(0))).toBe("The file is empty.");
    expect(await msg("a.csv", enc("  \n "))).toBe("The file is empty.");
    expect(await msg("a.pdf", enc("%PDF"))).toMatch(/Upload a \.csv or \.xlsx/);
    expect(await msg("a.xlsx", enc("not a zip"))).toMatch(
      /Upload a \.csv or \.xlsx/,
    );
    expect(
      await msg("a.xlsx", new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]).buffer),
    ).toMatch(/Excel file could not be read/);
    expect(await msg("a.csv", enc("a,,c\n1,2,3"))).toMatch(
      /Column 2 has no name/,
    );
    expect(await msg("a.csv", enc("a,b,a\n1,2,3"))).toMatch(/repeats "a"/);
    expect(await msg("a.csv", enc('a,b\n"1,2\n'))).toMatch(
      /CSV could not be read/,
    );
  });
});

describe("upload session", () => {
  it("loads, detects, validates and finishes; the rows leave only on finish", async () => {
    const s = createUploadSession(DISTRICTS);
    const loaded = await s.load(
      "loans.csv",
      enc(loanCsv("L1,NBFC,NBFC_MSME,568,100,0.04,0.6,false,false")),
    );
    expect(loaded).toMatchObject({
      ok: true,
      kind: "loans",
      rowCount: 1,
      direct: true,
    });
    if (!loaded.ok) throw new Error("load failed");
    const result = s.validate("loans", loaded.mapping!);
    expect(result).toMatchObject({ ok: true, report: { acceptedCount: 1 } });
    expect(JSON.stringify(result)).not.toContain("L1");
    expect(s.finish({}).loans).toHaveLength(1);
    expect(() => s.finish({})).toThrow("Nothing validated");
  });

  it("needs the mapping step for renamed headers and refuses blocked columns", async () => {
    const s = createUploadSession(DISTRICTS);
    const bytes = readFileSync(
      join(process.cwd(), "src/data/upload/__fixtures__/loans_mapped.xlsx"),
    );
    const loaded = await s.load(
      "loans.xlsx",
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer,
    );
    if (!loaded.ok) throw new Error(loaded.message);
    expect(loaded.direct).toBe(false);
    expect(loaded.check?.ok).toBe(true);
    const ok = s.validate("loans", loaded.mapping!);
    expect(ok).toMatchObject({ ok: true, report: { acceptedCount: 2 } });

    const bad = await s.load(
      "bad.csv",
      enc(
        `${LOAN_HEADER},customer_name\nL1,NBFC,NBFC_MSME,568,1,0.1,0.1,,,Ravi`,
      ),
    );
    if (!bad.ok) throw new Error("load failed");
    expect(bad.check?.forbidden).toEqual(["customer_name"]);
    expect(s.validate("loans", bad.mapping!)).toMatchObject({ ok: false });
    expect(s.remap("aggregated").check.ok).toBe(false);
    expect(await s.load("x.txt", enc("a"))).toEqual({
      ok: false,
      message:
        "Upload a .csv or .xlsx file (older .xls files: save as .xlsx or CSV first).",
    });
    expect(() => s.validate("loans", {})).toThrow("No file loaded");
    s.clear();
  });
});
