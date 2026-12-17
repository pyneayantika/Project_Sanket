"use client";
/**
 * React binding for the app store (ROADMAP 3.1). One store per provider; components
 * subscribe to the slice they read with `useAppStore(selector)`.
 */
import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import { createAppStore } from "@/store/app-store";
import type { AppState, AppStore, AppStoreApi } from "@/store/app-store";

const AppStoreContext = createContext<AppStoreApi | null>(null);

export function AppStoreProvider({
  children,
  initial,
  store,
}: {
  children: ReactNode;
  /** Starting state (tests, stories). Ignored when `store` is given. */
  initial?: Partial<AppState>;
  /** An existing store (tests that drive actions directly). */
  store?: AppStoreApi;
}) {
  const [api] = useState(() => store ?? createAppStore(initial));
  return (
    <AppStoreContext.Provider value={api}>{children}</AppStoreContext.Provider>
  );
}

export function useAppStoreApi(): AppStoreApi {
  const api = useContext(AppStoreContext);
  if (!api) throw new Error("useAppStore must be used within AppStoreProvider");
  return api;
}

export function useAppStore<T>(selector: (s: AppStore) => T): T {
  return useStore(useAppStoreApi(), selector);
}
