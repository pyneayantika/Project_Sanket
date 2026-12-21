import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnswerMarkdown } from "../answer-markdown";

describe("AnswerMarkdown (ADR-082)", () => {
  it("renders a table with column headers", () => {
    render(
      <AnswerMarkdown
        text={
          "Top districts:\n\n| District | Score |\n|---|---|\n| Puducherry, Puducherry (600) | **92.05** |"
        }
      />,
    );
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Score" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "92.05" })).toBeInTheDocument();
    expect(screen.queryByText(/\|/)).toBeNull();
  });

  it("links only to in-app screens", () => {
    render(
      <AnswerMarkdown text="Open the [Hazard Map](/map) or [this](https://example.com)." />,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/map");
    expect(screen.getByText(/this/)).toBeInTheDocument();
  });

  it("shows HTML as text, never as markup", () => {
    const { container } = render(
      <AnswerMarkdown text={'<img src=x onerror="alert(1)"> **bold**'} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror="alert(1)">');
    expect(container.querySelector("strong")?.textContent).toBe("bold");
  });

  it("renders lists", () => {
    render(<AnswerMarkdown text={"- one\n- two"} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
