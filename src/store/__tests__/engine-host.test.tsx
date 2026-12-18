/** EngineHost and DataStatus (ROADMAP 3.1): loading on start, re-running on change, banners. */
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataStatus } from "@/components/layout/data-status";
import { districtHazard, loan } from "@/engine/__tests__/fixtures";
import { createAppStore } from "@/store/app-store";
import type { AppState } from "@/store/app-store";
import { EngineHost } from "@/store/engine-host";
import { AppStoreProvider } from "@/store/provider";
import { engineApi } from "@/workers/engine-api";

const READY: Partial<AppState> = {
  load: { status: "ready" },
  hazard: [districtHazard("101", { heat: 50, rain: 60, cyclone: 10 })],
  demo: { loans: [loan({ district_code: "101" })], policies: [] },
};

function host(initial: Partial<AppState>) {
  const store = createAppStore(initial);
  const run = vi.fn(engineApi.run);
  const terminate = vi.fn();
  const createEngine = vi.fn(() => ({ engine: { run }, terminate }));
  const view = render(
    <AppStoreProvider store={store}>
      <EngineHost createEngine={createEngine} />
      <DataStatus />
    </AppStoreProvider>,
  );
  return { store, run, terminate, createEngine, view };
}

describe("EngineHost", () => {
  it("loads the data when nothing is loaded yet", () => {
    const store = createAppStore();
    const loadData = vi.fn(async () => {});
    store.setState({ loadData });
    render(
      <AppStoreProvider store={store}>
        <EngineHost
          createEngine={() => ({ engine: engineApi, terminate: () => {} })}
        />
      </AppStoreProvider>,
    );
    expect(loadData).toHaveBeenCalledTimes(1);
  });

  it("hands the start-up loader it is given to loadData (worker loader, 4.6)", () => {
    const store = createAppStore();
    const loadData = vi.fn(async () => {});
    store.setState({ loadData });
    const loadStartup = vi.fn();
    render(
      <AppStoreProvider store={store}>
        <EngineHost
          createEngine={() => ({ engine: engineApi, terminate: () => {} })}
          loadStartup={loadStartup}
        />
      </AppStoreProvider>,
    );
    expect(loadData).toHaveBeenCalledWith(undefined, loadStartup);
    expect(loadStartup).not.toHaveBeenCalled();
  });

  it("scores once data is there, again when an input changes, not for other changes", async () => {
    const { store, run } = host(READY);
    await act(async () => {});
    expect(run).toHaveBeenCalledTimes(1);
    expect(store.getState().results.status).toBe("ready");

    await act(async () => store.getState().setHorizon("2050"));
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.lastCall![0].context.horizon).toBe("2050");

    // A results update is not an input change: no loop.
    await act(async () => store.setState({ results: { status: "idle" } }));
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("scores when data arrives after start", async () => {
    const { store, run } = host({ load: { status: "loading" } });
    await act(async () => {});
    expect(run).not.toHaveBeenCalled();
    await act(async () => store.setState(READY));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("terminates the worker on unmount", () => {
    const { terminate, createEngine, view } = host(READY);
    expect(createEngine).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(terminate).toHaveBeenCalledTimes(1);
  });
});

describe("DataStatus", () => {
  it("shows nothing while all is well", () => {
    render(
      <AppStoreProvider initial={READY}>
        <DataStatus />
      </AppStoreProvider>,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("blocks with a version message when the data is from another version", () => {
    render(
      <AppStoreProvider
        initial={{
          load: {
            status: "error",
            error: {
              kind: "version",
              file: "/data/manifest.json",
              message:
                "/data/manifest.json: methodology v0.1, this build expects v0.12",
            },
          },
        }}
      >
        <DataStatus />
      </AppStoreProvider>,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "The data files do not match this version of Sanket.",
    );
    expect(alert).toHaveTextContent("this build expects v0.12");
  });

  it("explains a load failure and a scoring failure", () => {
    const { unmount } = render(
      <AppStoreProvider
        initial={{
          load: {
            status: "error",
            error: { kind: "network", message: "/data/x.json: HTTP 404" },
          },
        }}
      >
        <DataStatus />
      </AppStoreProvider>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The climate data could not be loaded.",
    );
    unmount();
    render(
      <AppStoreProvider
        initial={{
          ...READY,
          results: {
            status: "error",
            error: { kind: "RangeError", message: "bad input" },
            previous: null,
          },
        }}
      >
        <DataStatus />
      </AppStoreProvider>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Scoring failed.");
  });
});
