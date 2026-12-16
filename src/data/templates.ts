/**
 * BYOD template definitions: DATA.md §3.2–3.5, PRD M2 (ROADMAP 1.11, ADR-033).
 *
 * Single source for the downloadable templates in `public/data/templates/` (written by
 * `pipeline/25_templates.py`, which reads this literal) and for the upload schemas
 * (Zod, ROADMAP 2.1). Data only: no functions, so the pipeline can parse it.
 * Units: rupees as whole numbers; rates and probabilities as decimals in [0, 1].
 */

/** Allowed column types. `month` is `YYYY-MM`. */
export type TemplateColumnType =
  "string" | "enum" | "number" | "boolean" | "month";

export type TemplateColumn = {
  name: string;
  type: TemplateColumnType;
  /** `conditional`: required unless the alternative named in `rule` is given. */
  required: "yes" | "no" | "conditional";
  rule: string;
  allowed?: readonly string[];
  min?: number;
  max?: number;
};

export type TemplateSpec = {
  file: string;
  title: string;
  purpose: string;
  columns: readonly TemplateColumn[];
  /** Optional columns accepted in place of `district_code` (matched with confirmation). */
  alternativeColumns?: readonly TemplateColumn[];
};

export const TEMPLATES = {
  loans: {
    file: "loans_template.csv",
    title: "Loan-level portfolio (lending)",
    purpose:
      "One row per loan. Use when loan-level data is allowed to be used in the browser; the aggregated template is preferred for real data.",
    columns: [
      {
        name: "loan_id",
        type: "string",
        required: "yes",
        rule: "Unique within the file. An internal reference only, never a name, account number or any personal identifier.",
      },
      {
        name: "entity",
        type: "enum",
        required: "yes",
        allowed: ["NBFC", "HFC"],
        rule: "The group entity holding the loan.",
      },
      {
        name: "segment",
        type: "enum",
        required: "yes",
        allowed: ["NBFC_MSME", "NBFC_2W", "NBFC_CONSUMER", "HFC_HOME"],
        rule: "Lending segment code (see the segment table).",
      },
      {
        name: "district_code",
        type: "string",
        required: "conditional",
        rule: "LGD district code from district_codes.csv. If you do not have it, give district_name and state_name instead; the app suggests the closest match and asks you to confirm.",
      },
      {
        name: "ead_inr",
        type: "number",
        required: "yes",
        min: 0,
        rule: "Exposure at default in rupees (not lakh or crore). Negative values are rejected.",
      },
      {
        name: "pd_base",
        type: "number",
        required: "yes",
        min: 0,
        max: 1,
        rule: "12-month probability of default as a decimal (0.03 = 3%). Percent columns: if every value in the column is between 0 and 100 and at least one is above 1, the whole column is read as percentages, divided by 100 and flagged with a warning; otherwise a value outside 0 to 1 rejects the row.",
      },
      {
        name: "lgd_base",
        type: "number",
        required: "yes",
        min: 0,
        max: 1,
        rule: "Loss given default as a decimal. Percent columns: if every value in the column is between 0 and 100 and at least one is above 1, the whole column is read as percentages, divided by 100 and flagged with a warning; otherwise a value outside 0 to 1 rejects the row.",
      },
      {
        name: "secured",
        type: "boolean",
        required: "no",
        rule: "true or false. Blank uses the segment default (home and two-wheeler loans secured). Secured in a segment without a collateral haircut (MSME, consumer) applies no haircut, with the warning: no collateral haircut defined for this segment.",
      },
      {
        name: "collateral_insured",
        type: "boolean",
        required: "no",
        rule: "true if the collateral is insured against damage (halves the LGD haircut, METHODOLOGY 6.2). Blank means false.",
      },
    ],
    alternativeColumns: [
      {
        name: "district_name",
        type: "string",
        required: "conditional",
        rule: "District name, only when district_code is missing. Needs state_name.",
      },
      {
        name: "state_name",
        type: "string",
        required: "conditional",
        rule: "State or union territory name, with district_name.",
      },
    ],
  },
  policies: {
    file: "policies_template.csv",
    title: "Policy-level portfolio (general insurance)",
    purpose:
      "One row per policy. Expected claims are illustrative; there is no catastrophe model in the MVP.",
    columns: [
      {
        name: "policy_id",
        type: "string",
        required: "yes",
        rule: "Unique within the file. An internal reference only, never a policyholder name or any personal identifier.",
      },
      {
        name: "entity",
        type: "enum",
        required: "yes",
        allowed: ["GI"],
        rule: "The group entity holding the policy.",
      },
      {
        name: "segment",
        type: "enum",
        required: "yes",
        allowed: ["GI_MOTOR", "GI_PROPERTY"],
        rule: "Insurance segment code (see the segment table).",
      },
      {
        name: "district_code",
        type: "string",
        required: "conditional",
        rule: "As in the loan template.",
      },
      {
        name: "sum_insured_inr",
        type: "number",
        required: "yes",
        min: 0,
        rule: "Sum insured in rupees. Negative values are rejected.",
      },
    ],
    alternativeColumns: [
      {
        name: "district_name",
        type: "string",
        required: "conditional",
        rule: "As in the loan template.",
      },
      {
        name: "state_name",
        type: "string",
        required: "conditional",
        rule: "As in the loan template.",
      },
    ],
  },
  aggregated: {
    file: "aggregated_template.csv",
    title: "Aggregated portfolio (district × segment), preferred for real data",
    purpose:
      "One row per entity × segment × district. Carries no loan- or policy-level detail, so it is the safest way to use a real book.",
    columns: [
      {
        name: "entity",
        type: "enum",
        required: "yes",
        allowed: ["NBFC", "HFC", "GI"],
        rule: "The group entity.",
      },
      {
        name: "segment",
        type: "enum",
        required: "yes",
        allowed: [
          "NBFC_MSME",
          "NBFC_2W",
          "NBFC_CONSUMER",
          "HFC_HOME",
          "GI_MOTOR",
          "GI_PROPERTY",
        ],
        rule: "Segment code (see the segment table).",
      },
      {
        name: "district_code",
        type: "string",
        required: "yes",
        rule: "LGD district code from district_codes.csv.",
      },
      {
        name: "exposure_inr",
        type: "number",
        required: "yes",
        min: 0,
        rule: "Total EAD in rupees for lending; total sum insured for insurance.",
      },
      {
        name: "count",
        type: "number",
        required: "no",
        min: 0,
        rule: "Number of loans or policies (optional).",
      },
      {
        name: "pd_base",
        type: "number",
        required: "conditional",
        min: 0,
        max: 1,
        rule: "Lending only: exposure-weighted average PD as a decimal. Leave blank for insurance. Percent columns: if every value in the column is between 0 and 100 and at least one is above 1, the whole column is read as percentages, divided by 100 and flagged with a warning; otherwise a value outside 0 to 1 rejects the row.",
      },
      {
        name: "lgd_base",
        type: "number",
        required: "conditional",
        min: 0,
        max: 1,
        rule: "Lending only: exposure-weighted average LGD as a decimal. Leave blank for insurance. Percent columns: if every value in the column is between 0 and 100 and at least one is above 1, the whole column is read as percentages, divided by 100 and flagged with a warning; otherwise a value outside 0 to 1 rejects the row.",
      },
    ],
  },
  dpd_history: {
    file: "dpd_history_template.csv",
    title: "DPD history for the Backtest Lab (lending, aggregated)",
    purpose:
      "Monthly DPD30+ by entity × lending segment × district. Aggregated only. Stress compares each month with the same month a year earlier (METHODOLOGY 12.3): at least 13 months are required and 24 consecutive months are recommended.",
    columns: [
      {
        name: "entity",
        type: "enum",
        required: "yes",
        allowed: ["NBFC", "HFC"],
        rule: "The group entity.",
      },
      {
        name: "segment",
        type: "enum",
        required: "yes",
        allowed: ["NBFC_MSME", "NBFC_2W", "NBFC_CONSUMER", "HFC_HOME"],
        rule: "Lending segment code only.",
      },
      {
        name: "district_code",
        type: "string",
        required: "yes",
        rule: "LGD district code from district_codes.csv.",
      },
      {
        name: "month",
        type: "month",
        required: "yes",
        rule: "Calendar month as YYYY-MM (for example 2024-06). At least 13 months are needed (fewer is rejected); 13 to 23 months run with a warning; only months with the same month a year earlier are evaluated.",
      },
      {
        name: "exposure_inr",
        type: "number",
        required: "yes",
        min: 0,
        rule: "Outstanding exposure at month end in rupees.",
      },
      {
        name: "dpd30_rate",
        type: "number",
        required: "yes",
        min: 0,
        max: 1,
        rule: "Share of exposure 30+ days past due at month end, as a decimal. Percent columns: if every value in the column is between 0 and 100 and at least one is above 1, the whole column is read as percentages, divided by 100 and flagged with a warning; otherwise a value outside 0 to 1 rejects the row.",
      },
    ],
  },
} as const satisfies Record<string, TemplateSpec>;

/**
 * A column whose name contains one of these words (split on spaces, underscores,
 * hyphens and dots, case ignored) blocks the upload with a privacy message, unless it
 * is a template column (district_name, state_name). DATA.md §3 forbidden columns, TESTING.md V-05.
 */
export const FORBIDDEN_COLUMN_TERMS = [
  "name",
  "customer",
  "borrower",
  "applicant",
  "policyholder",
  "phone",
  "mobile",
  "email",
  "pan",
  "aadhaar",
  "aadhar",
  "address",
  "account",
  "dob",
  "birth",
  "passport",
  "voter",
  "ifsc",
] as const;

/** Template files written next to the templates. */
export const TEMPLATE_SUPPORT_FILES = {
  districtCodes: "district_codes.csv",
  dictionary: "data_dictionary.md",
} as const;
