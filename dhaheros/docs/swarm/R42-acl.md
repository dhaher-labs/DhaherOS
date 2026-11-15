# R42 — ACL Patch (R04/R13): ?org= tanpa subject
Temuan: GET /api/decisions & /api/eval-runs dengan `?org=X` tanpa `subject` jatuh ke daftar terbuka — bypass guard cross-scope (pola AT-43).
Patch: 19 baris insert, 0 delete — hanya src/entities.ts & src/index.ts (area decisions/eval-runs).
- src/entities.ts: helper `requireOrgSubject(org?, subject?)` — org ada & subject kosong → Denial 403 `subject_required` + audit event `acl_read_denied`; dipanggil di awal `listDecisions()` & `listEvalRuns()` (defense-in-depth semua caller).
- src/index.ts: guard eksplisit di GET /api/decisions (R04) & GET /api/eval-runs (R13) → 403 sebelum query.
Diff inti:
```diff
+export function requireOrgSubject(org?: string, subject?: string): Denial | null {
+  if (org && !subject) {
+    insertEvent(null, "acl_read_denied", { reason: "subject_required", org });
+    return { status: 403, reason: "subject_required", detail: { org } };
+  }
+  return null;
+}
+const g = requireOrgSubject(org, subject); // 2 handler GET + 2 list fn
+if (g) return json({ error: g.reason, ...(g.detail ?? {}) }, g.status);
```
Bukti compile (exit 0, 0 error): `bun build --target=bun src/index.ts src/entities.ts --outdir /tmp/sw-r42` → "Bundled 15 modules in 15ms"; index.js 153.49 KB; entities.js 76.52 KB; EXIT=0.
Lingkup: handler lain, verify_at.sh, PROGRESS.md, worklog.md, ROLE_MATRIX.md, EVIDENCE.md tidak disentuh; tidak push/fetch; no secret/egress.
Perilaku: `?org=X` tanpa subject → 403 subject_required; `?org=X&subject=Y` member → filter scope org (403 non-member); tanpa org → daftar terbuka (semantik lama lokal).
