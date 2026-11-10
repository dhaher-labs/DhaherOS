"use client";

/**
 * Memory tab — list memory records + create form + revoke + search.
 * Scope is required by /api/memory, so we default to "mem-a" (known to exist).
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  Brain,
  FileSearch,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  labelBadgeClasses,
  MEMORY_LABELS,
  qk,
  relTime,
  type MemoryRecord,
} from "./lib";
import {
  EmptyState,
  ErrorBanner,
  Field,
  LoadingRows,
  MiniStat,
  SCROLL_LIST,
  SectionCard,
} from "./ui-bits";

function statusBadge(status: string): string {
  switch (status) {
    case "active":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "revoked":
      return "border-red-500/30 bg-red-500/10 text-red-300";
    default:
      return "border-zinc-500/30 bg-zinc-500/10 text-zinc-400";
  }
}

function MemoryRow({
  m,
  revoking,
  onRevoke,
}: {
  m: MemoryRecord;
  revoking: boolean;
  onRevoke: (m: MemoryRecord) => void;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge
          variant="outline"
          className={`font-mono text-[10px] ${labelBadgeClasses(m.label)}`}
        >
          {m.label}
        </Badge>
        <Badge variant="secondary" className="font-mono text-[10px]">
          {m.scope}
        </Badge>
        <Badge
          variant="outline"
          className={`font-mono text-[10px] ${statusBadge(m.status)}`}
        >
          {m.status}
        </Badge>
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">
          {relTime(m.created_at)}
        </span>
      </div>
      <p className="mt-1.5 text-xs text-foreground/85">
        <span className="font-mono text-emerald-400/80">@{m.subject}:</span>{" "}
        {m.content}
      </p>
      {m.source_ref ? (
        <p className="mt-1 font-mono text-[10px] text-muted-foreground/60">
          source_ref: {m.source_ref}
        </p>
      ) : null}
      <div className="mt-2 flex items-center">
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto h-7 text-red-400 hover:bg-red-500/10 hover:text-red-300"
          disabled={revoking || m.status === "revoked"}
          onClick={() => onRevoke(m)}
        >
          <Trash2 className="size-3.5" />
          Revoke
        </Button>
      </div>
    </div>
  );
}

export function MemoryTab() {
  const qc = useQueryClient();
  const [scope, setScope] = React.useState("mem-a");
  const memories = useQuery<{ count: number; memories: MemoryRecord[] }>({
    queryKey: qk.memory(scope),
    queryFn: async () => {
      const r = await api<{ count: number; memories: MemoryRecord[] }>(
        `/api/memory?scope=${encodeURIComponent(scope)}`,
      );
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 8_000,
  });

  const [form, setForm] = React.useState({
    scope: "mem-a",
    label: "user-authored",
    subject: "",
    content: "",
    source_ref: "",
  });
  const [creating, setCreating] = React.useState(false);
  const [revokingId, setRevokingId] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState("");
  const [searching, setSearching] = React.useState(false);
  const [searchHits, setSearchHits] = React.useState<MemoryRecord[] | null>(
    null,
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.scope.trim() || !form.subject.trim() || !form.content.trim()) {
      toast.error("Scope, subject and content are required");
      return;
    }
    if (form.label === "agent-derived" && !form.source_ref.trim()) {
      toast.error("agent-derived memory requires a source_ref (provenance)");
      return;
    }
    setCreating(true);
    try {
      const body: Record<string, unknown> = {
        scope: form.scope.trim(),
        label: form.label,
        subject: form.subject.trim(),
        content: form.content.trim(),
      };
      if (form.source_ref.trim()) body.source_ref = form.source_ref.trim();
      const r = await api("/api/memory", {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(r.error || "create_failed");
      toast.success("Memory recorded");
      setForm({ ...form, subject: "", content: "", source_ref: "" });
      qc.invalidateQueries({ queryKey: qk.memory(form.scope.trim()) });
    } catch (e: any) {
      toast.error(`Create failed: ${e?.message || e}`);
    } finally {
      setCreating(false);
    }
  }

  async function revoke(m: MemoryRecord) {
    setRevokingId(m.id);
    try {
      const r = await api(`/api/memory/${m.id}/revoke`, { method: "POST" });
      if (!r.ok) throw new Error(r.error || "revoke_failed");
      toast.success("Memory revoked");
      qc.invalidateQueries({ queryKey: qk.memory(scope) });
    } catch (e: any) {
      toast.error(`Revoke failed: ${e?.message || e}`);
    } finally {
      setRevokingId(null);
    }
  }

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) {
      toast.error("Enter a query");
      return;
    }
    setSearching(true);
    setSearchHits(null);
    try {
      const r = await api<{ found: boolean; results: MemoryRecord[] }>(
        "/api/memory/search",
        {
          method: "POST",
          body: JSON.stringify({ scope: scope.trim(), query: query.trim() }),
        },
      );
      if (!r.ok || !r.data) throw new Error(r.error || "search_failed");
      setSearchHits(r.data.results ?? []);
    } catch (e: any) {
      toast.error(`Search failed: ${e?.message || e}`);
    } finally {
      setSearching(false);
    }
  }

  const list = memories.data?.memories ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <SectionCard
          title="Record memory"
          description="User-authored is trusted; agent-derived needs provenance."
          icon={Plus}
        >
          <form onSubmit={submit} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Scope" htmlFor="mem-scope">
                <Input
                  id="mem-scope"
                  value={form.scope}
                  onChange={(e) => setForm({ ...form, scope: e.target.value })}
                />
              </Field>
              <Field label="Label" htmlFor="mem-label">
                <Select
                  value={form.label}
                  onValueChange={(v) => setForm({ ...form, label: v })}
                >
                  <SelectTrigger id="mem-label" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MEMORY_LABELS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field label="Subject" htmlFor="mem-subject">
              <Input
                id="mem-subject"
                placeholder="e.g. user-1 or agent-2"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
            </Field>
            <Field label="Content" htmlFor="mem-content">
              <Textarea
                id="mem-content"
                rows={3}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
              />
            </Field>
            <Field
              label="Source ref"
              htmlFor="mem-src"
              hint="Required when label = agent-derived (provenance)."
            >
              <Input
                id="mem-src"
                placeholder="e.g. ks-mem-03-ref"
                value={form.source_ref}
                onChange={(e) =>
                  setForm({ ...form, source_ref: e.target.value })
                }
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
              Record
            </Button>
          </form>
        </SectionCard>

        <SectionCard
          title="Search memory"
          description="Revoked memory is never retrievable."
          icon={FileSearch}
        >
          <form onSubmit={runSearch} className="flex items-end gap-2">
            <Field label="Query" htmlFor="mem-q">
              <Input
                id="mem-q"
                placeholder={`search in scope "${scope}"`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>
            <Button type="submit" variant="outline" disabled={searching}>
              {searching ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileSearch className="size-4" />
              )}
              Search
            </Button>
          </form>
          {searchHits ? (
            <div className="mt-3 flex flex-col gap-2">
              <Badge
                variant="outline"
                className={
                  searchHits.length
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"
                }
              >
                {searchHits.length} hit{searchHits.length === 1 ? "" : "s"}
              </Badge>
              {searchHits.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No active memory matched. Revoked memory is excluded.
                </p>
              ) : (
                searchHits.map((m) => (
                  <MemoryRow
                    key={m.id}
                    m={m}
                    revoking={false}
                    onRevoke={() => {}}
                  />
                ))
              )}
            </div>
          ) : null}
        </SectionCard>
      </div>

      <SectionCard
        title="Memory records"
        description={`scope "${scope}"`}
        icon={Brain}
        actions={
          <>
            <MiniStat
              label="active"
              value={list.filter((m) => m.status === "active").length}
              accent="text-emerald-400"
            />
            <Field label="" htmlFor="mem-scope-pick">
              <Select value={scope} onValueChange={setScope}>
                <SelectTrigger
                  id="mem-scope-pick"
                  className="h-8 w-[120px]"
                  aria-label="Memory scope"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["mem-a", "mem-b", "user", "proj-a", "proj-b"].map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Refresh memory"
              onClick={() => memories.refetch()}
              disabled={memories.isFetching}
            >
              <RefreshCw
                className={`size-3.5 ${memories.isFetching ? "animate-spin" : ""}`}
              />
            </Button>
          </>
        }
      >
        {memories.isLoading ? (
          <LoadingRows rows={4} />
        ) : memories.isError ? (
          <ErrorBanner
            message={`Cannot reach /api/memory — ${memories.error instanceof Error ? memories.error.message : "unknown"}`}
            onRetry={() => memories.refetch()}
          />
        ) : list.length === 0 ? (
          <EmptyState
            title="No memory in this scope"
            hint='Try scope "mem-a" or record a new memory on the left.'
          />
        ) : (
          <div className={`${SCROLL_LIST} flex flex-col gap-2`}>
            {list.map((m) => (
              <MemoryRow
                key={m.id}
                m={m}
                revoking={revokingId === m.id}
                onRevoke={revoke}
              />
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
