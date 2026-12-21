import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Geist, Source_Serif_4 } from "next/font/google";
import { AppShell } from "@/components/layout/shell";
import { cn } from "@/lib/utils";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });
// Headlines and the lead figures (ADR-083); self-hosted by next/font, no runtime request to Google.
const serif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-serif-face",
  weight: ["500", "600"],
});

export const metadata: Metadata = {
  title: "Sanket",
  description: "Climate risk signals for Indian finance",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable, serif.variable)}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
