/** M2 Data page (PRD M2, ROADMAP 3.6): upload wizard and "Clear my data", with an in-thread worker. */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { DataView } from "@/components/data";
import { districtHazard, loan } from "@/engine/__tests__/fixtures";
import { createAppStore, selectDataMode } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";
import { createUploadApi } from "@/workers/upload-api";

const HEADER =
  "loan_id,entity,segment,district_code,ead_inr,pd_base,lgd_base,secured,collateral_insured";
const LOANS = [
  HEADER,
  "L-1,NBFC,NBFC_MSME,568,1500000,0.04,0.6,false,false",
  "L-2,HFC,HFC_HOME,568,2500000,0.01,0.25,true,true",
].join("\n");

const chennai = {
  ...districtHazard("568", { heat: 80, rain: 60, cyclone: 50 }),
  district_name: "Chennai",
  state_name: "Tamil Nadu",
};

function csvFile(name: string, text: string): File {
  const bytes = new TextEncoder().encode(text);
  const file = new File([bytes], name);
  Object.defineProperty(file, "arrayBuffer", {
    value: () => Promise.resolve(bytes.slice().buffer),
  });
  return file;
}

function setup(opts: { uploaded?: boolean } = {}) {
  const store = createAppStore({
    load: { status: "ready" },
    hazard: [chennai],
    demo: { loans: [loan()], policies: [] },
    ...(opts.uploaded
      ? {
          upload: {
            loans: [loan(), loan({ loan_id: "L9" })],
            policies: [],
            fileName: "mine.csv",
          },
        }
      : {}),
  });
  const terminate = vi.fn();
  const createWorker = vi.fn(() => ({
    upload: createUploadApi(),
    terminate,
  }));
  const wrap = ({ children }: { children: ReactNode }) => (
    <AppStoreProvider store={store}>{children}</AppStoreProvider>
  );
  render(<DataView createWorker={createWorker} />, { wrapper: wrap });
  return { store, terminate, createWorker };
}

const choose = (file: File) =>
  fireEvent.change(screen.getByLabelText(/Choose a file/), {
    target: { files: [file] },
  });

describe("Data page", () => {
  it("shows the demo in use and links every template", () => {
    setup();
    expect(screen.getByText("DEMO")).toBeInTheDocument();
    const hrefs = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    for (const f of [
      "aggregated_template.csv",
      "loans_template.csv",
      "policies_template.csv",
      "district_codes.csv",
      "data_dictionary.md",
      "dpd_history_template.csv",
    ])
      expect(hrefs).toContain(`/data/templates/${f}`);
    expect(screen.queryByRole("button", { name: "Clear my data" })).toBeNull();
  });

  it("template-shaped CSV goes straight to the report, then switches to YOUR DATA", async () => {
    const { store, terminate } = setup();
    choose(csvFile("loans.csv", LOANS));
    expect(
      await screen.findByText("Validation report: loans.csv"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add 2 rows/ }));
    const use = await screen.findByRole("button", {
      name: "Use my data (2 rows)",
    });
    fireEvent.click(use);
    expect(selectDataMode(store.getState())).toBe("your-data");
    expect(store.getState().upload?.loans).toHaveLength(2);
    expect(store.getState().upload?.fileName).toBe("loans.csv");
    expect(terminate).toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Using your data: 2 loans and 0 policies.",
    );
  });

  it("different headers open the column mapping", async () => {
    setup();
    const text = LOANS.replace("loan_id", "Loan ID").replace(
      "district_code",
      "LGD code",
    );
    choose(csvFile("mine.csv", text));
    expect(
      await screen.findByText(/Match the columns of mine.csv/),
    ).toBeInTheDocument();
    expect(
      (screen.getByLabelText("Column for loan_id") as HTMLSelectElement).value,
    ).toBe("Loan ID");
    fireEvent.change(screen.getByLabelText("Column for district_code"), {
      target: { value: "LGD code" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Check the rows" }));
    expect(
      await screen.findByText("Validation report: mine.csv"),
    ).toBeInTheDocument();
  });

  it("blocks a column that looks like personal data", async () => {
    setup();
    choose(
      csvFile(
        "pii.csv",
        LOANS.replace(HEADER, `${HEADER},customer_name`)
          .split("\n")
          .map((l, i) => (i ? `${l},Someone` : l))
          .join("\n"),
      ),
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/customer_name/);
    expect(
      screen.getByRole("button", { name: "Check the rows" }),
    ).toBeDisabled();
  });

  it("asks to confirm a district name and can drop its rows", async () => {
    const { store } = setup();
    const text = [
      "loan_id,entity,segment,district_name,state_name,ead_inr,pd_base,lgd_base,secured,collateral_insured",
      "L-1,NBFC,NBFC_MSME,Chenai,Tamil Nadu,1500000,0.04,0.6,false,false",
      "L-2,NBFC,NBFC_MSME,Chennai,Tamil Nadu,1500000,0.04,0.6,false,false",
    ].join("\n");
    choose(csvFile("names.csv", text));
    const select = (await screen.findByLabelText(
      "District for Chenai, Tamil Nadu",
    )) as HTMLSelectElement;
    expect(select.value).toBe("568");
    fireEvent.change(select, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: /Add 1 rows/ }));
    expect(
      await screen.findByText(/1 rows dropped at the district check/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Use my data/ }));
    expect(store.getState().upload?.loans.map((l) => l.district_code)).toEqual([
      "568",
    ]);
  });

  it("explains a file it cannot read", async () => {
    setup();
    choose(csvFile("notes.txt", "hello"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Upload a .csv or .xlsx file",
    );
  });

  it("Clear my data goes back to the demo", async () => {
    const { store } = setup({ uploaded: true });
    expect(screen.getByText("YOUR DATA")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear my data" }));
    await waitFor(() => expect(store.getState().upload).toBeNull());
    expect(screen.getByText("DEMO")).toBeInTheDocument();
  });

  it("shows a DPD history held by the Backtest Lab and clears it with the portfolio", async () => {
    const { store } = setup();
    expect(screen.queryByRole("button", { name: "Clear my data" })).toBeNull();
    act(() =>
      store.getState().setBacktestUpload({
        rows: [],
        fileName: "dpd.csv",
        months: 24,
        evaluatedMonths: 12,
      }),
    );
    expect(
      screen.getByText(/DPD history from dpd.csv \(24 months\)/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear my data" }));
    expect(store.getState().backtestUpload).toBeNull();
  });
});
