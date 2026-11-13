"use client";

/**
 * Dhaher OS shell — boot flash.
 * On the FIRST view only (guard via sessionStorage): a ~700ms glass splash
 * with the Dhaher mark and "Dhaher OS" wordmark, fading out. Skipped entirely
 * on repeat views; under prefers-reduced-motion it appears briefly without
 * animation and exits without a fade.
 */
import * as React from "react";
import { cn } from "@/lib/utils";
import { DhaherMark } from "./dhaher-mark";

const SHOW_MS = 700;
const FADE_MS = 350;
const REDUCED_MS = 150;

export function BootFlash() {
  const [visible, setVisible] = React.useState(false);
  const [fading, setFading] = React.useState(false);

  React.useEffect(() => {
    let t1: ReturnType<typeof setTimeout> | undefined;
    let t2: ReturnType<typeof setTimeout> | undefined;
    try {
      if (sessionStorage.getItem("dhos-boot-seen")) return; // repeat view → skip
      sessionStorage.setItem("dhos-boot-seen", "1");
    } catch {
      // sessionStorage unavailable (private mode) → still show once per mount
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setVisible(true);
    const show = reduced ? REDUCED_MS : SHOW_MS;
    t1 = setTimeout(() => setFading(true), show);
    t2 = setTimeout(
      () => setVisible(false),
      reduced ? show + 30 : show + FADE_MS,
    );
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      role="presentation"
      className={cn(
        "dhos-wallpaper fixed inset-0 z-[100] flex items-center justify-center",
        fading ? "opacity-0 transition-opacity duration-300" : "opacity-100",
      )}
    >
      <div className="flex flex-col items-center gap-4">
        <DhaherMark className="size-16" />
        <div className="text-center">
          <p className="text-2xl font-bold tracking-tight text-fg">Dhaher OS</p>
          <p className="mt-1 font-mono text-xs text-fg-3">Control Plane</p>
        </div>
      </div>
    </div>
  );
}
