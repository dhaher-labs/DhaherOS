"use client";

/**
 * Orgs tab — org list + create form + capability checker.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  Building2,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api, qk, type Org } from "./lib";
import {
  EmptyState,
  ErrorBanner,
  Field,
  LoadingRows,
  MiniStat,
  SCROLL_LIST,
  SectionCard,
} from "./ui-bits";

function OrgCard({ org }: { org: Org }) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-sm font-semibold text-foreground">
          {org.name}
        </span>
        <Badge
          variant="outline"
          className={
            org.status === "active"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"
          }
        >
          {org.status}
        </Badge>
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">
          {org.roles.length} role{org.roles.length === 1 ? "" : "s"} ·{" "}
          {org.members.length} member{org.members.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {org.roles.map((r) => (
          <Badge
            key={r.id}
            variant="outline"
            className="font-mono text-[10px] text-foreground/80"
          >
            <ShieldCheck className="size-3 text-emerald-400/80" />
            {r.name}
            <span className="text-muted-foreground/70"> · {r.capabilities.length}</span>
          </Badge>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {org.members.slice(0, 6).map((m) => (
          <Badge key={m.id} variant="secondary" className="font-mono text-[10px]">
            {m.subject} ({m.role})
          </Badge>
        ))}
        {org.members.length > 6 ? (
          <span className="font-mono text-[10px] text-muted-foreground">
            +{org.members.length - 6} more
          </span>
        ) : null}
      </div>
    </div>
  );
}

interface CheckResult {
  allowed: boolean;
  org?: string;
  subject?: string;
  capability?: string;
  role?: string;
  reason?: string;
}

export function OrgsTab() {
  const qc = useQueryClient();
  const orgs = useQuery<{ count: number; orgs: Org[] }>({
    queryKey: qk.orgs,
    queryFn: async () => {
      const r = await api<{ count: number; orgs: Org[] }>("/api/orgs");
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 10_000,
  });

  const [form, setForm] = React.useState({
    name: "",
    roles: "admin:task.create,task.cancel,org.manage\nreader:task.read,knowledge.search",
    members: "agent-a1:admin\nagent-r1:reader",
  });
  const [creating, setCreating] = React.useState(false);

  const [check, setCheck] = React.useState({
    org: "org-alpha",
    subject: "agent-a1",
    capability: "task.create",
  });
  const [checking, setChecking] = React.useState(false);
  const [checkResult, setCheckResult] = React.useState<CheckResult | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Org name is required");
      return;
    }
    setCreating(true);
    try {
      const parseRoles = () =>
        form.roles
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const [name, caps] = line.split(":");
            return {
              name: (name || "").trim(),
              capabilities: (caps || "")
                .split(",")
                .map((c) => c.trim())
                .filter(Boolean),
            };
          })
          .filter((r) => r.name);

      const parseMembers = () =>
        form.members
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const [subject, role] = line.split(":");
            return {
              subject: (subject || "").trim(),
              role: (role || "").trim(),
            };
          })
          .filter((m) => m.subject && m.role);

      const r = await api("/api/orgs", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          roles: parseRoles(),
          members: parseMembers(),
        }),
      });
      if (!r.ok) throw new Error(r.error || "create_failed");
      toast.success(`Org "${form.name}" created`);
      setForm({ ...form, name: "" });
      qc.invalidateQueries({ queryKey: qk.orgs });
    } catch (e: any) {
      toast.error(`Create failed: ${e?.message || e}`);
    } finally {
      setCreating(false);
    }
  }

  async function runCheck(e: React.FormEvent) {
    e.preventDefault();
    if (!check.org.trim() || !check.subject.trim() || !check.capability.trim()) {
      toast.error("org, subject and capability are required");
      return;
    }
    setChecking(true);
    setCheckResult(null);
    try {
      const r = await api<CheckResult>("/api/orgs/check", {
        method: "POST",
        body: JSON.stringify({
          org: check.org.trim(),
          subject: check.subject.trim(),
          capability: check.capability.trim(),
        }),
      });
      if (!r.ok || !r.data) throw new Error(r.error || "check_failed");
      setCheckResult(r.data);
    } catch (e: any) {
      setCheckResult({
        allowed: false,
        reason: e?.message || String(e),
      });
    } finally {
      setChecking(false);
    }
  }

  const list = orgs.data?.orgs ?? [];
  const totalCaps = list.reduce(
    (a, o) => a + o.roles.reduce((b, r) => b + r.capabilities.length, 0),
    0,
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        {/* capability checker */}
        <SectionCard
          title="Capability checker"
          description="Test whether a subject may exercise a capability."
          icon={ShieldCheck}
        >
          <form onSubmit={runCheck} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Org" htmlFor="ck-org">
                <Input
                  id="ck-org"
                  value={check.org}
                  onChange={(e) =>
                    setCheck({ ...check, org: e.target.value })
                  }
                />
              </Field>
              <Field label="Subject" htmlFor="ck-subject">
                <Input
                  id="ck-subject"
                  value={check.subject}
                  onChange={(e) =>
                    setCheck({ ...check, subject: e.target.value })
                  }
                />
              </Field>
            </div>
            <Field label="Capability" htmlFor="ck-cap">
              <Input
                id="ck-cap"
                className="font-mono text-xs"
                placeholder="task.create"
                value={check.capability}
                onChange={(e) =>
                  setCheck({ ...check, capability: e.target.value })
                }
              />
            </Field>
            <Button type="submit" variant="outline" disabled={checking}>
              {checking ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ShieldCheck className="size-4" />
              )}
              Check access
            </Button>
          </form>
          {checkResult ? (
            <div
              className={`mt-3 flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                checkResult.allowed
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-red-500/30 bg-red-500/10 text-red-300"
              }`}
            >
              {checkResult.allowed ? (
                <CheckCircle2 className="size-4 shrink-0" />
              ) : (
                <XCircle className="size-4 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {checkResult.allowed ? "ALLOWED" : "DENIED"}
                  {checkResult.role ? (
                    <span className="ml-1 font-mono text-[10px] opacity-80">
                      via role "{checkResult.role}"
                    </span>
                  ) : null}
                </p>
                {checkResult.reason ? (
                  <p className="font-mono text-[10px] opacity-80">
                    {checkResult.reason}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </SectionCard>

        {/* create org */}
        <SectionCard
          title="Create organization"
          description="Define roles + members in one shot."
          icon={Plus}
        >
          <form onSubmit={submit} className="flex flex-col gap-3">
            <Field label="Name" htmlFor="org-name">
              <Input
                id="org-name"
                placeholder="e.g. org-ops"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field
              label="Roles"
              htmlFor="org-roles"
              hint="One per line — name:cap1,cap2"
            >
              <textarea
                id="org-roles"
                rows={3}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50"
                value={form.roles}
                onChange={(e) => setForm({ ...form, roles: e.target.value })}
              />
            </Field>
            <Field
              label="Members"
              htmlFor="org-members"
              hint="One per line — subject:role"
            >
              <textarea
                id="org-members"
                rows={3}
                className="w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50"
                value={form.members}
                onChange={(e) => setForm({ ...form, members: e.target.value })}
              />
            </Field>
            <Button
              type="submit"
              disabled={creating}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {creating ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              Create org
            </Button>
          </form>
        </SectionCard>
      </div>

      <SectionCard
        title="Organizations"
        description={`${list.length} org${list.length === 1 ? "" : "s"} registered.`}
        icon={Building2}
        actions={
          <>
            <MiniStat
              label="capabilities"
              value={totalCaps}
              accent="text-emerald-400"
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label="Refresh orgs"
              onClick={() => orgs.refetch()}
              disabled={orgs.isFetching}
            >
              <RefreshCw
                className={`size-3.5 ${orgs.isFetching ? "animate-spin" : ""}`}
              />
            </Button>
          </>
        }
      >
        {orgs.isLoading ? (
          <LoadingRows rows={3} />
        ) : orgs.isError ? (
          <ErrorBanner
            message={`Cannot reach /api/orgs — ${orgs.error instanceof Error ? orgs.error.message : "unknown"}`}
            onRetry={() => orgs.refetch()}
          />
        ) : list.length === 0 ? (
          <EmptyState title="No organizations registered" />
        ) : (
          <div className={`${SCROLL_LIST} flex flex-col gap-2`}>
            {list.map((o) => (
              <OrgCard key={o.id} org={o} />
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
