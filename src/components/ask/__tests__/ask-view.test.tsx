import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AskView } from "@/components/ask/ask-view";
import { createAppStore, INITIAL_STATE } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";

function renderAsk(configured: boolean) {
  const store = createAppStore({ ...INITIAL_STATE, load: { status: "ready" } });
  return render(
    <AppStoreProvider store={store}>
      <AskView llmConfigured={configured} />
    </AppStoreProvider>,
  );
}

describe("AskView", () => {
  it("shows API key message and labelled examples when not configured", () => {
    renderAsk(false);
    expect(
      screen.getByText(/Add an API key to enable Ask Sanket/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/^Example$/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/examples only/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Ask$/i })).toBeNull();
  });

  it("without a key, previews the feature for visitors and folds the admin steps away (ADR-098)", () => {
    renderAsk(false);
    expect(
      screen.getByRole("heading", { level: 1, name: /Ask Sanket/ }),
    ).toHaveTextContent("Not switched on here");
    expect(
      screen.getByRole("heading", { name: "How it works" }),
    ).toBeInTheDocument();
    const data = screen.getByRole("region", {
      name: "What leaves the browser",
    });
    expect(data).toHaveTextContent(/Never sent/);
    expect(data).toHaveTextContent(/Loan or policy rows/);
    // Each example links to the page with the live figures.
    const examples = screen.getByRole("region", {
      name: "Questions it answers",
    });
    expect(
      within(examples)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(["/", "/map", "/simulator"]);
    // The env-variable instruction sits inside a closed <details>.
    const admin = screen.getByText("For the person running this site");
    expect(admin.closest("details")).not.toHaveAttribute("open");
    expect(admin.closest("details")).toHaveTextContent("GROQ_API_KEY");
    expect(screen.queryByLabelText(/Your question/i)).toBeNull();
  });

  it("with a key, shows no preview", () => {
    renderAsk(true);
    expect(screen.queryByText("Not switched on here")).toBeNull();
    expect(screen.queryByText(/Add an API key/)).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Suggested prompts" }),
    ).toBeInTheDocument();
  });

  it("shows the question form when configured", () => {
    renderAsk(true);
    expect(screen.getByLabelText(/Your question/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Ask$/i })).toBeInTheDocument();
  });
});
