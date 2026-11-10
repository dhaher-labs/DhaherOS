"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { formatConsultLead, waLink } from "@/lib/kampus/wa-export";
import { loadAndSave } from "@/lib/kampus/consult-profile";
import type { Campus } from "@/lib/kampus/types";
import { useToast } from "./Toast";
import WhatsAppIcon from "./WhatsAppIcon";

const FIELD_CLASS =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-[16px] outline-none focus:border-accent placeholder:text-muted/60";

type ConsultModalProps = {
  open: boolean;
  onClose: () => void;
  allCampuses: Campus[];
  /** Kampus yang sudah diminati pengunjung (dari detail kampus/daftar simpanan). */
  prefillCampus: Campus | null;
};

/**
 * Formulir konsultasi singkat: nama, domisili, dan pilihan kampus (opsional).
 * Saat dikirim, WhatsApp terbuka dengan draf pesan yang sudah terisi —
 * pengunjung tinggal menekan kirim. Tidak ada pengiriman otomatis.
 */
export default function ConsultModal({ open, onClose, allCampuses, prefillCampus }: ConsultModalProps) {
  const { showToast } = useToast();
  const [nama, setNama] = useState("");
  const [domisili, setDomisili] = useState("");
  const [campusId, setCampusId] = useState("");
  const [catatan, setCatatan] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const namaRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const saved = loadAndSave.read();
    setNama(saved.nama);
    setDomisili(saved.domisili);
    setCampusId(prefillCampus?.id ?? "");
    setCatatan("");
    setShowErrors(false);
    const timer = window.setTimeout(() => namaRef.current?.focus(), 150);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, prefillCampus, onClose]);

  if (!open) return null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!nama.trim() || !domisili.trim()) {
      setShowErrors(true);
      return;
    }
    const campus = allCampuses.find((item) => item.id === campusId) ?? null;
    const message = formatConsultLead({
      nama,
      domisili,
      campusName: campus?.name ?? null,
      campusRegion: campus?.region ?? null,
      catatan
    });
    loadAndSave.save({ nama, domisili, catatan });
    window.open(waLink(message), "_blank", "noopener,noreferrer");
    showToast("WhatsApp terbuka — draf sudah terisi, tinggal tekan kirim", "ok");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-end bg-ink/40 backdrop-blur-sm sm:place-items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Formulir konsultasi WhatsApp"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white sm:max-w-lg sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line p-5">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight">Mulai konsultasi</h3>
            <p className="mt-1 text-sm text-muted">
              Isi singkat saja — nanti terbuka di WhatsApp Faisal, tinggal dikirim.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup formulir konsultasi"
            className="pressable grid size-10 shrink-0 place-items-center rounded-xl border border-line hover:bg-surface"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="scroll-slim flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <label htmlFor="lead-nama" className="mb-1.5 block text-sm font-bold">
              Nama <span className="text-accent-strong" aria-hidden="true">*</span>
            </label>
            <input
              id="lead-nama"
              ref={namaRef}
              name="nama"
              type="text"
              autoComplete="name"
              aria-required="true"
              placeholder="Nama kamu"
              className={FIELD_CLASS}
              value={nama}
              onChange={(event) => setNama(event.target.value)}
            />
          </div>

          <div>
            <label htmlFor="lead-domisili" className="mb-1.5 block text-sm font-bold">
              Domisili <span className="text-accent-strong" aria-hidden="true">*</span>
            </label>
            <input
              id="lead-domisili"
              name="domisili"
              type="text"
              aria-required="true"
              placeholder="Contoh: Bekasi"
              className={FIELD_CLASS}
              value={domisili}
              onChange={(event) => setDomisili(event.target.value)}
            />
          </div>

          <div>
            <label htmlFor="lead-kampus" className="mb-1.5 block text-sm font-bold">
              Pilihan kampus <span className="font-medium text-muted">(boleh dikosongkan)</span>
            </label>
            <select
              id="lead-kampus"
              name="kampus"
              className={FIELD_CLASS}
              value={campusId}
              onChange={(event) => setCampusId(event.target.value)}
            >
              <option value="">Belum ada pilihan — minta rekomendasi</option>
              {[...allCampuses]
                .sort((a, b) => a.name.localeCompare(b.name, "id"))
                .map((campus) => (
                  <option key={campus.id} value={campus.id}>
                    {campus.name}
                    {campus.region ? ` — ${campus.region}` : ""}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="lead-catatan" className="mb-1.5 block text-sm font-bold">
              Pertanyaan singkat <span className="font-medium text-muted">(opsional)</span>
            </label>
            <textarea
              id="lead-catatan"
              name="catatan"
              rows={3}
              placeholder="Contoh: cari S1 Manajemen di sekitar Jakarta, kuliah sore atau akhir pekan."
              className={FIELD_CLASS}
              value={catatan}
              onChange={(event) => setCatatan(event.target.value)}
            />
          </div>

          {showErrors && (!nama.trim() || !domisili.trim()) ? (
            <p role="alert" className="text-sm font-semibold text-accent-strong">
              Nama dan domisili diisi dulu ya, biar Faisal tahu siapa yang diampu.
            </p>
          ) : null}

          <button
            type="submit"
            className="pressable inline-flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-wa py-3.5 font-extrabold text-white hover:brightness-95"
          >
            <WhatsAppIcon className="size-5" />
            Kirim ke WhatsApp Faisal
          </button>
          <p className="pb-2 text-center text-xs text-muted">
            Draf pesan muncul di WhatsApp — kamu bisa membaca dan mengeditnya sebelum menekan kirim.
          </p>
        </form>
      </div>
    </div>
  );
}
