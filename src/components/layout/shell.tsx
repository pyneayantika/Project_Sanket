"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { LookProvider, LookSwitches, useLook } from "@/components/layout/look";
import { Sidebar } from "@/components/layout/sidebar";
import { Water } from "@/components/layout/water";
import { DataStatus } from "@/components/layout/data-status";
import { cn } from "@/lib/utils";
import { EngineHost } from "@/store/engine-host";
import { AppStoreProvider, useAppStore } from "@/store/provider";
import {
  createEngineWorker,
  loadStartupDataInWorker,
} from "@/workers/engine-client";

function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-col">
      <Link
        href="/"
        className="self-start rounded-sm font-serif text-xl font-semibold tracking-tight text-white focus-visible:outline-2 focus-visible:outline-white"
      >
        Sanket
      </Link>
      {compact ? null : (
        <span className="text-[11px] text-ink-muted">Climate risk signals</span>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AppStoreProvider>
      <EngineHost
        createEngine={createEngineWorker}
        loadStartup={loadStartupDataInWorker}
      />
      <LookProvider>
        <Frame>{children}</Frame>
      </LookProvider>
    </AppStoreProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const { dark, moving } = useLook();
  // The water starts once the first figures are in, so it never slows the first scoring run.
  const [scored, setScored] = useState(false);
  const status = useAppStore((s) => s.results.status);
  if (!scored && (status === "ready" || status === "error")) setScored(true);
  return (
    <div
      className={cn(
        "relative isolate min-h-screen bg-background text-foreground",
        dark && "theme-dark",
        !moving && "motion-off",
        !scored && "water-waiting",
      )}
    >
      <Water moving={moving} />
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-40 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <div className="flex min-h-screen flex-col lg:flex-row">
        <aside
          aria-label="Sidebar"
          className="print:hidden hidden bg-ink lg:block lg:w-60 lg:shrink-0"
        >
          {/* The ink column runs the page's full height; the menu inside stays in view. */}
          <div className="sticky top-0 flex h-screen flex-col gap-7 overflow-y-auto px-3 py-6">
            <div className="px-3">
              <Wordmark />
            </div>
            <Sidebar />
          </div>
        </aside>
        <div className="print:hidden flex items-center justify-between bg-ink px-4 py-3 lg:hidden">
          <Wordmark compact />
          <div className="flex items-center gap-2">
            <LookSwitches />
            <Link
              href="/export"
              aria-label="Export"
              className="inline-flex size-9 items-center justify-center rounded-md bg-white/10 text-white"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
              </svg>
            </Link>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <Header />
          <DataStatus />
          {/* At least a screen tall, so the footer starts below the fold and does not jump
                when results arrive (layout shift, 4.6). */}
          <main
            id="content"
            className="min-h-screen flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8 print:min-h-0 print:p-0"
          >
            {children}
          </main>
          <Footer />
          {/* Room for the phone tab bar. */}
          <div aria-hidden className="h-20 lg:hidden print:hidden" />
        </div>
      </div>
      <MobileNav />
    </div>
  );
}
