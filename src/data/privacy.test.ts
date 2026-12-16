import { describe, expect, it } from "vitest";
import { isForbiddenColumn } from "@/data/privacy";

describe("isForbiddenColumn (TESTING.md V-05)", () => {
  it.each([
    "PAN",
    "customer_name",
    "Customer Name",
    "borrower-name",
    "mobile_no",
    "Email",
    "aadhaar_number",
    "account.number",
    "date_of_birth",
    "DOB",
    "address_line_1",
  ])("blocks %s", (column) => {
    expect(isForbiddenColumn(column)).toBe(true);
  });

  it.each([
    "district_name",
    "State Name",
    "district_code",
    "pd_base",
    "company_segment",
    "panel_month",
    "loan_id",
  ])("allows %s", (column) => {
    expect(isForbiddenColumn(column)).toBe(false);
  });
});
