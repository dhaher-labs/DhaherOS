"use client";

/**
 * Dhaher OS shell — page registry + body renderer.
 * Mirrors every existing DhaherOS tab (Tasks, Providers, Knowledge, Memory,
 * Events, Scheduler, Orgs) plus the shell's Settings/About page. Each page
 * keeps its existing component so no feature is dropped.
 *
 * DA-10 additions: Uplink (nexus AI chat, real /api/chat), Registry (595-role
 * browser, real /api/registry/roles), Kampus AI (catalog-grounded chat, real
 * /api/kampus-chat), Secrets (write-only refs via /api/secrets on :3031).
 */
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BookOpen,
  Brain,
  Building2,
  CalendarClock,
  GraduationCap,
  KeyRound,
  ListChecks,
  Network,
  Plug,
  Radio,
  Settings2,
} from "lucide-react";

import { TasksTab } from "@/components/dhaheros/tasks-tab";
import { ProvidersTab } from "@/components/dhaheros/providers-tab";
import { KnowledgeTab } from "@/components/dhaheros/knowledge-tab";
import { MemoryTab } from "@/components/dhaheros/memory-tab";
import { EventsTab } from "@/components/dhaheros/events-tab";
import { SchedulerTab } from "@/components/dhaheros/scheduler-tab";
import { OrgsTab } from "@/components/dhaheros/orgs-tab";
import { UplinkTab } from "@/components/dhaheros/uplink-tab";
import { RegistryTab } from "@/components/dhaheros/registry-tab";
import { KampusAiTab } from "@/components/dhaheros/kampus-ai-tab";
import { SecretsTab } from "@/components/dhaheros/secrets-tab";
import { SettingsPage } from "./settings-page";

export type PageId =
  | "tasks"
  | "providers"
  | "knowledge"
  | "memory"
  | "events"
  | "scheduler"
  | "orgs"
  | "uplink"
  | "registry"
  | "kampus"
  | "secrets"
  | "settings";

export interface PageDef {
  id: PageId;
  label: string;
  subtitle: string;
  icon: LucideIcon;
}

/** One entry per page; sidebar + dock + command bar all read this list. */
export const PAGES: PageDef[] = [
  {
    id: "tasks",
    label: "Tasks",
    subtitle: "Dispatch, hang/resume, cancel and inspect tasks.",
    icon: ListChecks,
  },
  {
    id: "providers",
    label: "Providers",
    subtitle: "Model and HTTP endpoints registered on the plane.",
    icon: Plug,
  },
  {
    id: "knowledge",
    label: "Knowledge",
    subtitle: "RAG sources, ingest and untrusted retrieval.",
    icon: BookOpen,
  },
  {
    id: "memory",
    label: "Memory",
    subtitle: "Scoped memory records with provenance.",
    icon: Brain,
  },
  {
    id: "events",
    label: "Events",
    subtitle: "Live control-plane event log.",
    icon: Activity,
  },
  {
    id: "scheduler",
    label: "Scheduler",
    subtitle: "Recurring schedules and the kill switch.",
    icon: CalendarClock,
  },
  {
    id: "orgs",
    label: "Orgs",
    subtitle: "Organizations, roles and capability checks.",
    icon: Building2,
  },
  {
    id: "uplink",
    label: "Uplink",
    subtitle: "Nexus direct agent chat — streaming, real /api/chat.",
    icon: Radio,
  },
  {
    id: "registry",
    label: "Registry",
    subtitle: "595-role DhaherOS registry browser.",
    icon: Network,
  },
  {
    id: "kampus",
    label: "Kampus AI",
    subtitle: "Catalog-grounded campus assistant chat.",
    icon: GraduationCap,
  },
  {
    id: "secrets",
    label: "Secrets",
    subtitle: "Write-only secret references — names only.",
    icon: KeyRound,
  },
  {
    id: "settings",
    label: "Settings",
    subtitle: "Shell info, health JSON and attribution.",
    icon: Settings2,
  },
];

export function pageDef(id: PageId): PageDef {
  return PAGES.find((p) => p.id === id) ?? PAGES[0];
}

export function PageBody({ id }: { id: PageId }) {
  switch (id) {
    case "tasks":
      return <TasksTab />;
    case "providers":
      return <ProvidersTab />;
    case "knowledge":
      return <KnowledgeTab />;
    case "memory":
      return <MemoryTab />;
    case "events":
      return <EventsTab />;
    case "scheduler":
      return <SchedulerTab />;
    case "orgs":
      return <OrgsTab />;
    case "uplink":
      return <UplinkTab />;
    case "registry":
      return <RegistryTab />;
    case "kampus":
      return <KampusAiTab />;
    case "secrets":
      return <SecretsTab />;
    case "settings":
      return <SettingsPage />;
    default:
      return null;
  }
}
