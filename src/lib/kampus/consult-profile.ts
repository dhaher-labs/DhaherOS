/**
 * Profil singkat pengunjung untuk formulir konsultasi (nama + domisili),
 * disimpan di localStorage agar tidak mengetik ulang. Pemetaan ke WaProfile
 * yang sudah ada (wilayah = domisili) supaya kompatibel dengan ekspor WhatsApp.
 */

import { EMPTY_PROFILE, type WaProfile } from "@/lib/kampus/wa-export";
import { loadProfile, saveProfile } from "@/lib/kampus/local-profile";

export type ConsultIdentity = {
  nama: string;
  domisili: string;
  catatan: string;
};

function read(): ConsultIdentity {
  const profile = typeof window === "undefined" ? { ...EMPTY_PROFILE } : loadProfile();
  return {
    nama: profile.nama,
    domisili: profile.wilayah,
    catatan: ""
  };
}

function save(identity: ConsultIdentity): void {
  if (typeof window === "undefined") return;
  const existing: WaProfile = loadProfile();
  saveProfile({
    ...existing,
    nama: identity.nama.slice(0, 80),
    wilayah: identity.domisili.slice(0, 60)
  });
}

/** API kecil agar komponen tidak menyentuh localStorage langsung. */
export const loadAndSave = { read, save };
