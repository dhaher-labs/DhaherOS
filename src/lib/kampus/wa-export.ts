/**
 * Ekspor konteks percakapan pengunjung ke WhatsApp dalam format TXT rapi.
 * Draf selalu dapat diedit dan dikirim hanya lewat aksi pengguna (wa.me) —
 * tidak ada pengiriman otomatis.
 */

import type { Campus, ChatMessage } from "@/lib/kampus/types";

export const WHATSAPP_NUMBER = "6281190034131";
export const WHATSAPP_NAME = "Faisal";
/** wa.me aman dengan panjang teks terbatas; sisanya dijelaskan di draf. */
const MAX_WA_TEXT = 1500;

export type WaProfile = {
  nama: string;
  asal: string;
  jenjang: string;
  wilayah: string;
  catatan: string;
};

export const EMPTY_PROFILE: WaProfile = { nama: "", asal: "", jenjang: "", wilayah: "", catatan: "" };

const DIVIDER = "──────────────────────────────";

function wibTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function profileLines(profile: WaProfile): string[] {
  const lines = ["PROFIL"];
  if (profile.nama.trim()) lines.push(`Nama: ${profile.nama.trim()}`);
  if (profile.asal.trim()) lines.push(`Asal sekolah/instansi: ${profile.asal.trim()}`);
  if (profile.jenjang.trim()) lines.push(`Minat jenjang: ${profile.jenjang.trim()}`);
  if (profile.wilayah.trim()) lines.push(`Wilayah diminati: ${profile.wilayah.trim()}`);
  return lines;
}

function campusLines(campuses: Campus[]): string[] {
  if (!campuses.length) return [];
  const lines = ["", "KAMPUS YANG DIMINATI"];
  campuses.forEach((campus, index) => {
    lines.push(`${index + 1}. ${campus.name}${campus.region ? ` (${campus.region})` : ""}`);
  });
  return lines;
}

function transcriptLines(messages: ChatMessage[]): string[] {
  if (!messages.length) return [];
  const lines = ["", "PERCAKAPAN DENGAN ASISTEN KATALOG"];
  messages.forEach((message) => {
    const who = message.role === "user" ? "Pengunjung" : "Asisten";
    lines.push(`[${wibTime(message.createdAt)}] ${who}: ${message.text.replace(/\s+/g, " ").trim()}`);
  });
  return lines;
}

export type ConsultInput = {
  profile: WaProfile;
  campuses?: Campus[];
  messages?: ChatMessage[];
  heading?: string;
};

export type ConsultLead = {
  nama: string;
  domisili: string;
  campusName?: string | null;
  campusRegion?: string | null;
  catatan?: string;
};

/**
 * Pesan awal konsultasi dari formulir singkat: nama, domisili, dan pilihan
 * kampus (boleh kosong — minta rekomendasi). Dibuat pendek dan manusiawi agar
 * WhatsApp terbuka dengan draf yang tinggal dikirim.
 */
export function formatConsultLead(lead: ConsultLead): string {
  const nama = lead.nama.trim();
  const domisili = lead.domisili.trim();
  const lines = [`Halo Faisal, saya ${nama || "(nama)"} dari ${domisili || "(domisili)"}.`, "", "Saya mau konsultasi pilihan kampus."];
  if (lead.campusName) {
    lines.push(`Kampus yang diminati: ${lead.campusName.trim()}${lead.campusRegion ? ` (${lead.campusRegion.trim()})` : ""}`);
  } else {
    lines.push("Kampus: belum ada pilihan — mohon rekomendasi yang cocok.");
  }
  const catatan = (lead.catatan ?? "").trim();
  if (catatan) lines.push("", catatan);
  return lines.join("\n");
}

export function formatConsultTxt({ profile, campuses = [], messages = [], heading }: ConsultInput): string {
  const now = new Date().toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
  const catatan = profile.catatan.trim() ? ["", "CATATAN", profile.catatan.trim()] : [];

  return [
    heading ?? "PERKULIAHAN KARYAWAN — RINGKASAN KONSULTASI",
    now + " WIB",
    DIVIDER,
    ...profileLines(profile),
    ...campusLines(campuses),
    ...catatan,
    ...transcriptLines(messages),
    DIVIDER,
    "Catatan: informasi program dapat berubah. Mohon konfirmasi detail ke pihak kampus sebelum mendaftar.",
    "Draf ini dibuat otomatis dari situs Perkuliahan Karyawan dan dapat Anda ubah sebelum dikirim."
  ].join("\n");
}

export function waLink(text: string): string {
  const trimmed = text.trim();
  const body = trimmed.length > MAX_WA_TEXT ? `${trimmed.slice(0, MAX_WA_TEXT)}… (lanjutan di draf TXT)` : trimmed;
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(body)}`;
}

export function downloadTxt(text: string, filename = "ringkasan-konsultasi-kampus.txt"): void {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
