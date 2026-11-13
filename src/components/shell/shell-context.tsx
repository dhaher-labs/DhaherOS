"use client";

/**
 * Dhaher OS shell — cross-component context.
 * Owns the active page id so menu bar, sidebar, dock and command bar share
 * one source of truth for navigation.
 */
import * as React from "react";
import type { PageId } from "./pages";

export interface ShellCtxValue {
  page: PageId;
  navigate: (id: PageId) => void;
  /** Open the command palette (used by the menu bar search button). */
  openCommand: () => void;
}

export const ShellContext = React.createContext<ShellCtxValue | null>(null);

export function useShell(): ShellCtxValue {
  const ctx = React.useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside <Shell>");
  return ctx;
}
