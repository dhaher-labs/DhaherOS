"use client";

/**
 * Dhaher OS shell — dock (bottom center, glass pill).
 * One icon per page (same order as the sidebar), tooltip labels, active dot.
 * Mouse-distance magnification: hovered icon scales to 1.35 with exponential
 * falloff on neighbours (rAF-throttled); disabled under reduced motion and on
 * touch (purely decorative). On mobile the dock IS the navigation.
 */
import * as React from "react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PAGES } from "./pages";
import { useShell } from "./shell-context";

const MAX_SCALE = 1.35;
const FALLOFF = 72; // px distance where the boost decays
const BASE = 48; // button size (px)
const GAP = 4; // gap between buttons (px)
const PAD = 14; // horizontal padding of the pill (px)

/** Hover snapshot (mouse X + pill left edge) captured in the event handler. */
interface HoverState {
  x: number;
  left: number;
}

export function Dock() {
  const { page, navigate } = useShell();
  const pillRef = React.useRef<HTMLDivElement>(null);
  const [hover, setHover] = React.useState<HoverState | null>(null);
  const [reducedMotion, setReducedMotion] = React.useState(false);
  const rafRef = React.useRef(0);

  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const handleMove = React.useCallback(
    (e: React.MouseEvent) => {
      if (reducedMotion) return;
      const x = e.clientX;
      if (rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        // measure here (event handler), NOT during render
        const rect = pillRef.current?.getBoundingClientRect();
        setHover(rect ? { x, left: rect.left } : null);
      });
    },
    [reducedMotion],
  );

  const handleLeave = React.useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setHover(null);
  }, []);

  function scaleFor(i: number): number {
    if (!hover || reducedMotion) return 1;
    const step = BASE + GAP;
    const center = hover.left + PAD + i * step + BASE / 2;
    const d = Math.abs(hover.x - center);
    if (d >= FALLOFF * 2) return 1;
    return 1 + (MAX_SCALE - 1) * Math.exp(-((d / FALLOFF) ** 2));
  }

  return (
    <nav
      role="navigation"
      aria-label="Dock"
      className="fixed bottom-3 left-1/2 z-40 -translate-x-1/2"
    >
      <TooltipProvider delayDuration={250}>
        <div
          ref={pillRef}
          className="glass animate-rise flex items-end gap-1 rounded-[22px] px-2 py-1.5 max-md:max-w-[calc(100dvw-1rem)] max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden"
          onMouseMove={handleMove}
          onMouseLeave={handleLeave}
        >
          {PAGES.map(({ id, label, icon: Icon }, i) => {
            const active = page === id;
            const s = scaleFor(i);
            return (
              <Tooltip key={id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={label}
                    aria-current={active ? "page" : undefined}
                    onClick={() => navigate(id)}
                    style={{
                      transform: `scale(${s})`,
                      transformOrigin: "center bottom",
                      transition: hover ? "none" : "transform 160ms ease-out",
                    }}
                    className={cn(
                      "relative grid size-12 shrink-0 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/60",
                      active
                        ? "bg-white/[0.09] text-teal-300 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.10)]"
                        : "text-fg-2 hover:bg-white/[0.06] hover:text-fg",
                    )}
                  >
                    <Icon className="size-5" />
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-teal-300 shadow-[0_0_6px_0] shadow-teal-300/80"
                      />
                    ) : null}
                  </button>
                </TooltipTrigger>
                <TooltipContent
                  side="top"
                  className="glass border-white/10 text-xs text-fg"
                >
                  {label}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </TooltipProvider>
    </nav>
  );
}
