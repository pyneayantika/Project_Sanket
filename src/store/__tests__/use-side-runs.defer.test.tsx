/** useSideRuns with a wait before the runs (ADR-087): nothing starts until it ends, and a page left during it starts nothing. */
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppStore } from "@/store/app-store";
import { AppStoreProvider } from "@/store/provider";
import { useSideRuns } from "@/store/use-side-runs";
import type { EngineInput } from "@/engine";

const depsOf = () => [1];
const build = () => [{} as EngineInput];

function Probe({ create }: { create: () => never }) {
  const r = useSideRuns(depsOf, build, () => 1, create, 1000);
  return <p>{r.status}</p>;
}

describe("useSideRuns deferMs", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("waits before creating the engine, and creates none when unmounted first", () => {
    const create = vi.fn(() => ({
      engine: { run: () => new Promise(() => {}) },
      terminate: vi.fn(),
    })) as unknown as () => never;
    const store = createAppStore({});
    const a = render(
      <AppStoreProvider store={store}>
        <Probe create={create} />
      </AppStoreProvider>,
    );
    expect(a.getByText("running")).toBeTruthy();
    act(() => vi.advanceTimersByTime(999));
    expect(create).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(create).toHaveBeenCalledTimes(1);
    a.unmount();

    const b = render(
      <AppStoreProvider store={store}>
        <Probe create={create} />
      </AppStoreProvider>,
    );
    b.unmount();
    act(() => vi.advanceTimersByTime(5000));
    expect(create).toHaveBeenCalledTimes(1);
  });
});
