import { render, screen } from "@testing-library/react";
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
  it("prefills a question from the header's Ask box once, without sending it", () => {
    const store = createAppStore({
      ...INITIAL_STATE,
      load: { status: "ready" },
      askDraft: "How exposed is Pune?",
    });
    render(
      <AppStoreProvider store={store}>
        <AskView llmConfigured />
      </AppStoreProvider>,
    );
    expect(screen.getByLabelText(/Your question/i)).toHaveValue(
      "How exposed is Pune?",
    );
    expect(store.getState().askDraft).toBe("");
    expect(screen.queryByText(/Thinking/)).toBeNull();
  });

  it("shows API key message and labelled examples when not configured", () => {
    renderAsk(false);
    expect(
      screen.getByText(/Add an API key to enable Ask Sanket/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/^Example$/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/examples only/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Ask$/i })).toBeNull();
  });

  it("shows the question form when configured", () => {
    renderAsk(true);
    expect(screen.getByLabelText(/Your question/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Ask$/i })).toBeInTheDocument();
  });
});
