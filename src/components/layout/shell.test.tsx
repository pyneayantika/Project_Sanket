import { render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { METHODOLOGY_DOC_URL } from "@/config/methodology-refs";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { dashAccent, isDashPath, NAV_ITEMS } from "@/components/layout/nav";
import { Sidebar } from "@/components/layout/sidebar";
import { DEFAULT_ENGINE_ASSUMPTIONS } from "@/engine/index";
import { AppStoreProvider } from "@/store/provider";

const CUSTOM = {
  ...DEFAULT_ENGINE_ASSUMPTIONS,
  credit: {
    ...DEFAULT_ENGINE_ASSUMPTIONS.credit,
    caps: { ...DEFAULT_ENGINE_ASSUMPTIONS.credit.caps, upliftMax: 2.5 },
  },
};

describe("app shell", () => {
  it("shows the demo banner, methodology version, and assumption state", () => {
    render(
      <AppStoreProvider initial={{ assumptions: CUSTOM, horizon: "2030" }}>
        <Header />
      </AppStoreProvider>,
    );
    expect(screen.getByText("DEMO · synthetic data")).toBeInTheDocument();
    const methodology = screen.getByRole("link", { name: "Methodology v0.12" });
    // ADR-094: the in-app methodology page, same tab, with the pilot stage beside it.
    expect(methodology).toHaveAttribute("href", METHODOLOGY_DOC_URL);
    expect(methodology).not.toHaveAttribute("target");
    expect(screen.getByTestId("methodology-stage")).toHaveTextContent("Pilot");
    expect(screen.getByText("Custom assumptions")).toBeInTheDocument();
    expect(screen.getByLabelText("Horizon")).toHaveValue("2030");
    expect(screen.getByLabelText("Scenario")).toBeEnabled();
    expect(screen.getByRole("link", { name: "Export" })).toHaveAttribute(
      "href",
      "/export",
    );
  });

  it("disables the scenario selector on the baseline horizon", () => {
    render(
      <AppStoreProvider>
        <Header />
      </AppStoreProvider>,
    );
    expect(screen.getByText("Default assumptions")).toBeInTheDocument();
    expect(screen.getByLabelText("Scenario")).toBeDisabled();
  });

  it("lists every module and marks Early Warning as V1", () => {
    render(<Sidebar />);
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: /Early Warning/ })).toHaveAttribute(
      "href",
      "/alerts",
    );
    expect(screen.getByText("V1")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Backtest Lab" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Business Case" }),
    ).toBeInTheDocument();
  });

  it("prints the required disclaimer and the display unit", () => {
    render(<Footer />);
    expect(
      screen.getByText(
        "Illustrative prototype. Coefficients not validated. Not regulatory, credit or investment advice.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Display unit ₹1.00 cr.")).toBeInTheDocument();
    expect(screen.getByText("Green")).toBeInTheDocument();
    expect(screen.getByText("Amber")).toBeInTheDocument();
    expect(screen.getByText("Red")).toBeInTheDocument();
  });

  it("credits the data sources the build uses, and none it does not (RULES §10)", () => {
    render(<Footer />);
    const sources = screen.getByLabelText("Data sources");
    for (const s of [
      "IMD",
      "World Bank Climate Change Knowledge Portal",
      "IBTrACS",
      "LGD / Bharatmaps",
      "GHSL",
    ]) {
      expect(sources).toHaveTextContent(s);
    }
    expect(sources).not.toHaveTextContent(/NEX-GDDP|Open-Meteo/);
  });

  it("uses the dashboard look on Overview, Hazard Map, Entities, Event Simulator, Scenarios, Backtest Lab, Business Case, Assumptions, the Early Warning preview and the simple pages, each with its accent; printable pages stay light (ADR-083, ADR-085 to ADR-092, ADR-097)", () => {
    expect(NAV_ITEMS.map((n) => n.href).filter(isDashPath)).toEqual([
      "/",
      "/map",
      "/entities",
      "/simulator",
      "/scenarios",
      "/alerts",
      "/data",
      "/assumptions",
      "/backtest",
      "/business-case",
      "/regulatory",
      "/ask",
      "/export",
    ]);
    expect(isDashPath("/mapping")).toBe(false);
    expect(dashAccent("/map")).toBe("map");
    expect(dashAccent("/simulator")).toBe("event");
    expect(dashAccent("/entities")).toBe("lending");
    expect(dashAccent("/")).toBe("overview");
    expect(dashAccent("/scenarios")).toBe("map");
    expect(dashAccent("/backtest")).toBe("overview");
    expect(dashAccent("/backtest/slide")).toBeNull();
    expect(dashAccent("/business-case")).toBe("lending");
    expect(dashAccent("/assumptions")).toBe("lending");
    expect(dashAccent("/data")).toBe("map");
    expect(dashAccent("/export")).toBe("map");
    expect(dashAccent("/export/board")).toBeNull();
    expect(dashAccent("/alerts")).toBe("map");
  });
});
