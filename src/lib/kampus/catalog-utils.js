const STOP_WORDS = new Set([
  "ada", "apa", "apakah", "atau", "bagaimana", "bandingkan", "beda", "di", "dan", "dengan", "dari", "berapa", "carikan", "cari", "ingin", "kampus", "ke", "mana", "mau", "membandingkan", "memilih", "menurut", "program", "prodi", "saya", "untuk", "yang", "tolong", "dong", "bisa"
]);

export function normalize(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("id-ID")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fieldsFor(campus) {
  return [
    campus.name,
    campus.shortName,
    campus.region,
    campus.address,
    ...(campus.programs ?? []).flatMap((program) => [
      program.name,
      program.level,
      ...(program.programTypes ?? []),
      ...(program.learningModes ?? [])
    ])
  ].map(normalize).filter(Boolean);
}

function hasPhrase(query, phrase) {
  return phrase.length >= 2 && query.includes(phrase);
}

export function deriveIntentHint(question, campuses = [], selectedIds = []) {
  const query = normalize(question);
  if (/\b(biaya\w*|harga\w*|spp|uang kuliah|pembayaran\w*|biayanya|rpl|rekognisi|sks|kredit)\b/.test(query)) return "fees";
  if (/\b(privasi|disimpan|tersimpan|hapus|riwayat|whatsapp|wa)\b/.test(query)) return "privacy";
  if (/\b(akreditasi\w*|pddikti|ban\s?pt|banpt|lam|status\s+aktif|izin\w*|penerimaan\w*|intake|beasiswa\w*|kerja\w*|pekerjaan\w*|diterima|kelulusan\w*|jaminan\w*)\b/.test(query)) return "official";
  if (/\b(sumber|resmi|tanggal|data dari mana|asal data)\b/.test(query)) return "sources";
  if (/\b(cara|bagaimana|pakai|gunakan|filter|memilih|pilih)\b/.test(query)) return "howto";
  if (/\b(bandingkan|perbandingan|beda|perbedaan|compare)\b/.test(query) || selectedIds.length > 1) return "compare";

  const ids = new Set((campuses ?? []).filter((campus) => fieldsFor(campus).some((field) => hasPhrase(query, field))).map((campus) => campus.id));
  if (ids.size) return "search";
  if (query) return "search";
  return "unknown";
}

export function deriveEnvelope(question, campuses = [], selectedIds = [], rotation = 0) {
  const validIds = new Set((campuses ?? []).map((campus) => campus.id));
  const chosen = [...new Set((selectedIds ?? []).filter((id) => validIds.has(id)))].slice(0, 4);
  const query = normalize(question);
  const tokens = query.split(" ").filter((token) => token.length > 2 && !STOP_WORDS.has(token));

  const ranked = (campuses ?? []).map((campus) => {
    const fields = fieldsFor(campus);
    let score = 0;
    const name = normalize(campus.name);
    const shortName = normalize(campus.shortName);
    const region = normalize(campus.region);
    if (hasPhrase(query, name)) score += 15;
    if (shortName && hasPhrase(query, shortName)) score += 12;
    if (region && hasPhrase(query, region)) score += 8;
    for (const program of campus.programs ?? []) {
      if (hasPhrase(query, normalize(program.name))) score += 6;
      if ((program.programTypes ?? []).some((type) => hasPhrase(query, normalize(type)))) score += 3;
    }
    const matchedTokens = new Set(fields.flatMap((field) => field.split(" ")).filter((token) => tokens.includes(token)));
    score += Math.min(matchedTokens.size, 4);
    return { id: campus.id, score, name: campus.name };
  }).filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "id"));

  const candidateIds = [...new Set([...chosen, ...ranked.map((row) => row.id)])].slice(0, 8);
  const intentHint = deriveIntentHint(question, campuses, chosen);

  return {
    intentHint,
    candidateIds,
    selectedIds: chosen,
    rotation: Number.isSafeInteger(rotation) && rotation >= 0 ? rotation % 100000 : 0
  };
}

export function filterCampuses(campuses, query = "", region = "", level = "") {
  const q = normalize(query);
  const r = normalize(region);
  const l = normalize(level);
  return (campuses ?? []).filter((campus) => {
    const regionMatch = !r || normalize(campus.region) === r;
    const levelMatch = !l || (campus.programs ?? []).some((program) => normalize(program.level) === l);
    const queryMatch = !q || fieldsFor(campus).some((field) => field.includes(q));
    return regionMatch && levelMatch && queryMatch;
  });
}
