// run-60b — Klien LLM LOKAL via SDK platform `z-ai-web-dev-sdk` (in-process).
//
// Pemilik (task 60-b): "sambungan ke LLM masih bermasalah" — WAJIB berfungsi end-to-end.
// SDK ini adalah jalur LLM LOKAL platform (bukan egress berbayar baru yang dibuka lewat
// registry provider): kredensial/konfigurasi dibaca SDK dari file konfigurasi platform
// (.z-ai-config di cwd/home//etc) — nilai KREDENSIAL TIDAK PERNAH disentuh, disimpan,
// di-echo, atau ditulis ke event/artefak/log oleh kode ini.
//
// API nyata SDK (diverifikasi dari dist/index.js, bukan tebakan):
//   const zai = await ZAI.create();
//   const completion = await zai.chat.completions.create({ messages, thinking: {type:"disabled"} });
//   completion.choices[0].message.content : string
//   completion.model                      : string | undefined
//
// Kontrak fail-clean:
//   - timeout bawaan ≤ 60 dtk (Promise.race — task TIDAK menggantung; request yang masih
//     in-flight dibiarkan dikumpulkan GC, hasilnya diabaikan);
//   - error → { ok:false, reason, detail } — detail dipotong 300 char, TANPA isi config.
export interface ZaiChatOk {
  ok: true;
  response: unknown; // respons penuh SDK (disimpan sbg artefak llm_response.json)
  content: string; // choices[0].message.content (artefak llm_content.txt)
  model: string | null;
  init_ms: number;
  call_ms: number;
}
export interface ZaiChatErr {
  ok: false;
  reason: "zai_init_failed" | "zai_timeout" | "zai_response_shape_invalid" | "zai_error";
  detail: string;
  init_ms: number;
  call_ms: number;
}
export type ZaiChatResult = ZaiChatOk | ZaiChatErr;

export const ZAI_TIMEOUT_CAP_MS = 60_000;

type ZaiInstance = {
  chat: { completions: { create: (body: Record<string, unknown>) => Promise<unknown> } };
};

// undefined = belum di-init; null = init pernah gagal (jangan retry spam — init ulang
// hanya pada proses baru; init gagal berarti konfigurasi platform hilang/invalid).
let zaiInstance: ZaiInstance | null | undefined;

function trunc(s: string, n = 300): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}

export async function zaiChatComplete(opts: {
  prompt?: string;
  system?: string;
  messages?: { role: "system" | "user" | "assistant"; content: string }[];
  model?: string;
  timeoutMs?: number;
}): Promise<ZaiChatResult> {
  const t0 = Date.now();
  const timeoutMs = Math.min(Math.max(opts.timeoutMs ?? ZAI_TIMEOUT_CAP_MS, 100), ZAI_TIMEOUT_CAP_MS);
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [];
  if (opts.messages && opts.messages.length > 0) {
    messages.push(...opts.messages);
  } else {
    if (opts.system && opts.system.trim()) messages.push({ role: "system", content: opts.system });
    messages.push({ role: "user", content: opts.prompt ?? "" });
  }

  try {
    let init_ms = 0;
    if (zaiInstance === undefined) {
      const mod = await import("z-ai-web-dev-sdk");
      const ZAI = (mod as { default: { create: () => Promise<ZaiInstance> } }).default;
      const tInit = Date.now();
      zaiInstance = await ZAI.create();
      init_ms = Date.now() - tInit;
    }
    if (!zaiInstance) {
      return {
        ok: false,
        reason: "zai_init_failed",
        detail: "SDK init gagal: konfigurasi platform (.z-ai-config) tidak ditemukan/invalid",
        init_ms: 0,
        call_ms: 0,
      };
    }

    const body: Record<string, unknown> = { messages, thinking: { type: "disabled" } };
    if (opts.model) body.model = opts.model;

    const tCall = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let completion: unknown;
    try {
      const underlying = zaiInstance.chat.completions.create(body) as Promise<unknown>;
      // Cegah unhandled-rejection saat race dimenangkan timeout: request in-flight yang
      // gagal belakangan ditelan senyap (hasilnya tidak dipakai — fail-clean sudah terjadi).
      underlying.catch(() => {});
      completion = await Promise.race([
        underlying,
        new Promise<never>((_, rej) => {
          timer = setTimeout(() => rej(new Error(`__dhos_zai_timeout__${timeoutMs}ms`)), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    const call_ms = Date.now() - tCall;

    const c = completion as
      | { choices?: { message?: { content?: unknown } }[]; model?: unknown }
      | null;
    const content = c?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || content.trim().length === 0) {
      return {
        ok: false,
        reason: "zai_response_shape_invalid",
        detail: "respons SDK tidak punya choices[0].message.content non-kosong",
        init_ms,
        call_ms,
      };
    }
    return {
      ok: true,
      response: completion,
      content,
      model: typeof c?.model === "string" ? c.model : (opts.model ?? null),
      init_ms,
      call_ms,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const call_ms = Date.now() - t0;
    if (msg.startsWith("__dhos_zai_timeout__")) {
      return {
        ok: false,
        reason: "zai_timeout",
        detail: `panggilan LLM melebihi batas ${timeoutMs}ms — dibatalkan (fail-clean, tanpa hanging)`,
        init_ms: 0,
        call_ms,
      };
    }
    return {
      ok: false,
      reason: "zai_error",
      // detail = pesan error SDK (dipotong); TIDAK pernah berisi isi file konfigurasi.
      detail: trunc(msg),
      init_ms: 0,
      call_ms,
    };
  }
}
