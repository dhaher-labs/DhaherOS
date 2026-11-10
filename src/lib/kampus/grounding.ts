/**
 * Membangun konteks berbasis data katalog untuk Asisten AI agar jawaban
 * tidak "ngawur": hanya fakta dari dataset yang diberikan ke model.
 * Tanpa biaya/akreditasi/klaim resmi — dataset memang tidak menyimpannya.
 */

import type { Campus } from "@/lib/kampus/types";

const MAX_CAMPUSES = 6;
const MAX_PROGRAMS_PER_CAMPUS = 10;
const MAX_CONTEXT_CHARS = 7000;

export type Grounding = {
  contextText: string;
  sourceIds: string[];
};

function levelOrder(level: string): number {
  const order = ["D1", "D2", "D3", "D4", "S1", "S2", "S3", "Profesi", "Sp-1", "Sp-2"];
  const index = order.indexOf(level.trim().toUpperCase());
  return index === -1 ? 50 : index;
}

export function campusBlock(campus: Campus): string {
  const programs = [...(campus.programs ?? [])]
    .sort((a, b) => levelOrder(a.level) - levelOrder(b.level) || a.name.localeCompare(b.name, "id"));
  const programLines = programs.slice(0, MAX_PROGRAMS_PER_CAMPUS).map((program) => `${program.level} ${program.name}`);
  const programText = programLines.length ? programLines.join("; ") : "belum ada program yang tercantum";
  const extraCount = programs.length - Math.min(programs.length, MAX_PROGRAMS_PER_CAMPUS);
  const modes = [...new Set((campus.programs ?? []).flatMap((program) => program.learningModes ?? []))];
  const types = [...new Set((campus.programs ?? []).flatMap((program) => program.programTypes ?? []))];
  const parts = [
    `${campus.name}${campus.region ? ` — wilayah ${campus.region}` : ""}`,
    `${programs.length} program terdaftar di katalog`,
    `Program studi: ${programText}${extraCount > 0 ? ` (+${extraCount} lainnya)` : ""}`
  ];
  if (types.length) parts.push(`Jenis program: ${types.join(", ")}`);
  if (modes.length) parts.push(`Mode belajar: ${modes.join(", ")}`);
  return `- ${parts.join(". ")}.`;
}

export function buildGrounding(
  campuses: Campus[],
  candidateIds: string[],
  focusCampusId?: string,
  counts?: { institutions: number; programs: number }
): Grounding {
  const byId = new Map((campuses ?? []).map((campus) => [campus.id, campus]));
  const ordered = [...new Set([...(focusCampusId ? [focusCampusId] : []), ...candidateIds])]
    .filter((id) => byId.has(id))
    .slice(0, MAX_CAMPUSES);
  const chosen = ordered.map((id) => byId.get(id)!);

  const header = counts
    ? `Katalog saat ini memuat ${counts.institutions} institusi dan ${counts.programs} program studi (sumber direktori pendidikan; informasi program dapat berubah).`
    : "";

  const blocks = chosen.map((campus) => campusBlock(campus));
  let contextText = [header, chosen.length ? "KANDIDAT KAMPUS RELEVAN:" : "", blocks.join("\n")]
    .filter(Boolean)
    .join("\n\n");

  if (contextText.length > MAX_CONTEXT_CHARS) contextText = `${contextText.slice(0, MAX_CONTEXT_CHARS)}…`;

  return { contextText, sourceIds: ordered.slice(0, 4) };
}
