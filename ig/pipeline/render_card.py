#!/usr/bin/env python3
"""render_card.py — kartu HTML→PNG untuk IG @dhaherlabs (brand glass monokrom graphite/dark).
Pemakaian:
  python3 render_card.py --tpl stat --out ../out/2026-11-05/post_stat.png --w 1080 --h 1350 --payload -
  payload JSON (stdin atau file): {kicker,title,sub,bullets[],steps[{n,t,d}],code,footer,cta,url}
Anti-slop: tanpa gradien mencolok, tanpa AI-image; kartu HTML/CSS deterministik.
"""
import argparse, json, pathlib, subprocess, sys, tempfile, html

ACCENT = "#EDEDEF"; BG = "#0B0B0C"; PANEL = "#141416"; TEXT = "#EDEDEF"; MUT = "#9A9AA3"
MONO = "'DejaVu Sans Mono', ui-monospace, monospace"
SANS = "'DejaVu Sans', system-ui, sans-serif"

def esc(s): return html.escape(str(s), quote=True)

def body_html(p):
    parts = []
    parts.append(f'<div class="kicker">{esc(p.get("kicker","dhaher labs"))}</div>')
    parts.append(f'<h1 class="title">{esc(p.get("title",""))}</h1>')
    if p.get("sub"): parts.append(f'<p class="sub">{esc(p["sub"])}</p>')
    if p.get("bullets"):
        parts.append('<ul class="bullets">' + "".join(
            f'<li><span class="b-dot"></span>{esc(b)}</li>' for b in p["bullets"]) + '</ul>')
    if p.get("steps"):
        parts.append('<ol class="steps">' + "".join(
            f'<li><span class="n">{esc(s.get("n",i+1))}</span><div><strong>{esc(s.get("t",""))}</strong>'
            f'<span>{esc(s.get("d",""))}</span></div></li>' for i, s in enumerate(p["steps"])) + '</ol>')
    if p.get("code"):
        parts.append(f'<pre class="code">{esc(p["code"])}</pre>')
    tail = []
    if p.get("footer"): tail.append(f'<p class="footer">{esc(p["footer"])}</p>')
    if p.get("cta"): tail.append(f'<p class="cta">{esc(p["cta"])}</p>')
    if p.get("url"): tail.append(f'<p class="url">{esc(p["url"])}</p>')
    return "".join(parts), "".join(tail)

def build_html(p, w, h):
    main, tail = body_html(p)
    tlen = len(str(p.get("title", "")))
    tsize = int(w * (0.078 if tlen <= 36 else (0.060 if tlen <= 64 else 0.050)))
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:{w}px;height:{h}px;overflow:hidden;background:{BG};font-family:{SANS};color:{TEXT}}}
.stage{{position:relative;width:{w}px;height:{h}px;padding:{int(w*0.085)}px;display:flex;flex-direction:column}}
.glow{{position:absolute;top:-{int(h*0.12)}px;right:-{int(w*0.2)}px;width:{int(w*0.8)}px;height:{int(h*0.3)}px;
background:radial-gradient(closest-side, rgba(237,237,239,0.05), transparent 70%);}}
.brand{{display:flex;align-items:center;gap:10px;font-family:{MONO};font-size:{int(w*0.028)}px;letter-spacing:0.22em;color:{MUT}}}
.brand .dot{{width:{int(w*0.016)}px;height:{int(w*0.016)}px;border-radius:50%;background:{ACCENT}}}
.card{{flex:1;margin-top:{int(w*0.05)}px;background:rgba(20,20,22,0.82);border:1px solid rgba(237,237,239,0.10);
border-radius:{int(w*0.045)}px;padding:{int(w*0.065)}px;display:flex;flex-direction:column;justify-content:center;
box-shadow:0 {int(w*0.02)}px {int(w*0.06)}px rgba(0,0,0,0.45);backdrop-filter:blur(6px)}}
.kicker{{font-family:{MONO};font-size:{int(w*0.026)}px;letter-spacing:0.3em;color:{ACCENT};text-transform:uppercase;margin-bottom:{int(w*0.04)}px}}
.title{{font-size:{tsize}px;line-height:1.12;font-weight:800;letter-spacing:-0.01em}}
.sub{{margin-top:{int(w*0.035)}px;font-size:{int(w*0.040)}px;line-height:1.45;color:{MUT}}}
.bullets{{list-style:none;margin-top:{int(w*0.045)}px;display:flex;flex-direction:column;gap:{int(w*0.028)}px}}
.bullets li{{display:flex;gap:{int(w*0.028)}px;font-size:{int(w*0.038)}px;line-height:1.4}}
.b-dot{{flex:none;width:{int(w*0.014)}px;height:{int(w*0.014)}px;border-radius:50%;background:{ACCENT};margin-top:{int(w*0.014)}px}}
.steps{{list-style:none;margin-top:{int(w*0.045)}px;display:flex;flex-direction:column;gap:{int(w*0.032)}px}}
.steps li{{display:flex;gap:{int(w*0.035)}px;align-items:flex-start}}
.steps .n{{flex:none;font-family:{MONO};color:{ACCENT};font-size:{int(w*0.042)}px;font-weight:700;
border:1px solid rgba(237,237,239,0.4);border-radius:{int(w*0.02)}px;padding:{int(w*0.008)}px {int(w*0.022)}px}}
.steps strong{{display:block;font-size:{int(w*0.038)}px}} .steps span{{display:block;font-size:{int(w*0.032)}px;color:{MUT};margin-top:4px}}
.code{{margin-top:{int(w*0.045)}px;background:#0D0D0F;border:1px solid rgba(237,237,239,0.08);border-radius:{int(w*0.025)}px;
padding:{int(w*0.04)}px;font-family:{MONO};font-size:{int(w*0.030)}px;line-height:1.5;color:#FDE68A;white-space:pre-wrap;word-break:break-all}}
.foot{{margin-top:{int(w*0.045)}px;display:flex;flex-direction:column;gap:{int(w*0.018)}px}}
.footer{{font-size:{int(w*0.032)}px;color:{MUT}}}
.cta{{font-size:{int(w*0.040)}px;font-weight:700;color:{ACCENT}}}
.url{{font-family:{MONO};font-size:{int(w*0.028)}px;color:{MUT};letter-spacing:0.02em}}
</style></head><body><div class="stage"><div class="glow"></div>
<div class="brand"><span class="dot"></span>DHAHER LABS</div>
<div class="card">{main}</div><div class="foot">{tail}</div></div></body></html>"""

def render(png, w, h, payload):
    html_doc = build_html(payload, w, h)
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(html_doc); tmp = f.name
    png = str(pathlib.Path(png).resolve())
    r = subprocess.run(["bunx", "playwright", "screenshot",
                        "--viewport-size", f"{w},{h}", "--wait-for-timeout", "900",
                        f"file://{tmp}", png], capture_output=True, text=True, timeout=120)
    pathlib.Path(tmp).unlink(missing_ok=True)
    if r.returncode != 0 or not pathlib.Path(png).exists():
        sys.exit(f"render gagal: {r.stderr[-300:]}")
    print(f"RENDERED {png} {w}x{h}")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tpl", default="generic")
    ap.add_argument("--out", required=True)
    ap.add_argument("--w", type=int, default=1080)
    ap.add_argument("--h", type=int, default=1350)
    ap.add_argument("--payload", default="-")
    a = ap.parse_args()
    raw = sys.stdin.read() if a.payload == "-" else pathlib.Path(a.payload).read_text()
    payload = json.loads(raw)
    pathlib.Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    render(a.out, a.w, a.h, payload)

if __name__ == "__main__":
    main()
