"use client";

/**
 * Kampus AI page — catalog assistant mounted as a shell page (DA-10, W-A2).
 * Adapted from src/orphan/kampus/ChatPanel.tsx (floating widget) into an
 * inline panel: same REAL endpoint POST /api/kampus-chat (grounded on the
 * campus catalog — verified live), same IndexedDB history via
 * @/lib/kampus/chat-store, same quick chips and reply renderer.
 * Source chips show the raw sourceIds returned by the endpoint (no client
 * catalog bundle — honest ids, not invented names).
 */
import * as React from "react";
import { Fragment, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { GraduationCap, SendHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { waLink } from "@/lib/kampus/wa-export";
import {
  clearMessages,
  readMessages,
  saveMessage,
} from "@/lib/kampus/chat-store";
import type { ChatMessage, ChatReply } from "@/lib/kampus/types";
import { SectionCard } from "./ui-bits";

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Halo! Tanyakan kampus atau program studi — misalnya: kampus informatika di Jakarta. Jawaban saya berbasis data katalog; untuk hal resmi seperti biaya, saya arahkan ke Faisal via WhatsApp.",
  sourceIds: [],
  createdAt: 0,
};

const ERROR_TEXT =
  "Maaf, terjadi gangguan saat menghubungi asisten. Coba lagi, atau langsung chat Faisal di WhatsApp.";

const QUICK_CHIPS = [
  "Kampus informatika di Jakarta",
  "Kuliah karyawan apa saja?",
  "Cara pakai situs ini?",
];

const REQUEST_TIMEOUT_MS = 60000;

type ChatMode = "kilo" | "local" | "none";

/** Bold markdown **teks** → <strong>; other markdown symbols stripped. */
function renderInline(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-bold text-fg">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const cleaned = part.replace(/\*/g, "");
    return cleaned ? <Fragment key={key}>{cleaned}</Fragment> : null;
  });
}

