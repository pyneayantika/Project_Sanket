"use client";
/**
 * How the app looks (ADR-084): light or dark, and whether it moves. Held in memory only: the
 * app stores nothing in the browser (privacy-surface test), so a reload goes back to the
 * defaults. Until the user picks a mode, analysis maps open dark and every other page light.
 */
import { createContext, useContext, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isActivePath } from "@/components/layout/nav";

/** Pages that open dark until the user picks a mode. */
export const DARK_BY_DEFAULT: readonly string[] = ["/map"];

export type Look = {
  dark: boolean;
  moving: boolean;
  toggleDark: () => void;
  toggleMoving: () => void;
};

export const LookContext = createContext<Look>({
  dark: false,
  moving: true,
  toggleDark: () => {},
  toggleMoving: () => {},
});

export function LookProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [picked, setPicked] = useState<"light" | "dark" | null>(null);
  const [moving, setMoving] = useState(true);
  const dark = picked
    ? picked === "dark"
    : DARK_BY_DEFAULT.some((href) => isActivePath(pathname, href));
  const look = useMemo(
    () => ({
      dark,
      moving,
      toggleDark: () => setPicked(dark ? "light" : "dark"),
      toggleMoving: () => setMoving((m) => !m),
    }),
    [dark, moving],
  );
  return <LookContext.Provider value={look}>{children}</LookContext.Provider>;
}

export const useLook = () => useContext(LookContext);

const button =
  "glass inline-flex size-9 shrink-0 items-center justify-center rounded-full text-foreground focus-visible:outline-2 focus-visible:outline-ring";

/** Light/dark and motion switches. Motion can be paused because the background never stops. */
export function LookSwitches() {
  const { dark, moving, toggleDark, toggleMoving } = useLook();
  const svg = {
    "aria-hidden": true,
    viewBox: "0 0 24 24",
    className: "size-4",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    <div className="flex gap-2">
      <button
        type="button"
        className={button}
        onClick={toggleDark}
        aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
        title={dark ? "Light mode" : "Dark mode"}
      >
        <svg {...svg}>
          {dark ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
            </>
          ) : (
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
          )}
        </svg>
      </button>
      <button
        type="button"
        className={button}
        onClick={toggleMoving}
        aria-label={moving ? "Pause motion" : "Play motion"}
        title={moving ? "Pause motion" : "Play motion"}
      >
        <svg {...svg}>
          <path d={moving ? "M9 6v12M15 6v12" : "M8 5l11 7-11 7z"} />
        </svg>
      </button>
    </div>
  );
}
