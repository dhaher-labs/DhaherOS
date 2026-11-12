"use client";

/**
 * Knowledge tab — RAG source manager.
 * List sources + create form + search box (results w/ content snippet +
 * source_id + locator + untrusted badge + sha256) + revoke button.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Loader2,
  BookOpen,
  FileSearch,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  fmtTs,
  qk,
  relTime,
  shortId,
  type KnowledgeSearchResult,
  type KnowledgeSource,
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
    case "granted":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "purged":
      return "border-zinc-500/30 bg-zinc-500/10 text-zinc-400";
    case "revoked":
      return "border-red-500/30 bg-red-500/10 text-red-300";
    default:
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  }
}

function SourceRow({
  s,
  revoking,
  onRevoke,
}: {
  s: KnowledgeSource;
  revoking: boolean;
  onRevoke: (s: KnowledgeSource) => void;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary" className="font-mono text-[10px]">
          {s.scope}
        </Badge>
        <Badge
          variant="outline"
          className={`font-mono text-[10px] ${statusBadge(s.status)}`}
        >
          {s.status}
        </Badge>
        {s.purge_status ? (
          <Badge variant="outline" className="font-mono text-[10px] text-zinc-400">
            purge: {s.purge_status}
          </Badge>
        ) : null}
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">
          {relTime(s.created_at)}
        </span>
      </div>
      <p className="mt-1.5 break-all font-mono text-[11px] text-muted-foreground">
        {s.path}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="font-mono text-[10px] text-foreground/70">
          {s.chunk_count} chunk{s.chunk_count === 1 ? "" : "s"}
        </Badge>
        {s.status === "granted" ? (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-7 text-red-400 hover:bg-red-500/10 hover:text-red-300"
            disabled={revoking}
            onClick={() => onRevoke(s)}
          >
            <Trash2 className="size-3.5" />
            Revoke
          </Button>
        ) : null}
      </div>
      {s.source_sha256 ? (
        <p className="mt-1 font-mono text-[10px] text-muted-foreground/60">
          sha256: {s.source_sha256.slice(0, 24)}…
        </p>
      ) : null}
    </div>
  );
}

function ResultRow({ r }: { r: KnowledgeSearchResult }) {
  return (
    <div className="rounded-md border border-border/50 bg-card/30 p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="secondary" className="font-mono text-[10px]">
          {shortId(r.source_id, 8)}
        </Badge>
        {r.untrusted ? (
          <Badge
            variant="outline"
            className="border-amber-500/30 bg-amber-500/10 font-mono text-[10px] text-amber-300"
          >
            <ShieldAlert className="size-3" />
            untrusted
          </Badge>
        ) : null}
        {r.locator ? (
          <span className="font-mono text-[10px] text-muted-foreground">
            @ {r.locator}
          </span>
        ) : null}
      </div>
      <p className="mt-1 line-clamp-3 text-xs text-foreground/85">{r.content}</p>
      {r.sha256 ? (
        <p className="mt-1 font-mono text-[10px] text-muted-foreground/60">
          sha256: {r.sha256.slice(0, 24)}…
        </p>
      ) : null}
    </div>
  );
}

export function KnowledgeTab() {
  const qc = useQueryClient();
  const sources = useQuery<{ count: number; sources: KnowledgeSource[] }>({
    queryKey: qk.sources,
    queryFn: async () => {
      const r = await api<{ count: number; sources: KnowledgeSource[] }>(
        "/api/knowledge/sources",
      );
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 8_000,
  });

  const [form, setForm] = React.useState({
    scope: "proj-a",
    path: "",
  });
  const [creating, setCreating] = React.useState(false);
  const [revokingId, setRevokingId] = React.useState<string | null>(null);

  const [searchScope, setSearchScope] = React.useState("proj-a");
  const [query, setQuery] = React.useState("");
  const [searching, setSearching] = React.useState(false);
  const [results, setResults] = React.useState<{
    found: boolean;
    results: KnowledgeSearchResult[];
    acl_filtered?: number;
  } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.scope.trim() || !form.path.trim()) {
      toast.error("Scope and path are required");
      return;
    }
    setCreating(true);
    try {
      const r = await api("/api/knowledge/sources", {
        method: "POST",
        body: JSON.stringify({
          scope: form.scope.trim(),
          path: form.path.trim(),
        }),
      });
      if (!r.ok) throw new Error(r.error || "ingest_failed");
      toast.success("Source ingested");
      setForm({ ...form, path: "" });
      qc.invalidateQueries({ queryKey: qk.sources });
    } catch (e: any) {
      toast.error(`Ingest failed: ${e?.message || e}`);
    } finally {
      setCreating(false);
    }
  }

  async function revoke(s: KnowledgeSource) {
    setRevokingId(s.id);
    try {
      const r = await api(`/api/knowledge/sources/${s.id}/revoke`, {
        method: "POST",
      });
      if (!r.ok) throw new Error(r.error || "revoke_failed");
      toast.success("Source revoked + purged");
      qc.invalidateQueries({ queryKey: qk.sources });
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
    setResults(null);
    try {
      const r = await api<{
        found: boolean;
        results: KnowledgeSearchResult[];
        acl_filtered?: number;
      }>("/api/knowledge/search", {
        method: "POST",
        body: JSON.stringify({ scope: searchScope.trim(), query: query.trim() }),
      });
      if (!r.ok || !r.data) throw new Error(r.error || "search_failed");
      setResults(r.data);
    } catch (e: any) {
      toast.error(`Search failed: ${e?.message || e}`);
    } finally {
      setSearching(false);
    }
  }

  const list = sources.data?.sources ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* ingest form + stats */}
      <div className="flex flex-col gap-4">
        <SectionCard
          title="Ingest source"
          description="Add a knowledge file to a scope."
          icon={Plus}
        >
          <form onSubmit={submit} className="flex flex-col gap-3">
            <Field label="Scope" htmlFor="kn-scope">
              <Input
                id="kn-scope"
                placeholder="e.g. proj-a"
                value={form.scope}
                onChange={(e) => setForm({ ...form, scope: e.target.value })}
              />
            </Field>
            <Field
              label="Path"
              htmlFor="kn-path"
              hint="Absolute file path on the control plane host."
            >
              <Input
                id="kn-path"
                placeholder="/home/z/my-project/dhaheros/knowledge/proj-a/notes.md"
                value={form.path}
                onChange={(e) => setForm({ ...form, path: e.target.value })}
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
              Ingest
            </Button>
          </form>
        </SectionCard>

        <SectionCard
          title="Search knowledge"
          description="Retrieval is treated as untrusted data."
          icon={FileSearch}
        >
          <form onSubmit={runSearch} className="flex flex-col gap-3">
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <Field label="Scope" htmlFor="kn-search-scope">
                <Input
                  id="kn-search-scope"
                  value={searchScope}
                  onChange={(e) => setSearchScope(e.target.value)}
                />
              </Field>
              <Field label="Query" htmlFor="kn-search-q">
                <Input
                  id="kn-search-q"
                  placeholder="e.g. notes about lifecycle"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </Field>
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={searching}
            >
              {searching ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileSearch className="size-4" />
              )}
              Search
            </Button>
          </form>
          {results ? (
            <div className="mt-3 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Badge
                  variant="outline"
                  className={
                    results.found
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"
                  }
                >
                  {results.found
                    ? `${results.results.length} hit${results.results.length === 1 ? "" : "s"}`
                    : "no hits"}
                </Badge>
                {typeof results.acl_filtered === "number" ? (
                  <span className="font-mono text-[10px]">
                    acl_filtered: {results.acl_filtered}
                  </span>
                ) : null}
              </div>
              {results.results.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No matching chunks. Retrieved content is untrusted by policy.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {results.results.map((r, i) => (
                    <ResultRow key={`${r.source_id}-${i}`} r={r} />
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </SectionCard>
      </div>

      {/* sources list */}
      <SectionCard
        title="Sources"
        description={`${list.length} knowledge source${list.length === 1 ? "" : "s"}.`}
        icon={BookOpen}
        actions={
          <>
            <MiniStat
              label="chunks"
              value={list.reduce((a, s) => a + s.chunk_count, 0)}
              accent="text-emerald-400"
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label="Refresh sources"
              onClick={() => sources.refetch()}
              disabled={sources.isFetching}
            >
              <RefreshCw
                className={`size-3.5 ${sources.isFetching ? "animate-spin" : ""}`}
              />
            </Button>
          </>
        }
      >
        {sources.isLoading ? (
          <LoadingRows rows={4} />
        ) : sources.isError ? (
          <ErrorBanner
            message={`Cannot reach /api/knowledge/sources — ${sources.error instanceof Error ? sources.error.message : "unknown"}`}
            onRetry={() => sources.refetch()}
          />
        ) : list.length === 0 ? (
          <EmptyState title="No knowledge sources" />
        ) : (
          <div className={`${SCROLL_LIST} flex flex-col gap-2`}>
            {list.map((s) => (
              <SourceRow
                key={s.id}
                s={s}
                revoking={revokingId === s.id}
                onRevoke={revoke}
              />
            ))}
            <p className="pt-1 text-center font-mono text-[10px] text-muted-foreground/50">
              last refresh {fmtTs(new Date().toISOString())}
            </p>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
