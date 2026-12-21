"use client";
/**
 * The water behind the glass (ADR-084): slow colour pools and a few rising bubbles, plus a
 * highlight that follows the pointer over a panel and a ring where the user presses.
 * Decoration only: hidden from screen readers, never printed, still when motion is off.
 */
import { useEffect, useRef } from "react";

/** Left %, size px, seconds to rise, seconds of head start. */
const BUBBLES = [
  [6, 54, 34, 4],
  [17, 22, 26, 19],
  [31, 36, 38, 30],
  [44, 16, 24, 9],
  [57, 62, 42, 22],
  [69, 26, 29, 2],
  [81, 44, 36, 14],
  [93, 20, 25, 21],
] as const;

export function Water({ moving }: { moving: boolean }) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = layer.current?.parentElement;
    const reduced =
      typeof matchMedia === "function"
        ? matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (!root || !moving) return;
    let last: HTMLElement | null = null;
    const onMove = (e: PointerEvent) => {
      if (reduced?.matches || !(e.target instanceof Element)) return;
      const panel = e.target.closest<HTMLElement>(
        "main .bg-card, .glass, main .glass-panel",
      );
      if (last && last !== panel) last.removeAttribute("data-lit");
      last = panel;
      if (!panel) return;
      const box = panel.getBoundingClientRect();
      panel.dataset.lit = "";
      panel.style.setProperty("--lit-x", `${e.clientX - box.left}px`);
      panel.style.setProperty("--lit-y", `${e.clientY - box.top}px`);
    };
    const onDown = (e: PointerEvent) => {
      if (reduced?.matches || !(e.target instanceof Element)) return;
      if (!e.target.closest("button, a, label, summary, path")) return;
      const ring = document.createElement("span");
      ring.className = "water-ring";
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
      ring.addEventListener("animationend", () => ring.remove());
      layer.current?.nextElementSibling?.append(ring);
    };
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerdown", onDown);
      last?.removeAttribute("data-lit");
    };
  }, [moving]);

  return (
    <>
      <div ref={layer} aria-hidden className="water print:hidden">
        <i className="pool pool-a" />
        <i className="pool pool-b" />
        <i className="pool pool-c" />
        {BUBBLES.map(([left, size, rise, start]) => (
          <i
            key={left}
            className="bubble"
            style={{
              left: `${left}%`,
              width: size,
              height: size,
              animationDuration: `${rise}s`,
              animationDelay: `-${start}s`,
            }}
          />
        ))}
      </div>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-50 overflow-hidden print:hidden"
      />
    </>
  );
}
