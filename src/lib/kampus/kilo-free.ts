/**
 * Integrasi Kilo Gateway (https://ai-gateway.kilo.ai/api/v1) — hanya untuk server.
 *
 * Model gratis diambil otomatis dari endpoint /models (publik, tanpa kredensial),
 * difilter ke model teks→teks gratis, lalu diputar (round-robin) per permintaan
 * dengan fallback ke model berikutnya bila gagal. Chat gratis di gateway dapat
 * dipakai tanpa API key; bila kelak diberikan, key hanya dibaca di sini dari
 * process.env (tidak pernah ke browser).
 */

const BASE_URL = "https://ai-gateway.kilo.ai/api/v1";
const MODEL_CACHE_TTL_MS = 15 * 60 * 1000;

/** Pool statis bila endpoint /models tidak dapat dijangkau (urutan preferensi). */
export const FREE_MODEL_POOL = [
  "cohere/north-mini-code:free",
  "nvidia/nemotron-3.5-lightning:free",
  "reflection/beam-free",
  "nvidia/nemotron-3.5-super-vl:free",
  "dots-studio/dots-3-note-preview:free",
  "stealth/glyph-cluster",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "stealth/crouton-alpha"
];

/** Urutan preferensi latensi (model cepat & teks dulu) untuk hasil /models. */
const PREFERRED_ORDER = FREE_MODEL_POOL;

/** Router pseudo / model non-teks yang tidak boleh masuk rotasi. */
const EXCLUDED_IDS = new Set(["kilo-auto/free", "openrouter/free"]);
const EXCLUDED_PREFIXES = ["google/lyria-", "kilo-auto/"];

type ModelRow = {
  id?: unknown;
  isFree?: unknown;
  mayTrainOnYourPrompts?: unknown;
  architecture?: { input_modalities?: unknown; output_modalities?: unknown } | null;
};

function isTextToTextFree(row: ModelRow): boolean {
  const id = typeof row.id === "string" ? row.id : "";
  if (!id || EXCLUDED_IDS.has(id)) return false;
  if (EXCLUDED_PREFIXES.some((prefix) => id.startsWith(prefix))) return false;
  if (row.isFree !== true) return false;
  const output = Array.isArray(row.architecture?.output_modalities)
    ? (row.architecture?.output_modalities as unknown[])
    : [];
  const input = Array.isArray(row.architecture?.input_modalities)
    ? (row.architecture?.input_modalities as unknown[])
    : [];
  if (output.length !== 1 || output[0] !== "text") return false;
  if (!input.includes("text")) return false;
  // Model yang bisa memakai audio/video/file sebagai input dihindari agar rotasi
  // konsisten untuk chat teks biasa.
  if (input.some((mode) => mode !== "text")) return false;
  return true;
}

function rank(id: string): number {
  const index = PREFERRED_ORDER.indexOf(id);
  return index === -1 ? PREFERRED_ORDER.length : index;
}

let modelCache: { ids: string[]; at: number } | null = null;

async function fetchFreeModelIds(): Promise<string[]> {
  const response = await fetch(`${BASE_URL}/models`, {
    signal: AbortSignal.timeout(10000),
    cache: "no-store"
  });
  if (!response.ok) return [];
  const body = (await response.json()) as { data?: ModelRow[] } | null;
  const rows = Array.isArray(body?.data) ? body!.data! : [];
  const ids = rows.filter(isTextToTextFree).map((row) => String(row.id)).filter(Boolean);
  return ids.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export async function loadFreeModels(): Promise<string[]> {
  if (modelCache && Date.now() - modelCache.at < MODEL_CACHE_TTL_MS) return modelCache.ids;
  try {
    const ids = await fetchFreeModelIds();
    if (ids.length) {
      modelCache = { ids, at: Date.now() };
      return ids;
    }
  } catch {
    // Biarkan jatuh ke pool statis; jangan simpan cache gagal.
  }
  return FREE_MODEL_POOL;
}

/** Round-robin: mulai dari rotasi % panjang daftar, ambil `attempts` kandidat berurutan. */
export function pickRotation(models: string[], rotation: number, attempts = 4): string[] {
  const rows = models.filter(Boolean);
  if (!rows.length) return [];
  const start = Number.isSafeInteger(rotation) && rotation >= 0 ? rotation % rows.length : 0;
  return Array.from(
    { length: Math.min(Math.max(1, attempts), rows.length) },
    (_, index) => rows[(start + index) % rows.length]
  );
}

export function kiloBaseUrl(): string {
  return (process.env.KILO_BASE_URL || BASE_URL).replace(/\/+$/, "");
}

export function kiloApiKey(): string | undefined {
  const key = process.env.KILO_API_KEY;
  return key && key.trim() ? key.trim() : undefined;
}

export type ChatChoice = { index: number; message?: { content?: string | null }; finish_reason?: string | null };

/**
 * Model penalaran (reasoning) kadang mengirim blok <think>…</think> atau blok
 * penalaran tanpa penutup. Bersihkan agar pengunjung hanya melihat jawaban.
 */
export function stripThinking(content: string): string {
  let text = content.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const openIndex = text.toLowerCase().indexOf("<think>");
  if (openIndex !== -1) text = text.slice(0, openIndex);
  return text.replace(/^\s*[\r\n]+/, "").trim();
}

/** Satu panggilan chat ke gateway; mengembalikan konten teks atau melempar error. */
export async function kiloChat(modelId: string, messages: Array<{ role: string; content: string }>, timeoutMs = 14000): Promise<string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const apiKey = kiloApiKey();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const response = await fetch(`${kiloBaseUrl()}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: modelId,
      messages,
      temperature: 0.4,
      max_tokens: 1000
    }),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store"
  });
  if (!response.ok) throw new Error(`kilo ${response.status}`);
  const body = (await response.json()) as { choices?: ChatChoice[] } | null;
  const content = body?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("kilo konten kosong");
  const cleaned = stripThinking(content);
  if (!cleaned) throw new Error("kilo konten kosong setelah pembersihan");
  return cleaned;
}
