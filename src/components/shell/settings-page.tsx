"use client";

/**
 * Dhaher OS shell — Settings / About page.
 * Shell info, pretty-printed control-plane health JSON, Herald OS attribution
 * (MIT © Luke The Dev) and the security note that secrets are REFERENCE-only.
 * Data comes from the live health query — honest loading/error/empty states,
 * nothing invented.
 */
import {
  HEALTH_DOT,
  HEALTH_LABEL,
  healthState,
  useControlPlaneHealth,
} from "@/components/dhaheros/health";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { PageHeader } from "./page-header";
import { PAGES, pageDef } from "./pages";

const SHELL_VERSION = "Dhaher OS 0.1 (shell)";

function Card({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-card p-5">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
        {Icon ? <Icon className="size-4 text-teal-300" /> : null}
        {title}
      </h2>
      {children}
    </section>
  );
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <span className="text-xs text-fg-3">{k}</span>
      <span className="font-mono text-xs text-fg">{v}</span>
    </div>
  );
}

export function SettingsPage() {
  const health = useControlPlaneHealth();
  const hs = healthState(health);
  const settingsDef = pageDef("settings");

  return (
    <div className="animate-page-enter flex flex-col gap-4">
      <PageHeader
        icon={settingsDef.icon}
        title={settingsDef.label}
        subtitle={settingsDef.subtitle}
        actions={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Refresh health"
            className="hit"
            onClick={() => health.refetch()}
            disabled={health.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${health.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* shell info */}
        <Card title="Shell" icon={settingsDef.icon}>
          <KV k="version" v={SHELL_VERSION} />
          <KV k="route" v="/" />
          <KV k="design language" v="deep glass on a living wallpaper" />
          <KV k="control plane" v=":3031 via gateway (XTransformPort)" />
          <KV k="pages" v={PAGES.length} />
        </Card>

        {/* attribution — required credit */}
        <Card title="Attribution">
          <p className="text-xs leading-relaxed text-fg-2">
            Shell design adapted from{" "}
            <a
              href="https://github.com/iamlukethedev/Herald-OS"
              target="_blank"
              rel="noreferrer noopener"
              className="text-teal-300 underline underline-offset-2"
            >
              Herald OS
            </a>{" "}
            (MIT © Luke The Dev). Glass panels, menu bar, dock, command palette
            and wallpaper design language are derived from Herald OS and
            re-implemented with Tailwind CSS for DhaherOS. See{" "}
            <span className="font-mono">NOTICE.md</span> in the repository root.
          </p>
          <Badge
            variant="outline"
            className="mt-3 border-teal-400/30 bg-teal-400/10 font-mono text-[10px] text-teal-300"
          >
            MIT © Luke The Dev — Herald OS
          </Badge>
        </Card>

        {/* control plane health JSON */}
        <Card title="Control plane health">
          {health.isLoading ? (
            <p className="text-xs text-fg-3">Probing control plane…</p>
          ) : health.isError || !health.data ? (
            <p className="text-xs text-rose-300">
              Control plane unreachable on :3031 —{" "}
              {health.error instanceof Error ? health.error.message : "unknown"}
            </p>
          ) : (
            <>
              <div className="mb-2 flex items-center gap-2">
                <span
                  className={`size-2 rounded-full ${HEALTH_DOT[hs]}`}
                  aria-hidden="true"
                />
                <span className="text-xs text-fg-2">
                  {HEALTH_LABEL[hs]} — {String(health.data.service ?? "—")} :{String(health.data.port ?? "?")}
                </span>
                <Badge
                  variant="outline"
                  className="ml-auto font-mono text-[10px]"
                >
                  GET /api/health
                </Badge>
              </div>
              <pre className="os-scroll max-h-56 overflow-auto rounded-xl border border-white/[0.08] bg-black/30 p-3 font-mono text-[11px] leading-relaxed text-fg-2">
                {JSON.stringify(health.data, null, 2)}
              </pre>
            </>
          )}
        </Card>

        {/* security note */}
        <Card title="Security" icon={ShieldCheck}>
          <p className="text-xs leading-relaxed text-fg-2">
            Secrets in this control plane are{" "}
            <span className="font-semibold text-fg">REFERENCE-only</span>: the
            plane stores only references (names / env keys) and never echoes
            secret values over the API. Provider records expose a boolean{" "}
            <span className="font-mono text-xs">has_secret</span>, not the
            secret itself. The shell never requests, displays or logs secret
            values.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-fg-3">
            Retrieved knowledge and memory are treated as untrusted data
            upstream of any model call; capability checks (orgs) gate every
            task dispatch and worker claim.
          </p>
        </Card>
      </div>
    </div>
  );
}
