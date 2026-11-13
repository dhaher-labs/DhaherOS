"use client";

/**
 * Dhaher OS shell — Dhaher mark.
 * Simple geometric logo: teal hexagon outline with a bold "D".
 * Pure SVG so it works on the boot splash, menu bar, and About page.
 */
export function DhaherMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      role="img"
      aria-label="Dhaher OS mark"
      className={className}
    >
      {/* hexagon */}
      <path
        d="M16 2.5 27.5 9v14L16 29.5 4.5 23V9Z"
        fill="rgba(45,212,191,0.12)"
        stroke="#2dd4bf"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* D */}
      <path
        d="M12 9.5h4.2c4.9 0 8 2.7 8 6.5s-3.1 6.5-8 6.5H12Zm3.6 3.1v6.8h.9c2.8 0 4.4-1.3 4.4-3.4s-1.6-3.4-4.4-3.4Z"
        fill="#2dd4bf"
      />
    </svg>
  );
}
