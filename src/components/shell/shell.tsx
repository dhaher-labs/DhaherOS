"use client";

/**
 * Dhaher OS shell — composition root (adapted from Herald OS, MIT © Luke The Dev).
 * Root layout: menu bar on top, ONE main glass window (sidebar + swappable
 * page) with the dock below and the command bar overlay. The shell owns the
 * active page id; page switching mounts the existing DhaherOS tab components
 * so every feature is preserved. `/` stays the only route.
 */
import * as React from "react";
import { MenuBar } from "./menu-bar";
import { Sidebar } from "./sidebar";
import { Dock } from "./dock";
import { CommandBar } from "./command-bar";
import { BootFlash } from "./boot-flash";
import { Wallpaper } from "./wallpaper";
import { PageHeader } from "./page-header";
import { PageBody, pageDef, type PageId } from "./pages";
import { ShellContext } from "./shell-context";

export function Shell() {
  const [page, setPage] = React.useState<PageId>("tasks");
  const [cmdOpen, setCmdOpen] = React.useState(false);

  const navigate = React.useCallback((id: PageId) => setPage(id), []);
  const openCommand = React.useCallback(() => setCmdOpen(true), []);

  // global shortcut: Cmd/Ctrl+K toggles the command bar
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ctx = React.useMemo(
    () => ({ page, navigate, openCommand }),
    [page, navigate, openCommand],
  );
  const def = pageDef(page);

  return (
    <ShellContext.Provider value={ctx}>
      <div className="flex h-dvh flex-col overflow-hidden">
        <Wallpaper />
        <BootFlash />
        <MenuBar />

        {/* main glass window */}
        <main className="glass mx-2 mt-2 mb-[72px] flex min-h-0 flex-1 overflow-hidden rounded-[22px] sm:mx-4">
          <Sidebar />
          <section
            aria-label={`${def.label} page`}
            className="os-scroll min-h-0 min-w-0 flex-1 overflow-y-auto"
          >
            <div
              key={page}
              className="animate-page-enter mx-auto flex w-full max-w-[1200px] flex-col gap-1 p-4 pb-24 sm:p-6 sm:pb-24"
            >
              <PageHeader
                icon={def.icon}
                title={def.label}
                subtitle={def.subtitle}
              />
              <PageBody id={page} />
            </div>
          </section>
        </main>

        <Dock />
        <CommandBar open={cmdOpen} onOpenChange={setCmdOpen} />
      </div>
    </ShellContext.Provider>
  );
}
