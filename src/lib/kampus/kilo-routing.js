function isZero(value) {
  if (value === undefined || value === null || value === "") return false;
  const number = Number(value);
  return Number.isFinite(number) && number === 0;
}

export function isEligibleFreeTextModel(model) {
  const id = String(model?.id ?? "").toLowerCase();
  const pricing = model?.pricing ?? {};
  const input = model?.architecture?.input_modalities ?? [];
  const output = model?.architecture?.output_modalities ?? [];
  const description = String(model?.description ?? "");
  const privacyWarning = /retained|retention|logged|logging|training|train or improve|trial use|personal or confidential data/i.test(description);

  if (!id || id.startsWith("kilo-auto/") || id === "openrouter/free" || id.startsWith("nvidia/")) return false;
  if (!isZero(pricing.prompt) || !isZero(pricing.completion)) return false;
  if (pricing.request !== undefined && !isZero(pricing.request)) return false;
  if (!input.includes("text") || input.some((mode) => ["audio", "video", "file"].includes(mode))) return false;
  if (output.length !== 1 || output[0] !== "text") return false;
  if (privacyWarning) return false;
  return true;
}

export function eligibleFreeTextModels(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter(isEligibleFreeTextModel)
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

export function rotateCandidates(models, rotation = 0, maxAttempts = 4) {
  const rows = Array.isArray(models) ? models : [];
  if (!rows.length) return [];
  const start = Number.isSafeInteger(rotation) && rotation >= 0 ? rotation % rows.length : 0;
  const count = Math.min(rows.length, Math.max(1, maxAttempts));
  return Array.from({ length: count }, (_, index) => rows[(start + index) % rows.length]);
}

export function parsePickedIds(content, allowedIds) {
  const allowed = new Set(allowedIds ?? []);
  let parsed;
  try {
    parsed = JSON.parse(String(content ?? "").trim());
  } catch {
    return [];
  }
  if (!parsed || !Array.isArray(parsed.campusIds)) return [];
  return [...new Set(parsed.campusIds.filter((id) => typeof id === "string" && allowed.has(id)))].slice(0, 4);
}
