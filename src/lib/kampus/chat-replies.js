const DISCLAIMER = "Informasi program dapat berubah. Untuk pertanyaan lebih lanjut, hubungi Faisal melalui WhatsApp.";

const CLARIFICATION = {
  question: "Untuk membantu, Anda ingin mencari berdasarkan apa?",
  options: ["Nama kampus", "Program studi", "Wilayah"],
  allowSkip: true
};

const COMPARISON_CLARIFICATION = {
  question: "Ingin memilih kampus lain untuk dibandingkan?",
  options: ["Pilih dari katalog"],
  allowSkip: true
};

const FAQ = {
  fees: "Saya belum memiliki rincian biaya yang dapat dipastikan. Untuk pertanyaan tentang biaya, RPL, atau lama studi, hubungi Faisal melalui WhatsApp.",
  sources: `Katalog ini membantu Anda menjelajahi pilihan awal. Informasi program dapat berubah. Jika ada pertanyaan tentang detail tertentu, hubungi Faisal melalui WhatsApp.`,
  official: "Saya belum dapat memastikan akreditasi, jadwal penerimaan, beasiswa, atau peluang diterima dari informasi yang tersedia. Anda dapat menanyakan hal itu kepada Faisal melalui WhatsApp.",
  privacy: "Percakapan tersimpan di browser Anda. Teks pesan tidak dikirim ke server. Jika Anda memilih WhatsApp, draf baru disiapkan setelah persetujuan dan bisa Anda edit sebelum dibuka.",
  howto: "Cari berdasarkan nama kampus, program studi, atau wilayah. Gunakan filter jenjang, lalu tekan Bandingkan pada kampus yang ingin dilihat bersama. Anda dapat memilih hingga empat kampus.",
  unknown: "Saya belum menemukan kecocokan. Coba nama kampus, program studi, atau wilayah yang berbeda, atau tanyakan pilihan yang sesuai kepada Faisal melalui WhatsApp."
};

function campusLine(campus) {
  if (!campus) return "";
  const programs = (campus.programs ?? []).slice(0, 4).map((program) => `${program.level} ${program.name}`);
  const programText = programs.length
    ? `Program studi yang tercantum: ${programs.join(", ")}.`
    : "Program studi belum tercantum di daftar.";
  return `${campus.name}${campus.region ? ` (${campus.region})` : ""}. ${programText}`;
}

export function buildReply(campuses, envelope, pickedIds) {
  const byId = new Map((campuses ?? []).map((campus) => [campus.id, campus]));
  const selected = [...new Set((envelope.selectedIds ?? []).filter((id) => byId.has(id)))];
  const modelPicks = [...new Set((pickedIds ?? []).filter((id) => byId.has(id)))];
  const candidateOrder = [...new Set((envelope.candidateIds ?? []).filter((id) => byId.has(id)))];
  const hint = envelope.intentHint;

  if (["fees", "sources", "privacy", "howto", "official"].includes(hint)) {
    return { text: FAQ[hint], sourceIds: [] };
  }

  if (selected.length === 0 && candidateOrder.length === 0) {
    return { text: FAQ.unknown, sourceIds: [], clarification: CLARIFICATION };
  }

  if (hint === "compare" && selected.length === 1) {
    return {
      text: `Saat ini ada satu kampus yang dipilih: ${campusLine(byId.get(selected[0]))} Tambahkan kampus lain dari daftar agar saya bisa membandingkan informasinya.`,
      sourceIds: selected,
      clarification: COMPARISON_CLARIFICATION
    };
  }

  const isCompare = hint === "compare" || selected.length > 1;
  let ids;
  if (selected.length) {
    ids = selected.slice(0, 4);
  } else {
    const order = [...modelPicks, ...candidateOrder];
    ids = [...new Set(order)].slice(0, Math.min(4, order.length));
  }
  const records = ids.map((id) => byId.get(id)).filter(Boolean);
  if (!records.length) return { text: FAQ.unknown, sourceIds: [], clarification: CLARIFICATION };

  const heading = isCompare
    ? "Berikut perbandingan dari informasi yang tercantum:"
    : "Berikut pilihan yang cocok dengan pencarian Anda:";
  const lines = records.map(campusLine);
  const note = `Saya merangkum informasi yang tercantum, bukan menentukan kampus terbaik. ${DISCLAIMER}`;
  return {
    text: `${heading}\n${lines.join("\n")}\n${note}`,
    sourceIds: records.map((campus) => campus.id)
  };
}
