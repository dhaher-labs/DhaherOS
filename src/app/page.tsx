"use client";

/**
 * Dhaher OS — Control Plane (desktop shell).
 *
 * The ONLY route the user sees. The shell composition lives in
 * ./components/shell/shell.tsx: wallpaper + menu bar + one main glass window
 * (sidebar + swappable pages) + dock + command bar + boot flash — design
 * language adapted from Herald OS (MIT © Luke The Dev).
 *
 * All control-plane calls go through the gateway via
 * `/api/...?XTransformPort=3031` (handled in ./components/dhaheros/lib.ts).
 */
import { DhaherOSProviders } from "@/components/dhaheros/providers";
import { Shell } from "@/components/shell/shell";

export default function HomePage() {
  return (
    <DhaherOSProviders>
      <Shell />
    </DhaherOSProviders>
  );
}
