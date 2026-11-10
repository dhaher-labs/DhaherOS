#!/usr/bin/env python3
"""Regenerasi campus-assets.ts dari harvest.tsv (hasil riset) + file existing.
Output: src/lib/kampus/campus-assets.ts (my-project) + /tmp/kampus-push-pack/lib/campus-assets.ts (repo)."""
import pathlib, re, sys

MY = pathlib.Path("/home/z/my-project")
TSV = pathlib.Path("/tmp/riset/harvest.tsv")
SRC_LOCAL = MY / "src/lib/kampus/campus-assets.ts"
SRC_REPO = pathlib.Path("/home/z/kampus-katalog/lib/campus-assets.ts")

# baca harvest
harvest = {}
if TSV.exists():
    lines = TSV.read_text().strip().split("\n")[1:]
    for ln in lines:
        cols = ln.split("\t")
        if len(cols) < 7:
            continue
        cid, ctype, file = cols[0], cols[1], cols[2]
        harvest.setdefault(cid, {})[ctype] = file

# parse manifest existing (dari salinan repo = sumber kebenaran saat ini)
text = SRC_REPO.read_text()
entries = {}
for m in re.finditer(r'"([a-z0-9-]+)": \{([^}]*)\}', text):
    eid, body = m.group(1), m.group(2)
    logo = re.search(r'logo: "([^"]+)"', body)
    photo = re.search(r'photo: "([^"]+)"', body)
    photo_source = re.search(r'photoSource: "([^"]+)"', body)
    entries[eid] = {
        "logo": logo.group(1) if logo else None,
        "photo": photo.group(1) if photo else None,
        "photoSource": photo_source.group(1) if photo_source else None,
    }

# gabungkan harvest (override jika ada)
for cid, got in harvest.items():
    e = entries.setdefault(cid, {"logo": None, "photo": None, "photoSource": None})
    if "logo" in got and got["logo"]:
        e["logo"] = got["logo"]
    if "photo" in got and got["photo"]:
        e["photo"] = got["photo"]
        e["photoSource"] = "Riset web 2026-11-07"

# tulis file baru
def render(entries):
    keys = sorted(entries)
    lines = [
        "// AUTO-GENERATED oleh scripts/kampus_regen_assets.py — jangan edit manual.",
        "// Manifest aset kampus: logo asli & foto asli hasil riset (fallback inisial jika kosong).",
        "",
        "export type CampusAsset = {",
        "  logo?: string;",
        "  photo?: string;",
        "  photoSource?: string;",
        "};",
        "",
        "export type CampusAssetMap = Record<string, CampusAsset>;",
        "",
        "export const CAMPUS_ASSETS: CampusAssetMap = {",
    ]
    for k in keys:
        e = entries[k]
        parts = []
        if e.get("logo"):
            parts.append(f'logo: "{e["logo"]}"')
        if e.get("photo"):
            parts.append(f'photo: "{e["photo"]}"')
        if e.get("photoSource"):
            parts.append(f'photoSource: "{e["photoSource"]}"')
        lines.append(f'  "{k}": {{ {", ".join(parts)} }},')
    lines += ["};", "", "/** Aset kampus berdasarkan id — kembalikan objek kosong jika belum tersedia. */",
              "export function campusAsset(id: string): CampusAsset {",
              '  return CAMPUS_ASSETS[id] ?? {};',
              "}", ""]
    return "\n".join(lines)

out = render(entries)
SRC_LOCAL.write_text(out)
(SRC_REPO.parent.parent / "lib/campus-assets.ts").write_text(out)  # /home/z/kampus-katalog/lib/

no_logo = [k for k, v in entries.items() if not v.get("logo")]
no_photo = [k for k, v in entries.items() if not v.get("photo")]
print(f"entries: {len(entries)} | tanpa logo: {len(no_logo)} {no_logo}")
print(f"tanpa foto: {len(no_photo)}")
print(f"harvest digabung: {sum(1 for v in harvest.values())} target")
