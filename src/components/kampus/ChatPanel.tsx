"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent
} from "react";
import { Bot, MessageCircle, SendHorizontal, X } from "lucide-react";
import { Fragment } from "react";
import { waLink } from "@/lib/kampus/wa-export";
import { readMessages, saveMessage } from "@/lib/kampus/chat-store";
import type { Campus, ChatMessage, ChatReply } from "@/lib/kampus/types";
import { useToast } from "./Toast";
import WhatsAppIcon from "./WhatsAppIcon";

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Halo! Tanyakan kampus atau program studi — misalnya: kampus informatika di Jakarta. Jawaban saya berbasis data katalog; untuk hal resmi seperti biaya, saya arahkan ke Faisal via WhatsApp.",
  sourceIds: [],
  createdAt: 0
};

const ERROR_TEXT =
  "Maaf, terjadi gangguan saat menghubungi asisten. Coba lagi, atau langsung chat Faisal di WhatsApp.";

const QUICK_CHIPS = ["Kampus informatika di Jakarta", "Kuliah karyawan apa saja?", "Cara pakai situs ini?"];

const REQUEST_TIMEOUT_MS = 60000;

type ChatMode = "kilo" | "local" | "none";

type ChatPanelProps = {
  open: boolean;
  onClose: () => void;
  /** Opsional: dipakai koordinator untuk mengangkat state panel di parent saat FAB ditekan. */
  onOpen?: () => void;
  allCampuses: Campus[];
  selectedIds: string[];
  focusCampusId?: string | null;
  focusCampusName?: string | null;
  onClearFocus?: () => void;
};

/** Ubah bold markdown **teks** menjadi elemen <strong>; simbol markdown lain dibuang. */
function renderInline(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={key} className="font-bold text-ink">{part.slice(2, -2)}</strong>;
    }
    const cleaned = part.replace(/\*/g, "");
    return cleaned ? <Fragment key={key}>{cleaned}</Fragment> : null;
  });
}

/**
 * Perender teks jawaban asisten: tanda hubung "- " menjadi poin rapi,
 * bold markdown menjadi <strong>. Tanpa dangerouslySetInnerHTML.
 */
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
                <span aria-hidden="true" className="mt-[0.45rem] block size-1.5 shrink-0 rounded-full bg-accent" />
                <span className="min-w-0">{renderInline(item, `b${index}-${itemIndex}`)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={index} className={block.items[0].trim() ? "" : "h-2"}>{renderInline(block.items[0], `p${index}`)}</p>
        )
      )}
    </div>
  );
}

