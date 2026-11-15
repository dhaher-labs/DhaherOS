# R15 — Memory/Knowledge Audit (task 60w3-e, 2026-11-15)

Scope: READ-ONLY — audit src/memory.ts, src/knowledge.ts, API /api/memory & /api/knowledge/sources (src/index.ts): retensi, dedup, retrieval, ingest path guard. Nol perubahan kode.

## Ingest path guard (WAJIB di bawah dhaheros/knowledge/) — PASS
- Guard: knowledge.ts:91-101 — path.resolve → isInside(abs, KNOWLEDGE_ROOT); di luar → 400 `path_outside_knowledge_root` + event `knowledge_denied`. KNOWLEDGE_ROOT default `${ROOT}/knowledge` (paths.ts:18-20); isInside via path.relative menolak rel `../` & absolut (paths.ts:34-37) → traversal `../../etc/passwd` & sibling `knowledge-x` tersaring.
- Secret scan sebelum masuk index (knowledge.ts:108-120 → 403, pola :54-61; AT-32). API POST /api/knowledge/sources (index.ts:815-828); GET sources (index.ts:830-832 → listSources knowledge.ts:330-334).
- GAP-1: guard hanya path.resolve — symlink di dalam knowledge/ menunjuk keluar tetap lolos isInside lalu dibaca readFileSync (knowledge.ts:106); grep realpath/symlink di src = 0. Saran: realpathSync di guard (tidak diterapkan — mandat tanpa ubah kode).

## Retensi
- Memory: revoke-only (memory.ts:217-235); TANPA purge/delete/TTL — konten revoked tetap di DB, hanya retrieval-denied (getMemory null :210; listMemory filter active :186/:194; search :246-248).
- Knowledge: revokeSource (knowledge.ts:301-328) = purge turunan DELETE knowledge_chunks :307 + purge_status='purged' :310; baris source jadi tombstone (tetap tampil di GET :830-832).
- Cache retrieval in-memory: max 64 evict-oldest (knowledge.ts:176-190); revoke → invalidate all :317; ingest → invalidate per scope :145.

## Dedup
- GAP-2: memory_records tanpa UNIQUE/content-hash — createMemory (memory.ts:110-168) menerima duplikat konten tanpa batas.
- GAP-3: knowledge re-ingest path/sha sama → source_id baru + chunk dobel (knowledge.ts:122-135; tak ada cek duplikat); retrieval LIMIT 20 :243 dapat didominasi duplikat (dampak keamanan nihil — ACL titik-2 tetap jalan :249-260).

## Retrieval
- Memory: LIKE `instr(lower,lower)` + scope + status='active' (memory.ts:243-251, LIMIT 20); agent-derived → untrusted:true :253-256; query hanya dicatat panjangnya :258-264. API POST /api/memory index.ts:861-881 (provenance wajib agent-derived, memory.ts:139-148); GET list :883-890; GET single revoked→404 :916-921.
- Knowledge: ACL dua titik — SQL scope (titik-1 knowledge.ts:237-245) + recheck granted/scope per kandidat termasuk cache hit (titik-2 :249-260); content_policy statis (knowledge.ts:287-293; memory.ts:94-101); POST /api/memory/search index.ts:902-914.

## Bukti live (1 curl GET)
- `curl -s -w "%{http_code}" http://127.0.0.1:3031/api/knowledge/sources` → **HTTP 200** + `{"count":9,...}`: status/purge_status terlihat per sumber sesuai desain AT-34.

## Kesimpulan
Guard traversal + retrieval ACL + retensi knowledge = lulus; 3 temuan OPEN: (1) symlink bypass guard ingest, (2) dedup kosong di memory & knowledge, (3) memory tanpa purge/TTL. Tanpa perubahan kode (mandat R15); saran fix lewat alur approve→implement.
