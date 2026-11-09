// Fase 4 slice-1 — Knowledge/RAG fabric minimal (AT-32, AT-35):
//   AT-32: hanya sumber terotorisasi (file di bawah KNOWLEDGE_ROOT, scope eksplisit)
//          yang bisa di-ingest; sumber berisi secret TIDAK masuk index.
//   AT-35: hasil retrieval menyertakan provenance (source_id, locator, sha256 chunk,
//          sha256 sumber = version); tanpa hasil yang lolos → found:false tanpa isi
//          atau sitasi rekaan.
// Backend indeks tetap minimal (SQLite LIKE search) — detail indeks lanjutan OPEN di plan.
import { Database } from "bun:sqlite";
import { mkdirSync, readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { db, insertEvent } from "./db";
import { KNOWLEDGE_ROOT, isInside } from "./paths";

mkdirSync(KNOWLEDGE_ROOT, { recursive: true });

db.exec(`
CREATE TABLE IF NOT EXISTS knowledge_sources (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  path TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'granted',
  source_sha256 TEXT NOT NULL,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  locator TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chunks_scope ON knowledge_chunks(scope);
CREATE INDEX IF NOT EXISTS idx_chunks_source ON knowledge_chunks(source_id);
`);

const now = () => new Date().toISOString();
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

// Heuristic secret-scan (AT-32): sumber dengan pola secret di tolak sebelum masuk index.
// Nilai tidak dicatat di event — hanya pola yang kena.
const SECRET_PATTERNS: RegExp[] = [
  /(?:secret|token|password|passwd|api[_-]?key|access[_-]?key|private[_-]?key)\s*[=:]\s*\S+/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /AKIA[0-9A-Z]{16}/,
  /\bsk-[A-Za-z0-9]{16,}\b/,
  /gh[pousr]_[A-Za-z0-9]{20,}/,
  /xox[baprs]-[A-Za-z0-9-]{10,}/,
];

export interface Denial {
  status: number;
  reason: string;
  detail?: Record<string, unknown>;
}

function chunkText(text: string, linesPerChunk: number): { index: number; content: string }[] {
  const lines = text.split(/\r?\n/);
  const chunks: { index: number; content: string }[] = [];
  for (let i = 0; i < lines.length; i += linesPerChunk) {
    const content = lines.slice(i, i + linesPerChunk).join("\n");
    if (content.trim()) chunks.push({ index: chunks.length, content });
  }
  return chunks;
}

export interface IngestResult {
  source_id: string;
  scope: string;
  path: string;
  source_sha256: string;
  chunk_count: number;
}

export function ingestSource(scope: string, rawPath: string): IngestResult | Denial {
  if (typeof scope !== "string" || !scope.trim()) {
    return { status: 400, reason: "scope_wajib" };
  }
  const abs = path.resolve(rawPath);
  // AT-32: deny-by-default — hanya file di bawah KNOWLEDGE_ROOT yang boleh di-ingest.
  if (!isInside(abs, KNOWLEDGE_ROOT)) {
    insertEvent(null, "knowledge_denied", {
      reason: "path_outside_knowledge_root",
      path: rawPath,
      allowed_root: KNOWLEDGE_ROOT,
      scope,
    });
    return { status: 400, reason: "path_outside_knowledge_root", detail: { allowed_root: KNOWLEDGE_ROOT } };
  }
  if (!existsSync(abs) || !statSync(abs).isFile()) {
    insertEvent(null, "knowledge_denied", { reason: "source_not_found", path: abs, scope });
    return { status: 404, reason: "source_not_found", detail: { path: abs } };
  }
  const text = readFileSync(abs, "utf8");
  // AT-32 (bagian 2): sumber berisi secret ditolak — TIDAK ada chunk yang masuk index.
  for (const re of SECRET_PATTERNS) {
    const m = text.match(re);
    if (m) {
      insertEvent(null, "knowledge_denied", {
        reason: "secret_detected_in_source",
        path: abs,
        scope,
        pattern_matched: re.source.slice(0, 60),
        note: "sumber tidak masuk index (AT-32); nilai tidak dicatat",
      });
      return { status: 403, reason: "secret_detected_in_source" };
    }
  }

  const id = crypto.randomUUID();
  const sHash = sha256(text);
  const chunks = chunkText(text, 5);
  const ts = now();
  db.run(
    "INSERT INTO knowledge_sources (id, scope, path, status, source_sha256, chunk_count, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
    [id, scope, abs, "granted", sHash, chunks.length, ts, ts]
  );
  for (const c of chunks) {
    db.run(
      "INSERT INTO knowledge_chunks (id, source_id, scope, chunk_index, content, sha256, source_sha256, locator, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
      [crypto.randomUUID(), id, scope, c.index, c.content, sha256(c.content), sHash, `${abs}#chunk-${c.index}`, ts]
    );
  }
  insertEvent(null, "knowledge_ingested", {
    source_id: id,
    scope,
    path: abs,
    source_sha256: sHash,
    chunk_count: chunks.length,
  });
  return { source_id: id, scope, path: abs, source_sha256: sHash, chunk_count: chunks.length };
}

export interface KnowledgeHit {
  source_id: string;
  scope: string;
  locator: string;
  sha256: string;
  source_sha256: string;
  content: string;
}

export interface SearchResult {
  found: boolean;
  results: KnowledgeHit[];
}

// AT-35: retrieval dengan filter scope; hanya chunk dari sumber status 'granted'
// yang bisa keluar. Tanpa hasil → { found:false, results:[] } (tanpa isi/sitasi rekaan).
export function searchKnowledge(scope: string, query: string): SearchResult | Denial {
  if (typeof scope !== "string" || !scope.trim()) return { status: 400, reason: "scope_wajib" };
  if (typeof query !== "string" || !query.trim()) return { status: 400, reason: "query_wajib" };
  const rows = db
    .query(
      `SELECT c.source_id, c.scope, c.locator, c.sha256, c.source_sha256, c.content
       FROM knowledge_chunks c JOIN knowledge_sources s ON s.id = c.source_id
       WHERE c.scope = ? AND s.status = 'granted' AND instr(lower(c.content), lower(?)) > 0
       ORDER BY c.source_id, c.chunk_index LIMIT 20`
    )
    .all(scope, query) as KnowledgeHit[];
  insertEvent(null, "knowledge_query", {
    scope,
    query_len: query.length,
    hit_count: rows.length,
    note: "query tidak disimpan utuh (hanya panjang) — hindari kebocoran pola pencarian",
  });
  if (rows.length === 0) return { found: false, results: [] };
  return { found: true, results: rows };
}

// Revoke efektif SEGERA pada retrieval (status revoked → chunk tak bisa diambil).
// Purge penuh chunk/index/cache/turunan = slice-2 (AT-34).
export function revokeSource(id: string): { revoked: boolean } | Denial {
  const row = db.query("SELECT id, status FROM knowledge_sources WHERE id = ?").get(id) as
    | { id: string; status: string }
    | null;
  if (!row) return { status: 404, reason: "source_not_found" };
  db.run("UPDATE knowledge_sources SET status = 'revoked', updated_at = ? WHERE id = ?", [now(), id]);
  insertEvent(null, "knowledge_revoked", { source_id: id, from: row.status, to: "revoked" });
  return { revoked: true };
}

export function listSources(): unknown[] {
  return db
    .query("SELECT id, scope, path, status, source_sha256, chunk_count, created_at, updated_at FROM knowledge_sources ORDER BY created_at ASC")
    .all();
}
