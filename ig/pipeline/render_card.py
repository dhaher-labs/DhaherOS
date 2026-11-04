#!/usr/bin/env python3
"""render_card.py — kartu brand Dhaher Labs (HTML -> PNG via Playwright).
Pemakaian:
  python3 render_card.py --tpl stat --out out/post.png [--w 1080 --h 1350]
  python3 render_card.py --html file.html --out out/story.png
Template: stat | code | cta | hook  (1080x1350 post, 1080x1920 story)
Anti-slop: kartu CSS murni, tanpa AI-image. Brand: dark + amber.
"""
import argparse, json, pathlib, sys

ROOT = pathlib.Path("/home/z/my-project/ig")
BRAND_BG = "#0B0B0C"; PANEL = "#141416"; ACCENT = "#F59E0B"; TEXT = "#EDEDEF"
MUT = "#9A9AA3"

BASE_CSS = f"""
*{{margin:0;padding:0;box-sizing:border-box}}
body{{background:{BRAND_BG};color:{TEXT};font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;width:{{W}}px;height:{{H}}px;overflow:hidden}}
.wrap{{display:flex;flex-direction:column;justify-content:space-between;width:100%;height:100%;padding:64px 64px 56px}}
.brand{{display:flex;align-items:center;gap:14px;font-weight:800;letter-spacing:.18em;font-size:26px}}
.brand .dot{{width:14px;height:14px;border-radius:50%;background:{ACCENT}}}
.brand small{{color:{MUT};font-weight:600;letter-spacing:.08em}}
.mid{{flex:1;display:flex;flex-direction:column;justify-content:center;gap:28px}}
.kicker{{color:{ACCENT};font-weight:800;letter-spacing:.3em;font-size:22px;text-transform:uppercase}}
h1{{font-size:88px;line-height:1.04;font-weight:800;letter-spacing:-0.02em}}
p.sub{{color:{MUT};font-size:32px;line-height:1.45;max-width:900px}}
.panel{{background:{PANEL};border:1px solid #232326;border-radius:20px;padding:36px 40px}}
.stat{{font-size:64px;font-weight:800;font-family:ui-monospace,'JetBrains Mono',Menlo,monospace}}
.stat b{{color:{ACCENT}}}
.lbl{{color:{MUT};font-size:24px;letter-spacing:.14em;text-transform:uppercase;margin-top:8px}}
pre{{font-family:ui-monospace,'JetBrains Mono',Menlo,monospace;font-size:30px;line-height:1.6;color:#D7D7DC;white-space:pre-wrap}}
pre .c{{color:{MUT}}} pre .k{{color:{ACCENT}}}
.footer{{display:flex;justify-content:space-between;align-items:center;color:{MUT};font-size:24px}}
.footer .url{{color:{TEXT};font-family:ui-monospace,monospace}}
"""

def tpl_stat(payload):
    rows = "".join(
        f'<div><div class="stat">{r["value"]}</div><div class="lbl">{r["label"]}</div></div>'
        for r in payload["stats"])
    return f'''<div class="mid"><div class="kicker">{payload.get("kicker","status")}</div>
    <h1>{payload["title"]}</h1><div style="display:flex;gap:56px;flex-wrap:wrap">{rows}</div></div>'''

def tpl_code(payload):
    lines = payload["code"]
    code = "\n".join(lines)
    code = code.replace("$", '<span class="k">$</span>').replace("#", '<span class="c">#</span>', 1) if False else code
    return f'''<div class="mid"><div class="kicker">{payload.get("kicker","code")}</div>
    <h1 style="font-size:56px">{payload["title"]}</h1>
    <div class="panel"><pre>{code}</pre></div>
    <p class="sub">{payload.get("sub","")}</p></div>'''

def tpl_cta(payload):
    return f'''<div class="mid"><div class="kicker">{payload.get("kicker","kontribusi")}</div>
    <h1>{payload["title"]}</h1><p class="sub">{payload["sub"]}</p>
    <div class="panel"><div class="stat" style="font-size:40px">{payload["link"]}</div></div></div>'''

def tpl_hook(payload):
    return f'''<div class="mid"><div class="kicker">{payload.get("kicker","dhaher labs")}</div>
    <h1>{payload["title"]}</h1><p class="sub">{payload.get("sub","")}</p></div>'''

TPLS = {"stat": tpl_stat, "code": tpl_code, "cta": tpl_cta, "hook": tpl_hook}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tpl", default="hook"); ap.add_argument("--payload", default="-")
    ap.add_argument("--html", default=None); ap.add_argument("--out", required=True)
    ap.add_argument("--w", type=int, default=1080); ap.add_argument("--h", type=int, default=1350)
    a = ap.parse_args()
    payload = json.loads(sys.stdin.read() if a.payload == "-" else pathlib.Path(a.payload).read_text())
    W, H = a.w, a.h
    if a.html:
        body = pathlib.Path(a.html).read_text()
    else:
        body = TPLS[a.tpl](payload)
    html = f"<!doctype html><html><head><meta charset=utf-8><style>{BASE_CSS.replace('{W}',str(W)).replace('{H}',str(H))}</style></head><body><div class=wrap><div class=brand><span class=dot></span>DHAHER LABS <small>/ dhaherlabs</small></div>{body}<div class=footer><span>{payload.get('foot','opensource · build-in-public')}</span><span class=url>dhaher-labs.codeberg.page</span></div></div></body></html>"
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
        pg.set_content(html); pg.wait_for_timeout(120); pg.screenshot(path=a.out); b.close()
    print("OK", a.out)

if __name__ == "__main__":
    main()
