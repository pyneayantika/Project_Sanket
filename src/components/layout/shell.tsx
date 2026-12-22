"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { dashAccent } from "@/components/layout/nav";
import { Sidebar } from "@/components/layout/sidebar";
import { DataStatus } from "@/components/layout/data-status";
import { EngineHost } from "@/store/engine-host";
import { AppStoreProvider } from "@/store/provider";
import {
  createEngineWorker,
  loadStartupDataInWorker,
} from "@/workers/engine-client";

export function AppShell({ children }: { children: ReactNode }) {
  const accent = dashAccent(usePathname());
  return (
    <AppStoreProvider>
      <EngineHost
        createEngine={createEngineWorker}
        loadStartup={loadStartupDataInWorker}
      />
      <div
        className={`${accent ? `dash dash-${accent} ` : ""}min-h-screen bg-background text-foreground`}
      >
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-30 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        <div className="flex min-h-screen flex-col lg:flex-row">
          <aside
            aria-label="Sidebar"
            className="print:hidden w-full border-b border-border bg-muted/40 px-4 py-4 lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0 lg:py-6"
          >
            <p className="px-3 pb-4 text-xs tracking-wide text-muted-foreground">
              Climate risk signals
            </p>
            <Sidebar />
          </aside>
          <div className="flex min-w-0 flex-1 flex-col">
            <Header />
            <DataStatus />
            {/* At least a screen tall, so the footer starts below the fold and does not jump
                when results arrive (layout shift, 4.6). */}
            <main
              id="content"
              className="min-h-screen flex-1 px-6 py-8 lg:px-10 print:min-h-0 print:p-0"
            >
              {children}
            </main>
            <Footer />
          </div>
        </div>
      </div>
    </AppStoreProvider>
  );
}
