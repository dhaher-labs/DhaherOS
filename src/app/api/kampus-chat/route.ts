import { NextResponse } from "next/server";
import campusData from "../../../../public/data/campuses.json";
import { flattenCatalog } from "@/lib/kampus/catalog-data.js";
import { deriveEnvelope } from "@/lib/kampus/catalog-utils.js";
import { buildReply } from "@/lib/kampus/chat-replies.js";
import { buildGrounding } from "@/lib/kampus/grounding";
import { kiloChat, loadFreeModels, pickRotation } from "@/lib/kampus/kilo-free";
import type { Campus, CatalogData, IntentHint } from "@/lib/kampus/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const campuses = flattenCatalog(campusData as CatalogData) as Campus[];
const programCount = (campusData as CatalogData).programs.length;
const MAX_MESSAGES = 16;
const MAX_TEXT_CHARS = 1200;
const MAX_BODY_CHARS = 16000;

type IncomingMessage = { role?: unknown; text?: unknown };

function sanitizeMessages(value: unknown): Array<{ role: "user" | "assistant"; text: string }> {
  if (!Array.isArray(value)) return [];
  const cleaned: Array<{ role: "user" | "assistant"; text: string }> = [];
  for (const row of value.slice(-MAX_MESSAGES) as IncomingMessage[]) {
    const role = row?.role === "assistant" ? "assistant" : row?.role === "user" ? "user" : null;
    const text = typeof row?.text === "string" ? row.text.trim().slice(0, MAX_TEXT_CHARS) : "";
    if (role && text) cleaned.push({ role, text });
  }
  return cleaned;
}

function cleanIds(value: unknown, validIds: Set<string>, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && validIds.has(id)))].slice(0, limit);
}

function buildSystemPrompt(): string {
  return [
    "Kamu adalah Asisten Kampus Katalog, membantu pengunjung menjelajahi katalog kampus dan program studi di Indonesia.",
    "ATURAN WAJIB:",
    "1. Jawab HANYA berdasarkan KONTEKS KATALOG yang diberikan. Jangan menggunakan pengetahuan di luar konteks.",
    "2. JANGAN mengarang biaya, SPP, akreditasi, jadwal penerimaan, beasiswa, peluang kerja, atau status resmi. Jika ditanya hal itu, katakan bahwa informasi tersebut belum tersedia di katalog dan sarankan konfirmasi ke Faisal melalui WhatsApp.",
    "3. Jawab ringkas (maksimal sekitar 120 kata), SELALU dalam Bahasa Indonesia yang ramah.",
    "4. Sebut nama kampus dan program studi persis seperti tertulis di konteks.",
    "5. Jika pertanyaan di luar topik katalog kampus, tolak dengan sopan dan tawarkan pencarian kampus atau program studi.",
    "6. Jangan meminta data pribadi pengunjung (NIK, alamat lengkap, nomor HP, dan sejenisnya).",
    "7. Jangan menyebut nama penyedia data, nama model atau layanan AI, istilah teknis klaim, status snapshot, atau tanggal dokumen.",
    "8. Jangan mengklaim data resmi, terverifikasi, atau terkini. Jika perlu, gunakan frasa 'informasi program dapat berubah'.",
    "9. FORMAT WAJIB: tulis teks polos tanpa markdown — tanpa **, __, *, #, atau tabel. Untuk daftar, mulai setiap baris dengan '- ' (maksimal 8 baris); jika lebih dari 8, tulis sisanya sebagai 'dan X lainnya'."
  ].join("\n");
}

function buildUserTurn(history: Array<{ role: "user" | "assistant"; text: string }>, contextText: string): string {
  const lastUser = [...history].reverse().find((message) => message.role === "user")?.text ?? "";
  const historyText = history
    .slice(0, -1)
    .map((message) => `${message.role === "user" ? "Pengunjung" : "Asisten"}: ${message.text}`)
    .join("\n");
  return [
    historyText ? `RIWAYAT PENDEK:\n${historyText}` : "",
    `KONTEKS KATALOG:\n${contextText}`,
    `PERTANYAAN PENGUNJUNG: ${lastUser}`,
    "Jawab pertanyaan pengunjung di atas hanya berdasarkan KONTEKS KATALOG."
  ]
    .filter(Boolean)
    .join("\n\n");
}

function noStoreJson(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff" }
  });
}

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_CHARS) return noStoreJson({ error: "Percakapan terlalu panjang." }, 413);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return noStoreJson({ error: "Format permintaan tidak valid." }, 400);
  }

  const body = (raw ?? {}) as Record<string, unknown>;
  const history = sanitizeMessages(body.messages);
  const lastUser = [...history].reverse().find((message) => message.role === "user");
  if (!lastUser) return noStoreJson({ error: "Pertanyaan tidak ditemukan." }, 400);

  const validIds = new Set(campuses.map((campus) => campus.id));
  const selectedIds = cleanIds(body.selectedIds, validIds, 4);
  const focusCampusId = cleanIds([body.focusCampusId], validIds, 1)[0];
  const rotationRaw = Number(body.rotation);
  const rotation = Number.isSafeInteger(rotationRaw) && rotationRaw >= 0 ? rotationRaw % 100000 : Math.floor(Math.random() * 100000);

  const envelope = deriveEnvelope(lastUser.text, campuses, selectedIds, rotation);
  const grounding = buildGrounding(campuses, envelope.candidateIds, focusCampusId, {
    institutions: campuses.length,
    programs: programCount
  });

  const candidateIntent: IntentHint = (focusCampusId ? "search" : envelope.intentHint) as IntentHint;
  const messages = [
    { role: "system", content: buildSystemPrompt() },
    { role: "user", content: buildUserTurn(history, grounding.contextText) }
  ];

  let modelUsed: string | null = null;
  try {
    const models = await loadFreeModels();
    const attempts = pickRotation(models, rotation, 3);
    for (const modelId of attempts) {
      try {
        const content = await kiloChat(modelId, messages);
        modelUsed = modelId;
        return noStoreJson({
          text: content.slice(0, 2000),
          sourceIds: grounding.sourceIds,
          mode: "kilo",
          model: modelUsed,
          intent: candidateIntent
        });
      } catch {
        continue; // fallback ke model gratis berikutnya
      }
    }
  } catch {
    // jatuh ke jawaban lokal
  }

  const fallback = buildReply(
    campuses,
    { ...envelope, intentHint: candidateIntent, candidateIds: grounding.sourceIds.length ? grounding.sourceIds : envelope.candidateIds },
    grounding.sourceIds.length ? grounding.sourceIds : envelope.candidateIds.slice(0, 4)
  );
  return noStoreJson({ ...fallback, mode: "local", intent: candidateIntent });
}
