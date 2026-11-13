"use client";

/**
 * Dhaher OS shell — Wallpaper.
 * Fixed full-screen "living wallpaper" adapted from Herald OS (MIT © Luke
 * The Dev): deep teal/slate base + 3 large blurred aurora blobs drifting on
 * long CSS loops (46–58s) + subtle grid and noise overlays.
 * Animations are disabled under prefers-reduced-motion via globals.css.
 */
export function Wallpaper() {
  return (
    <div
      aria-hidden="true"
      className="dhos-wallpaper pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* aurora blobs — calm teal/emerald hues, no blue/purple clichés */}
      <div
        className="dhos-blob dhos-drift-a"
        style={{
          width: "55vw",
          height: "55vw",
          left: "-12vw",
          top: "-14vh",
          background:
            "radial-gradient(circle at center, rgba(20,184,166,0.30), transparent 65%)",
        }}
      />
      <div
        className="dhos-blob dhos-drift-b"
        style={{
          width: "48vw",
          height: "48vw",
          right: "-14vw",
          top: "6vh",
          background:
            "radial-gradient(circle at center, rgba(13,148,136,0.26), transparent 65%)",
        }}
      />
      <div
        className="dhos-blob dhos-drift-c"
        style={{
          width: "46vw",
          height: "46vw",
          left: "22vw",
          bottom: "-20vh",
          background:
            "radial-gradient(circle at center, rgba(16,185,129,0.16), transparent 65%)",
        }}
      />
      {/* subtle grid + noise texture */}
      <div className="dhos-grid-overlay absolute inset-0" />
      <div className="dhos-noise-overlay absolute inset-0" />
      {/* vignette to keep the center calm and readable */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(90% 90% at 50% 40%, transparent 55%, rgba(4,8,10,0.55) 100%)",
        }}
      />
    </div>
  );
}