export default function ChatPanel({
  open,
  onClose,
  onOpen,
  allCampuses,
  selectedIds,
  focusCampusId = null,
  focusCampusName = null,
  onClearFocus
}: ChatPanelProps) {
  const { showToast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [loading, setLoading] = useState(false);
  const [inputText, setInputText] = useState("");
  const [modeNow, setModeNow] = useState<ChatMode>("none");
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const rotationRef = useRef(0);

  const visible = open || fallbackOpen;

  const closePanel = useCallback(() => {
    setFallbackOpen(false);
    onClose();
  }, [onClose]);

  // Muat riwayat saat panel dibuka. Welcome tidak pernah disimpan.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    readMessages()
      .then((rows) => {
        if (!cancelled) setMessages(rows.length > 0 ? rows : [WELCOME_MESSAGE]);
      })
      .catch(() => {
        if (!cancelled) setMessages([WELCOME_MESSAGE]);
      });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  // Panel mengunci scroll halaman — percakapan menggulir di dalam panel saja.
  useEffect(() => {
    if (!visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [visible]);

  // Selalu gulir ke pesan terbaru di dalam panel.
  useEffect(() => {
    if (!visible) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, visible]);

  // Escape menutup panel.
  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePanel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible, closePanel]);

  const sendMessage = async (textIn: string) => {
    const text = textIn.trim();
    if (!text || loading) return;
    const userMsg: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "user",
      text,
      sourceIds: [],
      createdAt: Date.now()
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
          messages: [...messages, userMsg].slice(-12).map((m) => ({ role: m.role, text: m.text })),
          selectedIds,
          focusCampusId: focusCampusId ?? null,
          rotation
        }),
        signal: controller.signal
      });
      const data = (await res.json()) as ChatReply & { error?: string };
      if (!res.ok || !data?.text) throw new Error(data?.error || "gagal");
      const assistantMsg: ChatMessage = {
        id: `${Date.now()}-a`,
        role: "assistant",
        text: data.text,
        sourceIds: Array.isArray(data.sourceIds) ? data.sourceIds : [],
        createdAt: Date.now()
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
        createdAt: Date.now()
      };
      setMessages((prev) => [...prev, errMsg]);
      showToast("Gagal menghubungi asisten AI", "err");
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  if (!visible) {
    return (
      <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-40 flex flex-col items-end gap-3">
        <a
          href={waLink("Halo Faisal, saya ingin tanya soal pilihan kampus.")}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat Faisal di WhatsApp"
          className="pressable grid size-14 place-items-center rounded-full bg-wa text-white shadow-2xl hover:brightness-95"
        >
          <WhatsAppIcon className="size-7" />
        </a>
        <button
          type="button"
          onClick={() => (onOpen ? onOpen() : setFallbackOpen(true))}
          aria-label="Buka Asisten Katalog"
          className="pressable relative grid size-14 place-items-center rounded-full bg-accent text-white shadow-2xl hover:bg-accent-strong"
        >
          <MessageCircle className="size-6" aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 size-4 rounded-full border-2 border-white bg-highlight"
          />
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Tombol WhatsApp Faisal — desktop: melayang tepat di SAMPING panel chat,
          selalu terlihat tanpa scroll bersama widget. */}
      <a
        href={waLink("Halo Faisal, saya lanjut dari obrolan dengan asisten. Boleh dibantu?")}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat Faisal di WhatsApp"
        className="pressable fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[calc(max(1rem,env(safe-area-inset-right))_+_25.75rem)] z-50 hidden size-14 place-items-center rounded-full bg-wa text-white shadow-2xl hover:brightness-95 sm:grid"
      >
        <WhatsAppIcon className="size-7" />
      </a>
      <section
        aria-label="Asisten Katalog"
        className="fixed inset-x-0 bottom-0 z-50 flex h-[min(72dvh,560px)] flex-col overflow-hidden rounded-t-3xl border border-line bg-white shadow-2xl sm:inset-x-auto sm:bottom-[max(1rem,env(safe-area-inset-bottom))] sm:right-[max(1rem,env(safe-area-inset-right))] sm:h-[min(70dvh,600px)] sm:w-[400px] sm:rounded-3xl"
      >
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <div
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-white"
        >
          <Bot className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold leading-tight">Asisten Katalog</p>
          <p className="truncate text-xs text-muted">
            {loading
              ? "Mengetik…"
              : modeNow === "local"
                ? "Menjawab dari data katalog"
                : "Berbasis data katalog"}
          </p>
        </div>
        <button
          type="button"
          onClick={closePanel}
          aria-label="Tutup asisten"
          className="pressable grid size-9 shrink-0 place-items-center rounded-xl hover:bg-surface"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      {focusCampusId ? (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-highlight-soft px-4 py-2">
          <p className="min-w-0 truncate text-xs font-bold text-accent-strong">
            Fokus percakapan: {focusCampusName || focusCampusId}
          </p>
          <button
            type="button"
            onClick={() => onClearFocus?.()}
            aria-label="Hapus fokus kampus"
            className="pressable grid size-6 shrink-0 place-items-center rounded-full bg-white text-accent-strong hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div
        ref={scrollRef}
        aria-live="polite"
        aria-label="Riwayat percakapan"
        className="scroll-slim min-h-0 flex-1 overscroll-contain space-y-3 overflow-y-auto px-4 py-4"
      >
        {messages.map((message) =>
          message.role === "assistant" ? (
            <div key={message.id} className="max-w-[85%] rounded-2xl rounded-tl-md bg-surface px-4 py-3">
              <div className="text-[15px] leading-relaxed text-ink">
                <ChatText text={message.text} />
              </div>
              {message.sourceIds.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1">
                  {message.sourceIds.map((id) => {
                    const campus = allCampuses.find((item) => item.id === id);
                    if (!campus) return null;
                    return (
                      <span
                        key={id}
                        className="rounded-full border border-line bg-white px-2 py-0.5 text-[11px] font-bold text-muted"
                      >
                        {campus.shortName || campus.name.slice(0, 18)}
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : (
            <div key={message.id} className="ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-accent px-4 py-3 text-white">
              <p className="whitespace-pre-line text-[15px] leading-relaxed">{message.text}</p>
            </div>
          )
        )}
        {loading ? (
          <div
            role="status"
            aria-label="Asisten sedang mengetik"
            className="max-w-[85%] rounded-2xl rounded-tl-md bg-surface px-4 py-3"
          >
            <div className="flex gap-1">
              {[0, 150, 300].map((delay) => (
                <span
                  key={delay}
                  className="size-1.5 animate-bounce rounded-full bg-muted"
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {messages.length <= 2 ? (
        <div className="flex flex-wrap gap-2 px-4 pb-2">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => void sendMessage(chip)}
              className="pressable rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold hover:border-accent hover:text-accent-strong"
            >
              {chip}
            </button>
          ))}
        </div>
      ) : null}

      <div className="shrink-0 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {/* Tombol WhatsApp Faisal — mobile: tersemat di atas input, selalu
            terlihat tanpa perlu menggulir percakapan. */}
        <a
          href={waLink("Halo Faisal, saya lanjut dari obrolan dengan asisten. Boleh dibantu?")}
          target="_blank"
          rel="noopener noreferrer"
          className="pressable mb-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-wa font-bold text-white hover:brightness-95 sm:hidden"
        >
          <WhatsAppIcon className="size-5" />
          Lanjut ke Faisal di WhatsApp
        </a>
        <div className="flex gap-2">
          <input
            type="text"
            aria-label="Tulis pertanyaan"
            placeholder="Tanya kampus / prodi…"
            className="h-11 flex-1 rounded-xl border border-line bg-white px-4 outline-none focus:border-accent"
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
          <button
            type="button"
            aria-label="Kirim"
            onClick={() => void sendMessage(inputText)}
            disabled={loading || !inputText.trim()}
            className="pressable grid size-11 place-items-center rounded-xl bg-accent text-white hover:bg-accent-strong disabled:opacity-50"
          >
            <SendHorizontal className="size-5" aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 hidden items-center justify-center gap-1 text-center text-[11px] text-muted sm:flex">
          AI bisa keliru — tombol WhatsApp di samping menghubungkan Anda ke Faisal.
        </p>
      </div>
    </section>
    </>
  );
}
