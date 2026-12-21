import { fireEvent, render, screen, within } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push }),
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
import { LookProvider, LookSwitches, useLook } from "@/components/layout/look";
import { MobileNav } from "@/components/layout/mobile-nav";
import { activeGroupId, NAV_GROUPS, NAV_ITEMS } from "@/components/layout/nav";
import { Sidebar } from "@/components/layout/sidebar";
import { DEFAULT_ENGINE_ASSUMPTIONS } from "@/engine/index";
import { createAppStore } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

beforeEach(() => {
  nav.pathname = "/";
  nav.push.mockReset();
});

const CUSTOM = {
  ...DEFAULT_ENGINE_ASSUMPTIONS,
  credit: {
    ...DEFAULT_ENGINE_ASSUMPTIONS.credit,
    caps: { ...DEFAULT_ENGINE_ASSUMPTIONS.credit.caps, upliftMax: 2.5 },
  },
};

describe("app shell", () => {
  it("shows the demo banner and assumption state, and no methodology (ADR-084)", () => {
    render(
      <AppStoreProvider initial={{ assumptions: CUSTOM, horizon: "2030" }}>
        <Header />
      </AppStoreProvider>,
    );
    expect(screen.getByText("DEMO · synthetic data")).toBeInTheDocument();
    expect(screen.queryByText(/methodology/i)).toBeNull();
    expect(screen.getByText("Custom assumptions")).toBeInTheDocument();
    const horizon = screen.getByRole("group", { name: "Horizon" });
    expect(within(horizon).getByRole("radio", { name: "2030" })).toBeChecked();
    expect(screen.getByRole("group", { name: "Scenario" })).toBeEnabled();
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
    const scenario = screen.getByRole("group", { name: "Scenario" });
    expect(scenario).toBeDisabled();
    expect(
      within(scenario).getByRole("radio", { name: "Delayed" }),
    ).toBeChecked();
    expect(scenario).toHaveAccessibleDescription(
      "Baseline uses observed climatology. The scenario applies from 2030.",
    );
  });

  it("switches horizon and scenario with the segmented controls", () => {
    const store = createAppStore();
    render(
      <AppStoreProvider store={store}>
        <Header />
      </AppStoreProvider>,
    );
    fireEvent.click(screen.getByRole("radio", { name: "2050" }));
    expect(store.getState().horizon).toBe("2050");
    expect(screen.getByRole("group", { name: "Scenario" })).toBeEnabled();
    fireEvent.click(screen.getByRole("radio", { name: "Hothouse" }));
    expect(store.getState().scenario).toBe("hothouse");
    expect(screen.getByRole("radio", { name: "Hothouse" })).toBeChecked();
  });

  it("the Ask box hands the question to Ask Sanket in memory, not in the URL", () => {
    const store = createAppStore();
    render(
      <AppStoreProvider store={store}>
        <Header />
      </AppStoreProvider>,
    );
    const box = screen.getByRole("textbox", {
      name: "Ask about your portfolio",
    });
    fireEvent.submit(box.closest("form")!);
    expect(nav.push).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: "  How exposed is Pune?  " } });
    fireEvent.submit(box.closest("form")!);
    expect(store.getState().askDraft).toBe("How exposed is Pune?");
    expect(nav.push).toHaveBeenCalledWith("/ask");
    expect(box).toHaveValue("");
  });

  it("hides the Ask box on Ask Sanket itself", () => {
    nav.pathname = "/ask";
    render(
      <AppStoreProvider>
        <Header />
      </AppStoreProvider>,
    );
    expect(
      screen.queryByRole("search", { name: "Ask Sanket" }),
    ).not.toBeInTheDocument();
  });

  it("groups every page once: Analyse, Act, Prove, Set up", () => {
    expect(NAV_GROUPS.map((g) => g.label)).toEqual([
      "Analyse",
      "Act",
      "Prove",
      "Set up",
    ]);
    const hrefs = NAV_ITEMS.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toHaveLength(13);
    expect(activeGroupId("/")).toBe("analyse");
    expect(activeGroupId("/backtest")).toBe("prove");
    expect(activeGroupId("/data/upload")).toBe("setup");
    expect(activeGroupId("/nowhere")).toBeNull();
  });

  it("the sidebar labels each group and marks the current page", () => {
    nav.pathname = "/map";
    render(<Sidebar />);
    const act = screen.getByRole("list", { name: "Act" });
    expect(
      within(act).getByRole("link", { name: "Event Simulator" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Hazard Map" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Overview" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("the phone tab bar opens a group's pages and closes on Escape or a choice", () => {
    nav.pathname = "/backtest";
    render(<MobileNav />);
    const prove = screen.getByRole("button", { name: "Prove" });
    expect(prove).toHaveAttribute("aria-expanded", "false");
    expect(prove.className).toContain("font-semibold");
    fireEvent.click(screen.getByRole("button", { name: "Set up" }));
    const sheet = screen.getByRole("navigation", { name: "Set up pages" });
    expect(within(sheet).getAllByRole("link")).toHaveLength(3);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("navigation", { name: "Set up pages" }),
    ).not.toBeInTheDocument();
    fireEvent.click(prove);
    expect(prove).toHaveAttribute("aria-expanded", "true");
    const link = screen.getByRole("link", { name: "Backtest Lab" });
    expect(link).toHaveAttribute("aria-current", "page");
    fireEvent.click(link);
    expect(
      screen.queryByRole("navigation", { name: "Prove pages" }),
    ).not.toBeInTheDocument();
    fireEvent.click(prove);
    fireEvent.pointerDown(document.body);
    expect(
      screen.queryByRole("navigation", { name: "Prove pages" }),
    ).not.toBeInTheDocument();
    fireEvent.click(prove);
    fireEvent.click(prove);
    expect(prove).toHaveAttribute("aria-expanded", "false");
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

  it("opens maps dark and other pages light until the user picks a mode for all", () => {
    function Probe() {
      const { dark, moving } = useLook();
      return (
        <p>{`${dark ? "dark" : "light"}, ${moving ? "live" : "still"}`}</p>
      );
    }
    const tree = () => (
      <LookProvider>
        <LookSwitches />
        <Probe />
      </LookProvider>
    );
    const { rerender } = render(tree());
    expect(screen.getByText("light, live")).toBeInTheDocument();
    nav.pathname = "/map";
    rerender(tree());
    expect(screen.getByText("dark, live")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Switch to light mode" }),
    );
    expect(screen.getByText("light, live")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Switch to dark mode" }),
    );
    nav.pathname = "/";
    rerender(tree());
    expect(screen.getByText("dark, live")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pause motion" }));
    expect(screen.getByText("dark, still")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Play motion" }),
    ).toBeInTheDocument();
  });
});
