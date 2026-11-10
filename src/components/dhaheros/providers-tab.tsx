"use client";

/**
 * Providers tab — list of providers + Test button + create-provider form.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Loader2, Plug, Plus, RefreshCw, Zap } from "lucide-react";
import { toast } from "sonner";
import {
  api,
  fmtTs,
  PROVIDER_PROTOCOLS,
  protocolBadgeClasses,
  qk,
  type Provider,
  type ProviderTestResult,
} from "./lib";
import {
  EmptyState,
  ErrorBanner,
  Field,
  LoadingRows,
  SCROLL_LIST,
  SectionCard,
} from "./ui-bits";

function HasSecret({ has }: { has: boolean }) {
  return (
    <Badge
      variant="outline"
      className={
        has
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          : "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"
      }
    >
      {has ? "secret ✓" : "no secret"}
    </Badge>
  );
}

function ProviderRow({ p, onTest }: { p: Provider; onTest: (p: Provider) => void }) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm font-semibold text-foreground">
          {p.name}
        </span>
        <Badge
          variant="outline"
          className={`font-mono text-[10px] ${protocolBadgeClasses(p.protocol)}`}
        >
          {p.protocol}
        </Badge>
        <HasSecret has={p.has_secret} />
        <Button
          size="sm"
          variant="outline"
          className="ml-auto h-7"
          onClick={() => onTest(p)}
        >
          <Zap className="size-3.5" />
          Test
        </Button>
      </div>
      <p className="mt-1.5 truncate font-mono text-[11px] text-muted-foreground">
        {p.endpoint}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {p.model_id ? (
          <Badge variant="secondary" className="font-mono text-[10px]">
            model: {p.model_id}
          </Badge>
        ) : null}
        {p.capabilities.map((c) => (
          <Badge
            key={c}
            variant="outline"
            className="font-mono text-[10px] text-foreground/70"
          >
            {c}
          </Badge>
        ))}
      </div>
    </div>
  );
}

export function ProvidersTab() {
  const qc = useQueryClient();
  const providers = useQuery<{ count: number; providers: Provider[] }>({
    queryKey: qk.providers,
    queryFn: async () => {
      const r = await api<{ count: number; providers: Provider[] }>(
        "/api/providers",
      );
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 8_000,
  });

  const [form, setForm] = React.useState({
    name: "",
    protocol: "http-json",
    endpoint: "",
    model_id: "",
    capabilities: "",
    secret_ref: "",
  });
  const [creating, setCreating] = React.useState(false);
  const [testTarget, setTestTarget] = React.useState<Provider | null>(null);
  const [testResult, setTestResult] = React.useState<ProviderTestResult | null>(
    null,
  );
  const [testing, setTesting] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.endpoint.trim()) {
      toast.error("Name and endpoint are required");
      return;
    }
    setCreating(true);
    try {
      const body: Record<string, unknown> = {
        name: form.name.trim(),
        protocol: form.protocol,
        endpoint: form.endpoint.trim(),
        capabilities: form.capabilities
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      };
      if (form.model_id.trim()) body.model_id = form.model_id.trim();
      if (form.secret_ref.trim()) body.secret_ref = form.secret_ref.trim();
      const r = await api("/api/providers", {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(r.error || "create_failed");
      toast.success(`Provider "${form.name}" registered`);
      setForm({
        name: "",
        protocol: "http-json",
        endpoint: "",
        model_id: "",
        capabilities: "",
        secret_ref: "",
      });
      qc.invalidateQueries({ queryKey: qk.providers });
    } catch (e: any) {
      toast.error(`Create failed: ${e?.message || e}`);
    } finally {
      setCreating(false);
    }
  }

  async function runTest(p: Provider) {
    setTestTarget(p);
    setTestResult(null);
    setTesting(true);
    try {
      const cap = p.capabilities[0] || "";
      const r = await api<ProviderTestResult>(
        `/api/providers/${encodeURIComponent(p.name)}/test`,
        {
          method: "POST",
          body: JSON.stringify({ capability: cap, payload: {} }),
        },
      );
      if (!r.ok || !r.data) throw new Error(r.error || "test_failed");
      setTestResult(r.data);
    } catch (e: any) {
      setTestResult({
        test: {
          ok: false,
          provider: p.name,
          endpoint: p.endpoint,
          capability: p.capabilities[0] || "",
          reason: e?.message || String(e),
          status: null,
          latency_ms: null,
          redirects: [],
          final_got_auth: null,
        },
      });
    } finally {
      setTesting(false);
    }
  }

  const list = providers.data?.providers ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <SectionCard
        title="Register provider"
        description="Add a model / HTTP endpoint to the plane."
        icon={Plus}
      >
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field label="Name" htmlFor="prov-name">
            <Input
              id="prov-name"
              placeholder="e.g. p-openai-prod"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label="Protocol" htmlFor="prov-proto">
            <Select
              value={form.protocol}
              onValueChange={(v) => setForm({ ...form, protocol: v })}
            >
              <SelectTrigger id="prov-proto" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDER_PROTOCOLS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Endpoint" htmlFor="prov-ep">
            <Input
              id="prov-ep"
              placeholder="https://api.example.com/v1"
              value={form.endpoint}
              onChange={(e) => setForm({ ...form, endpoint: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Model ID" htmlFor="prov-model">
              <Input
                id="prov-model"
                placeholder="optional"
                value={form.model_id}
                onChange={(e) => setForm({ ...form, model_id: e.target.value })}
              />
            </Field>
            <Field label="Secret ref" htmlFor="prov-secret">
              <Input
                id="prov-secret"
                placeholder="optional"
                value={form.secret_ref}
                onChange={(e) => setForm({ ...form, secret_ref: e.target.value })}
              />
            </Field>
          </div>
          <Field
            label="Capabilities"
            htmlFor="prov-caps"
            hint="Comma-separated, e.g. messages.create, embeddings.create"
          >
            <Input
              id="prov-caps"
              placeholder="messages.create"
              value={form.capabilities}
              onChange={(e) =>
                setForm({ ...form, capabilities: e.target.value })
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
            Register provider
          </Button>
        </form>
      </SectionCard>

      <SectionCard
        title="Providers"
        description={`${list.length} registered endpoint${list.length === 1 ? "" : "s"}.`}
        icon={Plug}
        actions={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Refresh providers"
            onClick={() => providers.refetch()}
            disabled={providers.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${providers.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        }
      >
        {providers.isLoading ? (
          <LoadingRows rows={4} />
        ) : providers.isError ? (
          <ErrorBanner
            message={`Cannot reach /api/providers — ${providers.error instanceof Error ? providers.error.message : "unknown"}`}
            onRetry={() => providers.refetch()}
          />
        ) : list.length === 0 ? (
          <EmptyState title="No providers registered" />
        ) : (
          <div className={`${SCROLL_LIST} flex flex-col gap-2`}>
            {list.map((p) => (
              <ProviderRow key={p.name} p={p} onTest={runTest} />
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog
        open={!!testTarget}
        onOpenChange={(v) => {
          if (!v) {
            setTestTarget(null);
            setTestResult(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-mono text-sm">
              <Zap className="size-4 text-emerald-400" />
              Provider synthetic test — {testTarget?.name}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {testTarget?.endpoint}
            </DialogDescription>
          </DialogHeader>
          {testing ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Running synthetic
              probe…
            </div>
          ) : testResult ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={
                    testResult.test.ok
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-red-500/30 bg-red-500/10 text-red-300"
                  }
                >
                  {testResult.test.ok ? "OK" : "FAILED"}
                </Badge>
                <span className="font-mono text-xs text-muted-foreground">
                  capability: {testResult.test.capability || "—"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <Meta k="status" v={String(testResult.test.status ?? "—")} />
                <Meta
                  k="latency_ms"
                  v={String(testResult.test.latency_ms ?? "—")}
                />
                <Meta
                  k="got_auth"
                  v={String(testResult.test.final_got_auth ?? "—")}
                />
                <Meta
                  k="redirects"
                  v={String(testResult.test.redirects?.length ?? 0)}
                />
              </div>
              {testResult.test.reason ? (
                <pre className="overflow-x-auto rounded border border-border/40 bg-muted/30 px-2 py-1 font-mono text-[10.5px] text-muted-foreground">
                  {testResult.test.reason}
                </pre>
              ) : null}
              {testResult.test.payload_sha256 ? (
                <p className="font-mono text-[10px] text-muted-foreground/60">
                  sha256: {testResult.test.payload_sha256.slice(0, 24)}…
                </p>
              ) : null}
              <p className="font-mono text-[10px] text-muted-foreground/60">
                probed at {fmtTs(new Date().toISOString())}
              </p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-md border border-border/40 bg-card/30 px-2 py-1.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {k}
      </p>
      <p className="mt-0.5 font-mono text-xs text-foreground/90">{v}</p>
    </div>
  );
}