/** Plain-text answer renderer: "- " bullets → tidy list, bold → <strong>. */
function ChatText({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: Array<{ kind: "p" | "ul"; items: string[] }> = [];
  for (const line of lines) {
    const isBullet = /^\s*[-•]\s+/.test(line);
    if (isBullet) {
      const last = blocks[blocks.length - 1];
      if (last?.kind === "ul") last.items.push(line.replace(/^\s*[-•]\s+/, ""));
      else blocks.push({ kind: "ul", items: [line.replace(/^\s*[-•]\s+/, "")] });
    } else {
      blocks.push({ kind: "p", items: [line] });
    }
  }
  return (
    <div className="space-y-1.5">
      {blocks.map((block, index) =>
        block.kind === "ul" ? (
          <ul key={index} className="space-y-1">
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex} className="flex gap-1.5">
                <span
                  aria-hidden="true"
                  className="mt-[0.45rem] block size-1.5 shrink-0 rounded-full bg-teal-300"
                />
                <span className="min-w-0">{renderInline(item, `b${index}-${itemIndex}`)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={index} className={block.items[0].trim() ? "" : "h-2"}>
            {renderInline(block.items[0], `p${index}`)}
          </p>
        ),
      )}
    </div>
  );
}

export function KampusAiTab() {
  const [messages, setMessages] = React.useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [historyLoaded, setHistoryLoaded] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [inputText, setInputText] = React.useState("");
  const [modeNow, setModeNow] = React.useState<ChatMode>("none");
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const rotationRef = React.useRef(0);

  // Load IndexedDB history on mount (welcome message is never persisted).
  React.useEffect(() => {
    let cancelled = false;
    readMessages()
      .then((rows) => {
        if (!cancelled) {
          setMessages(rows.length > 0 ? rows : [WELCOME_MESSAGE]);
          setHistoryLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setHistoryLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, loading]);

  const sendMessage = async (textIn: string) => {
    const text = textIn.trim();
    if (!text || loading) return;
    const userMsg: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "user",
      text,
      sourceIds: [],
      createdAt: Date.now(),
    };
    void saveMessage(userMsg).catch(() => undefined);
    setMessages((prev) => [...prev, userMsg]);
    setInputText("");
    setLoading(true);
    const rotation = (rotationRef.current += 1);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch("/api/kampus-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, userMsg]
            .slice(-12)
            .map((m) => ({ role: m.role, text: m.text })),
          selectedIds: [],
          focusCampusId: null,
          rotation,
        }),
        signal: controller.signal,
      });
      const data = (await res.json()) as ChatReply & { error?: string };
      if (!res.ok || !data?.text) throw new Error(data?.error || "gagal");
      const assistantMsg: ChatMessage = {
        id: `${Date.now()}-a`,
        role: "assistant",
        text: data.text,
        sourceIds: Array.isArray(data.sourceIds) ? data.sourceIds : [],
        createdAt: Date.now(),
      };
      void saveMessage(assistantMsg).catch(() => undefined);
      setMessages((prev) => [...prev, assistantMsg]);
      setModeNow(data.mode);
    } catch {
      const errMsg: ChatMessage = {
        id: `${Date.now()}-e`,
        role: "assistant",
        text: ERROR_TEXT,
        sourceIds: [],
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, errMsg]);
      toast.error("Gagal menghubungi asisten AI");
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  async function clearHistory() {
    try {
      await clearMessages();
      setMessages([WELCOME_MESSAGE]);
      setModeNow("none");
      toast.success("Riwayat percakapan dihapus");
    } catch {
      toast.error("Gagal menghapus riwayat");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <SectionCard
        title="Asisten Katalog Kampus"
        description="Chat AI berbasis data katalog — jawaban digrounded, tanpa data palsu."
        icon={GraduationCap}
        actions={
          <Badge
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] text-emerald-300"
          >
            real · POST /api/kampus-chat
          </Badge>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2 font-mono text-[10px] text-fg-3">
          <span>
            {loading
              ? "Mengetik…"
              : modeNow === "local"
                ? "Menjawab dari data katalog (local)"
                : modeNow === "kilo"
                  ? "Menjawab dari data katalog (kilo)"
                  : "Berbasis data katalog"}
          </span>
          <span aria-hidden="true" className="h-3 w-px bg-white/10" />
          <span>riwayat: IndexedDB ({historyLoaded ? `${messages.length - 1} pesan tersimpan` : "memuat…"})</span>
        </div>

        {/* transcript */}
        <div
          ref={scrollRef}
          aria-live="polite"
          aria-label="Riwayat percakapan"
          className="os-scroll max-h-96 min-h-56 space-y-3 overflow-y-auto rounded-lg border border-white/10 bg-black/30 p-3"
        >
          {messages.map((message) =>
            message.role === "assistant" ? (
              <div
                key={message.id}
                className="max-w-[85%] rounded-2xl rounded-tl-md bg-white/[0.06] px-3.5 py-2.5"
              >
                <div className="text-[13px] leading-relaxed text-fg-2">
                  <ChatText text={message.text} />
                </div>
                {message.sourceIds.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {message.sourceIds.map((id) => (
                      <span
                        key={id}
                        title={`source id dari respons: ${id}`}
                        className="rounded-full border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[10px] text-fg-3"
                      >
                        src: {id}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div
                key={message.id}
                className="ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-teal-500/80 px-3.5 py-2.5 text-zinc-950"
              >
                <p className="whitespace-pre-line text-[13px] leading-relaxed">
                  {message.text}
                </p>
              </div>
            ),
          )}
          {loading ? (
            <div
              role="status"
              aria-label="Asisten sedang mengetik"
              className="max-w-[85%] rounded-2xl rounded-tl-md bg-white/[0.06] px-3.5 py-2.5"
            >
              <div className="flex gap-1">
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="size-1.5 animate-bounce rounded-full bg-fg-3"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* quick chips */}
        {messages.length <= 2 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void sendMessage(chip)}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-fg-2 transition hover:border-teal-300/40 hover:text-fg"
              >
                {chip}
              </button>
            ))}
          </div>
        ) : null}

        {/* composer */}
        <div className="mt-3 flex gap-2">
          <Input
            type="text"
            aria-label="Tulis pertanyaan"
            placeholder="Tanya kampus / prodi…"
            className="h-10 border-white/10 bg-black/30"
            value={inputText}
            onChange={(event) => setInputText(event.target.value)}
            onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void sendMessage(inputText);
              }
            }}
            disabled={loading}
          />
          <Button
            type="button"
            aria-label="Kirim"
            onClick={() => void sendMessage(inputText)}
            disabled={loading || !inputText.trim()}
            className="h-10 shrink-0 bg-teal-500 text-zinc-950 hover:bg-teal-400"
          >
            <SendHorizontal className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            aria-label="Hapus riwayat percakapan"
            onClick={() => void clearHistory()}
            disabled={loading}
            className="h-10 shrink-0 text-muted-foreground hover:text-fg"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>

        <p className="mt-2 text-[11px] text-fg-3">
          AI bisa keliru —{" "}
          <a
            href={waLink("Halo Faisal, saya ingin tanya soal pilihan kampus.")}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-teal-300 underline underline-offset-2 hover:text-teal-200"
          >
            lanjut ke Faisal di WhatsApp
          </a>{" "}
          untuk hal resmi (biaya, pendaftaran).
        </p>
      </SectionCard>
    </div>
  );
}
