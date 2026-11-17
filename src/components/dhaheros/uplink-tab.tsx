"use client";

/**
 * Uplink page — Nexus Direct Uplink mounted as a shell page (DA-10, W-A1).
 * Adapted from src/orphan/nexus/direct-uplink.tsx (dialog form) into an
 * inline panel: same agent registry, same SSE streaming contract against the
 * REAL Next route POST /api/chat (verified live: agent_start → delta →
 * agent_end), same lessons/weight injection from the nexus store.
 * No mock data: transport errors surface inline in the transcript.
 */
import * as React from "react";
import { Eraser, Radio, SendHorizonal, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AGENTS } from "@/lib/agents";
import { useNexus } from "@/lib/store";
import { AGENT_ICONS } from "@/orphan/nexus/agent-icon";
import type { AgentId, ChatMsg, StreamEvent } from "@/lib/types";
import { SectionCard } from "./ui-bits";

export function UplinkTab() {
  const [agentId, setAgentId] = React.useState<AgentId>("commander");
  const [msgs, setMsgs] = React.useState<ChatMsg[]>([]);
  const [input, setInput] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const lessons = useNexus((s) => s.lessons);
  const settings = useNexus((s) => s.settings);
  const weights = useNexus((s) => s.weights);
  const boxRef = React.useRef<HTMLDivElement>(null);

  const agent = AGENTS.find((a) => a.id === agentId) ?? AGENTS[0];

  React.useEffect(() => {
    boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight });
  }, [msgs]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const next: ChatMsg[] = [...msgs, { role: "user", content: text }];
    setMsgs([...next, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          messages: next,
          lessons: settings.lessonsEnabled
            ? lessons.slice(0, 5).map((l) => l.text)
            : [],
          weights,
        }),
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const p of parts) {
          if (!p.startsWith("data:")) continue;
          let ev: StreamEvent;
          try {
            ev = JSON.parse(p.slice(5).trim()) as StreamEvent;
          } catch {
            continue;
          }
          if (ev.t === "delta") {
            setMsgs((ms) => {
              const copy = [...ms];
              const last = copy[copy.length - 1];
              if (last && last.role === "assistant") {
                copy[copy.length - 1] = {
                  ...last,
                  content: last.content + ev.text,
                };
              }
              return copy;
            });
          } else if (ev.t === "error") {
            throw new Error(ev.message);
          }
        }
      }
    } catch (e) {
      setMsgs((ms) => {
        const copy = [...ms];
        const last = copy[copy.length - 1];
        if (last && last.role === "assistant" && !last.content) {
          copy[copy.length - 1] = {
            role: "assistant",
            content: `uplink error: ${e instanceof Error ? e.message : String(e)}`,
          };
        }
        return copy;
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Direct Uplink"
        description="Bicara langsung dengan satu agen Nexus. Persona, weight, dan lessons diinjeksikan server-side — stateless."
        icon={Radio}
        actions={
          <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] text-emerald-300">
            real · POST /api/chat (SSE)
          </Badge>
        }
      >
        {/* agent selector */}
        <div
          className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-11"
          role="radiogroup"
          aria-label="Select agent"
        >
          {AGENTS.map((a) => {
            const Icon = AGENT_ICONS[a.id];
            const active = a.id === agentId;
            return (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setAgentId(a.id);
                  setMsgs([]);
                }}
                disabled={busy}
                className={`flex flex-col items-center gap-1 rounded-md border px-1 py-1.5 transition-colors ${
                  active
                    ? `${a.accent.border} ${a.accent.bg}`
                    : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700"
                }`}
              >
                <Icon
                  className={`size-4 ${active ? a.accent.text : "text-zinc-500"}`}
                />
                <span
                  className={`w-full truncate text-center font-mono text-[8px] tracking-wider ${
                    active ? a.accent.text : "text-zinc-500"
                  }`}
                >
                  {a.codename}
                </span>
              </button>
            );
          })}
        </div>

        {/* transcript */}
        <div
          ref={boxRef}
          className="os-scroll h-64 space-y-3 overflow-y-auto rounded-lg border border-white/10 bg-black/30 p-3 font-mono text-xs sm:h-80"
          aria-live="polite"
          aria-label="Uplink transcript"
        >
          {msgs.length === 0 && (
            <p className="pt-24 text-center text-[11px] tracking-widest text-muted-foreground">
              — uplink idle · select agent and transmit —
            </p>
          )}
          {msgs.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-lg rounded-br-sm bg-teal-400/15 px-2.5 py-1.5 text-teal-100">
                  {m.content}
                </p>
              </div>
            ) : (
              <div key={i}>
                <span
                  className={`text-[10.5px] font-bold tracking-widest ${agent.accent.text}`}
                >
                  {agent.codename}
                  {busy && i === msgs.length - 1 && (
                    <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-current align-middle" />
                  )}
                </span>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-fg-2">
                  {m.content || "…"}
                </p>
              </div>
            ),
          )}
        </div>

        {/* composer */}
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Clear conversation"
            onClick={() => setMsgs([])}
            disabled={busy}
            className="size-9 shrink-0 text-muted-foreground hover:text-fg"
          >
            <Eraser className="size-4" />
          </Button>
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder={`transmit to ${agent.codename}…`}
            aria-label="Message to agent"
            disabled={busy}
            className="h-9 border-white/10 bg-black/30 font-mono text-xs"
          />
          <Button
            onClick={() => void send()}
            disabled={busy || !input.trim()}
            aria-label="Transmit"
            className="h-9 shrink-0 bg-teal-500 text-zinc-950 hover:bg-teal-400"
          >
            <SendHorizonal className="size-4" />
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="Injection state"
        description="Lessons & Darwinian weights disuntik server-side per request."
        icon={Sparkles}
      >
        <div className="flex flex-wrap gap-2 font-mono text-[11px] text-fg-2">
          <Badge variant="secondary" className="font-mono text-[10px]">
            lessons: {settings.lessonsEnabled ? lessons.length : 0} (enabled:{" "}
            {String(settings.lessonsEnabled)})
          </Badge>
          <Badge variant="secondary" className="font-mono text-[10px]">
            weight[{agent.id}]: {weights[agent.id] ?? 1}
          </Badge>
          <Badge variant="secondary" className="font-mono text-[10px]">
            mode: {settings.mode}
          </Badge>
        </div>
        <p className="mt-2 text-[11px] text-fg-3">
          Sumber: nexus store di browser (localStorage) — data nyata dari
          misi sebelumnya; kosong di perangkat baru, bukan data palsu.
        </p>
      </SectionCard>
    </div>
  );
}
