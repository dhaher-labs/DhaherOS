"use client";

/**
 * Dhaher OS shell — command bar overlay (Cmd/Ctrl+K).
 * Glass palette built on shadcn Command (cmdk): fuzzy-filters pages and
 * quick actions; arrow keys + Enter navigates; Esc closes (Radix Dialog).
 * Quick action "Buat task" switches to Tasks and asks the Tasks page to
 * focus its create form via the `dhos:create-task` window event.
 */
import * as React from "react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Plus } from "lucide-react";
import { PAGES } from "./pages";
import { useShell } from "./shell-context";

export function CommandBar({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { navigate } = useShell();

  function go(id: (typeof PAGES)[number]["id"]) {
    onOpenChange(false);
    navigate(id);
  }

  function createTask() {
    onOpenChange(false);
    navigate("tasks");
    // let the Tasks page mount/render, then ask it to focus the create form
    window.setTimeout(
      () => window.dispatchEvent(new CustomEvent("dhos:create-task")),
      80,
    );
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Dhaher OS command bar"
      description="Jump to a page or run a quick action"
      className="glass animate-rise max-w-xl border-white/10 p-0"
    >
      <CommandInput
        placeholder="Search pages and actions…"
        className="text-fg placeholder:text-fg-3"
      />
      <CommandList className="os-scroll">
        <CommandEmpty className="py-6 text-center text-xs text-fg-3">
          No matching page or action.
        </CommandEmpty>
        <CommandGroup heading="Pages" className="text-fg-3">
          {PAGES.map((p) => (
            <CommandItem
              key={p.id}
              value={`${p.label} ${p.subtitle}`}
              onSelect={() => go(p.id)}
              className="gap-2 text-fg-2 aria-selected:bg-white/[0.08] aria-selected:text-fg"
            >
              <p.icon className="size-4 text-teal-300" />
              <span>{p.label}</span>
              <span className="ml-auto hidden text-[10px] text-fg-3 sm:inline">
                {p.subtitle}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator className="bg-white/10" />
        <CommandGroup heading="Quick actions" className="text-fg-3">
          <CommandItem
            value="buat task create task dispatch"
            onSelect={createTask}
            className="gap-2 text-fg-2 aria-selected:bg-white/[0.08] aria-selected:text-fg"
          >
            <Plus className="size-4 text-teal-300" />
            <span>Buat task</span>
            <span className="ml-auto text-[10px] text-fg-3">
              Tasks → create form
            </span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
