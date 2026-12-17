import { render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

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
import { Sidebar } from "@/components/layout/sidebar";
import { ShellProvider } from "@/store/shell";

describe("app shell", () => {
  it("shows the demo banner, methodology version, and assumption state", () => {
    render(
      <ShellProvider initial={{ customAssumptions: true, horizon: "2030" }}>
        <Header />
      </ShellProvider>,
    );
    expect(screen.getByText("DEMO · synthetic data")).toBeInTheDocument();
    expect(screen.getByText("Methodology v0.8")).toBeInTheDocument();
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
      <ShellProvider>
        <Header />
      </ShellProvider>,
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
});
