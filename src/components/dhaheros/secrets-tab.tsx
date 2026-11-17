"use client";

/**
 * Secrets page — write-only secret references (DA-10, W-D5/W-33).
 *
 * SECURITY CONTRACT (non-negotiable):
 *  - The list NEVER contains values: GET /api/secrets (:3031) returns
 *    {name, has_value} only — verified live.
 *  - The dialog input is masked (type="password", autoComplete off).
 *  - The plaintext value lives ONLY in a controlled React state while the
 *    dialog is open; it is wiped immediately after submit / on close.
 *    It is never rendered, never logged, never persisted client-side.
 *  - DELETE /api/secrets does NOT exist on the control plane → the delete
 *    button is disabled with an honest tooltip ("endpoint belum ada"), no
 *    fake success.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  api,
  qk,
  type SecretEntry,
} from "./lib";
import { gwApi, type GatewayRoute } from "./gw";
import {
  EmptyState,
  ErrorBanner,
  LoadingRows,
  MiniStat,
  SCROLL_LIST,
  SectionCard,
} from "./ui-bits";

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

function ViaBadge({ via }: { via: GatewayRoute }) {
  return (
    <Badge
      variant="outline"
      className={`font-mono text-[10px] ${
        via === 3032
          ? "border-teal-500/30 bg-teal-500/10 text-teal-300"
          : "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"
      }`}
      title={
        via === 3032
          ? "Dilayani lewat gateway :3032 (token ter-attach)"
          : "Gateway :3032 menolak 401 (token belum ter-attach proxy) — fallback jalur langsung :3031"
      }
    >
      via :{via}
    </Badge>
  );
}

export function SecretsTab() {
  const qc = useQueryClient();

  const secrets = useQuery<{ count: number; secrets: SecretEntry[]; via: GatewayRoute }>({
    queryKey: qk.secrets,
    queryFn: async () => {
      const r = await gwApi<{ count: number; secrets: SecretEntry[] }>(
        "/api/secrets",
      );
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return { ...r.data, via: r.via };
    },
    refetchInterval: 15_000,
  });

  // dialog state — `value` holds the plaintext ONLY while the dialog is open
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"create" | "update">("create");
  const [name, setName] = React.useState("");
  const [value, setValue] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  function openCreate() {
    setMode("create");
    setName("");
    setValue("");
    setDialogOpen(true);
  }

  function openUpdate(entryName: string) {
    setMode("update");
    setName(entryName);
    setValue("");
    setDialogOpen(true);
  }

  /** Wipe plaintext from memory in every close path. */
  function closeDialog() {
    setDialogOpen(false);
    setValue("");
    setName("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!NAME_PATTERN.test(trimmed)) {
      toast.error("Nama secret tidak valid (A-Z a-z 0-9 . _ - , maks 64)");
      return;
    }
    if (!value) {
      toast.error("Nilai secret wajib diisi");
      return;
    }
    setSubmitting(true);
    try {
      const r = await api<{ name: string; stored: boolean }>("/api/secrets", {
        method: "POST",
        body: JSON.stringify({ name: trimmed, value }),
      });
      if (!r.ok) throw new Error(r.error || "set_failed");
      toast.success(`Secret "${trimmed}" tersimpan (write-only)`);
      closeDialog(); // plaintext wiped here — before any re-render of data
      qc.invalidateQueries({ queryKey: qk.secrets });
    } catch (e2) {
      toast.error(`Gagal menyimpan secret: ${e2 instanceof Error ? e2.message : e2}`);
    } finally {
      setSubmitting(false);
    }
  }

  const list = secrets.data?.secrets ?? [];

  return (
    <TooltipProvider delayDuration={200}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <SectionCard
            title="Keamanan"
            description="Secret REFERENCE-only, deny-by-default."
            icon={ShieldCheck}
          >
            <ul className="flex flex-col gap-2 text-xs text-fg-2">
              <li className="flex gap-2">
                <span aria-hidden="true" className="mt-[0.4rem] block size-1.5 shrink-0 rounded-full bg-emerald-300" />
                Nilai TIDAK PERNAH di-render ke DOM — list hanya nama + has_value (kontrak GET /api/secrets).
              </li>
              <li className="flex gap-2">
                <span aria-hidden="true" className="mt-[0.4rem] block size-1.5 shrink-0 rounded-full bg-emerald-300" />
                Input nilai di-mask (type password) dan dihapus dari memori segera setelah submit / dialog ditutup.
              </li>
              <li className="flex gap-2">
                <span aria-hidden="true" className="mt-[0.4rem] block size-1.5 shrink-0 rounded-full bg-emerald-300" />
                Nilai tidak pernah masuk log/event — backend hanya mencatat nama referensi (AT-09/AT-30).
              </li>
              <li className="flex gap-2">
                <span aria-hidden="true" className="mt-[0.4rem] block size-1.5 shrink-0 rounded-full bg-amber-300" />
                DELETE /api/secrets belum ada di control plane :3031 → tombol hapus sengaja dinonaktifkan (jujur, bukan sukses palsu).
              </li>
            </ul>
          </SectionCard>

          <SectionCard title="Ringkasan" icon={KeyRound}>
            <div className="grid grid-cols-2 gap-2">
              <MiniStat label="secrets" value={secrets.data?.count ?? "—"} accent="text-emerald-400" />
              <MiniStat
                label="route"
                value={secrets.data ? `:${secrets.data.via}` : "—"}
                accent={secrets.data?.via === 3032 ? "text-teal-300" : "text-fg-2"}
              />
            </div>
          </SectionCard>

          <Button
            onClick={openCreate}
            className="bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <Plus className="size-4" />
            Set secret baru
          </Button>
        </div>

        <SectionCard
          title="Secret registry"
          description={`${list.length} secret terdaftar — hanya nama yang ditampilkan.`}
          icon={KeyRound}
          actions={
            <div className="flex items-center gap-2">
              {secrets.data ? <ViaBadge via={secrets.data.via} /> : null}
              <Button
                variant="ghost"
                size="sm"
                aria-label="Refresh secrets"
                onClick={() => secrets.refetch()}
                disabled={secrets.isFetching}
              >
                <RefreshCw
                  className={`size-3.5 ${secrets.isFetching ? "animate-spin" : ""}`}
                />
              </Button>
            </div>
          }
        >
          {secrets.isLoading ? (
            <LoadingRows rows={3} />
          ) : secrets.isError ? (
            <ErrorBanner
              message={`Cannot reach /api/secrets — ${secrets.error instanceof Error ? secrets.error.message : "unknown"}`}
              onRetry={() => secrets.refetch()}
            />
          ) : list.length === 0 ? (
            <EmptyState
              title="No secrets stored"
              hint="Set a secret to provide provider credentials or the gateway token."
            />
          ) : (
            <div className={`${SCROLL_LIST} flex flex-col gap-2`}>
              {list.map((s) => (
                <div
                  key={s.name}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-black/20 p-3"
                >
                  <span className="font-mono text-sm font-semibold text-fg">
                    {s.name}
                  </span>
                  <Badge
                    variant="outline"
                    className={
                      s.has_value
                        ? "border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] text-emerald-300"
                        : "border-zinc-500/30 bg-zinc-500/10 font-mono text-[10px] text-zinc-400"
                    }
                  >
                    {s.has_value ? "has_value: true" : "empty"}
                  </Badge>
                  {/* value is NEVER rendered — this row intentionally shows
                      no input/textarea holding the secret */}
                  <div className="ml-auto flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openUpdate(s.name)}
                      aria-label={`Set ulang nilai secret ${s.name}`}
                    >
                      Set ulang
                    </Button>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          className="inline-flex"
                          title="endpoint belum ada — DELETE /api/secrets tidak tersedia di :3031"
                        >
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled
                            aria-disabled="true"
                            aria-label={`Hapus secret ${s.name} (endpoint belum ada)`}
                            className="text-rose-300/50"
                          >
                            Hapus
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="glass border-white/10 text-xs text-fg">
                        endpoint belum ada — DELETE /api/secrets tidak tersedia di :3031
                      </TooltipContent>
                    </Tooltip>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* create / update dialog — masked input, value wiped on close */}
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      >
        <DialogContent className="glass border-white/10 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold text-fg">
              {mode === "create" ? "Set secret baru" : `Set ulang secret "${name}"`}
            </DialogTitle>
            <DialogDescription className="text-xs text-fg-2">
              Nilai dikirim sekali via POST /api/secrets (:3031), disimpan
              server-side, dan tidak pernah di-echo balik. Gunakan nama
              referensi (A-Z a-z 0-9 . _ -, maks 64).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="secret-name" className="text-xs font-medium text-fg-2">
                Nama
              </Label>
              <Input
                id="secret-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="mis. gateway_token"
                disabled={mode === "update" || submitting}
                autoComplete="off"
                spellCheck={false}
                className="font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="secret-value" className="text-xs font-medium text-fg-2">
                Nilai
              </Label>
              <Input
                id="secret-value"
                type="password"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="••••••••••••"
                disabled={submitting}
                autoComplete="new-password"
                className="font-mono text-xs"
              />
              <p className="text-[11px] text-fg-3">
                Di-mask dan tidak pernah tampil setelah submit; maks 512 karakter.
              </p>
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={closeDialog}
                disabled={submitting}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ShieldCheck className="size-4" />
                )}
                Simpan secret
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
