"use client";

/**
 * Registry page — Role Registry browser mounted as a shell page (DA-10, W-A1).
 * Mounts the archived orphan component src/orphan/nexus/role-registry-panel.tsx
 * unchanged (its deps `@/lib/registry-types`, shadcn Input/Dialog all resolve).
 * Data is the REAL Next route GET /api/registry/roles (595 RoleDefinitions,
 * verified live: total 595, filtered server-side by q/division/tier).
 */
import { Network } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { RoleRegistryPanel } from "@/orphan/nexus/role-registry-panel";
import { SectionCard } from "./ui-bits";

export function RegistryTab() {
  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Role Registry"
        description="Browser registry 595 RoleDefinition DhaherOS — config-driven, bukan persona statis (Plan §9)."
        icon={Network}
        actions={
          <Badge
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] text-emerald-300"
          >
            real · GET /api/registry/roles
          </Badge>
        }
      >
        <p className="text-xs text-fg-2">
          Pencarian free-text (debounce 300 ms), filter divisi (27) dan tier
          (executive → agent), pagination server-side limit 80. Klik role untuk
          detail: domain, skala OS, seat eksekusi, capabilities, batas izin,
          kriteria sukses.
        </p>
      </SectionCard>

      {/* orphan component mounted as-is — zinc glass styling blends with the
          dark shell; it owns its own loading / error / empty states. */}
      <RoleRegistryPanel />
    </div>
  );
}
