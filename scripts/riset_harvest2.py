#!/usr/bin/env python3
"""Harvest v2 — pilih kandidat berdasar CAPTION yang menyebut kampus/kota (bukan sekadar
resolusi), download, cek tipe+ukuran, tulis /tmp/riset/harvest.tsv (merge)."""
import json, pathlib, re, subprocess, sys

OUT = pathlib.Path("/tmp/riset")
MY_PUBLIC = pathlib.Path("/home/z/my-project/public")
TSV = OUT / "harvest.tsv"

TOKENS = {
    "ima": ["miftahul huda", "al-azhar banjar", "ima banjar", "banjar"],
    "itbu": ["budi utomo", "itbu"],
    "stai-al-hidayah-tasikmalaya": ["al-hidayah", "tasikmalaya", "stai al"],
    "stba-lia-yogyakarta": ["lia yogyakarta", "stba lia", "sukonandi"],
    "stie-gici-depok": ["gici", "depok", "citayam"],
    "stie-widya-darma": ["widya darma", "stie widya"],
    "stt-bt": ["bina tunggal", "stt bina", "bekasi"],
    "unlip-sukabumi": ["linggabuana", "unlip", "sukabumi"],
    "unas": ["universitas nasional", "unas jakarta", "pejaten"],
    "universitas-teknologi-bandung": ["universitas teknologi bandung", "utb bandung", "soekarno hatta 378"],
    "uui": ["ubudiyah", "banda aceh", "alue naga"],
    "universitas-yuppentek-indonesia": ["yuppentek", "sukasari tangerang"],
    "fkm-umj": ["fkm umj", "muhammadiyah jakarta", "ciputat", "kesehatan masyarakat"],
    "itb-stikom-bali": ["stikom bali", "stikom", "renon", "denpasar"],
    "polnas": ["polnas", "politeknik nasional denpasar", "tanjung bungkak"],
    "stie-abi": ["artha bodhi iswara", "stie abi", "pumpungan"],
    "stie-hidayatullah": ["stie hidayatullah", "kalimulya", "hidayatullah depok"],
    "stie-indocakti": ["indocakti", "panji suroso", "malang"],
    "stie-pasim-sukabumi": ["pasim", "balandongan", "sukabumi"],
    "stih-gunung-jati-tangerang": ["gunung jati", "cibodas", "stih tangerang"],
    "stih-litigasi-jakarta": ["litigasi", "percetakan negara"],
    "stih-prof-gayus-lumbuun": ["gayus lumbuun", "lenteng agung"],
    "stmik-im": ["stmik im", "belitung bandung"],
    "tau": ["tanri abeng", "ulujami"],
    "unaki": ["universitas aki", "unaki", "imam bonjol"],
    "uhamzah": ["amir hamzah", "uhamzah", "medan estate", "pancing"],
    "ubhinus": ["bhinneka nusantara", "ubhinus", "tidar 100"],
    "uby": ["universitas boyolali", "uby", "pandanaran boyolali"],
    "uicm": ["insan cendekia mandiri", "uicm", "pasir kaliki"],
    "unsub": ["universitas subang", "unsub", "ra kartini subang"],
}
CITY = {"stt-bt": "bekasi", "tau": "jakarta", "uhamzah": "medan", "uby": "boyolali",
        "unsub": "subang", "uui": "aceh", "ima": "banjar", "itbu": "jakarta",
        "stai-al-hidayah-tasikmalaya": "tasikmalaya", "stba-lia-yogyakarta": "yogyakarta",
        "stie-gici-depok": "depok", "stie-widya-darma": "surabaya"}

rows = TSV.read_text().strip().split("\n") if TSV.exists() else []
have = {(r.split("\t")[0], r.split("\t")[1]) for r in rows[1:]}

def num(s):
    m = re.search(r"\d+", str(s or "0"))
    return int(m.group()) if m else 0

new_rows = []
for f in sorted(OUT.glob("logo-*.json")) + sorted(OUT.glob("photo-*.json")):
    base = f.stem
    ctype, cid = base.split("-", 1)
    if (cid, ctype) in have:
        continue
    if f"{cid} {ctype}" in (pathlib.Path("/tmp/riset/blacklist.txt").read_text() if pathlib.Path("/tmp/riset/blacklist.txt").exists() else ""):
        continue
    try:
        d = json.loads(f.read_text())
    except Exception:
        continue
    if not d.get("success"):
        continue
    results = d.get("results") or []
    toks = TOKENS.get(cid, [])
    city = CITY.get(cid, "")
    best = None
    is_logo = ctype == "logo"
    for r in results:
        cap = (r.get("caption") or "").lower()
        if not cap:
            continue
        if is_logo:
            # logo wajib caption menyebut logo/lambang/emblem ATAU url jelas file logo
            if not any(w in cap for w in ["logo", "lambang", "emblem", "emblem", "identity", "brand mark"]):
                continue
            score = sum(2 for t in toks if t in cap)
            if score == 0:
                continue
        else:
            score = sum(2 for t in toks if t in cap)
            if city and city in cap and any(w in cap for w in ["kampus", "gedung", "universitas", "institut", "sekolah", "kolej", "campus", "building"]):
                score += 3
            if score == 0:
                continue
        w = num(r.get("original_width"))
        minw = 300 if ctype == "logo" else 500
        if w < minw:
            continue
        cand = (score, w, r)
        if best is None or (cand[0], cand[1]) > (best[0], best[1]):
            best = cand
    if best is None:
        print(f"SKIP {ctype}-{cid}: tak ada kandidat caption-cocok")
        continue
    score, w, r = best
    url = r["original_url"]
    m = re.search(r"\.(png|jpe?g|webp|gif)(?:\?|$)", url, re.I)
    ext = (m.group(0).lower() if m else ".jpg")
    ext = ".jpg" if ext == ".jpeg" else ext
    dest_dir = MY_PUBLIC / ("assets/logos" if ctype == "logo" else "assets/campus")
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{cid}{ext}"
    subprocess.run(["curl", "-sL", "--max-time", "60", "-o", str(dest), url], check=False)
    mt = subprocess.run(["file", "-b", "--mime-type", str(dest)], capture_output=True, text=True).stdout.strip()
    size = dest.stat().st_size if dest.exists() else 0
    if not mt.startswith("image/") or size < 6000:
        print(f"BAD  {ctype}-{cid}: {mt} {size}B -> dihapus")
        dest.unlink(missing_ok=True)
        continue
    rel = f"/{'logos' if ctype == 'logo' else 'campus'}/{dest.name}"
    new_rows.append(f"{cid}\t{ctype}\t{rel}\t{url}\t{r.get('source','')}\t{w}\t{num(r.get('original_height'))}")
    print(f"OK   {ctype}-{cid} -> {rel} ({mt} {size}B {w}px) cap='{(r.get('caption') or '')[:70]}'")

if new_rows:
    with TSV.open("a") as fh:
        fh.write("\n".join(new_rows) + "\n")
print(f"HARVEST2 selesai, baru: {len(new_rows)}")
