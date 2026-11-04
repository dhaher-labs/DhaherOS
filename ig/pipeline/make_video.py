#!/usr/bin/env python3
"""make_video.py — video mingguan 9:16 Dhaher Labs.
Input : JSON script  [{"title":.., "sub":.., "vo":"narrasi ID"}, ...]
Output: out/video_YYYYMMDD_HHMM.mp4 1080x1920, TTS per slide (z-ai tts),
        subtitle burn-in dari VO, transisi fade, durasi = panjang audio per slide.
Anti-abuse/anti-slop: VO = teks slide (identik), tanpa klaim di luar BRAND.md.
"""
import json, pathlib, subprocess, sys, time, datetime

ROOT = pathlib.Path("/home/z/my-project/ig")
PIPE = ROOT / "pipeline"
TMP = ROOT / "assets" / ("vid_" + datetime.datetime.now().strftime("%Y%m%d_%H%M%S"))
TMP.mkdir(parents=True, exist_ok=True)

def sh(cmd, **kw): subprocess.run(cmd, check=True, shell=True, **kw)

def render_slide(i, slide, n):
    html = PIPE / f"s{i}.html"; png = TMP / f"s{i}.png"
    from render_card import BASE_CSS
    inner = f'''<div class="mid"><div class="kicker">{slide.get("kicker", f"bagian {i+1}/{n}")}</div>
      <h1 style="font-size:76px">{slide["title"]}</h1><p class="sub">{slide.get("sub","")}</p></div>'''
    doc = f'''<!doctype html><html><head><meta charset=utf-8><style>{BASE_CSS.replace("{W}","1080").replace("{H}","1920")}</style></head><body><div class=wrap><div class=brand><span class=dot></span>DHAHER LABS <small>/ dhaherlabs</small></div>{inner}<div class=footer><span>dhaherlabs</span><span class=url>dhaher-labs.codeberg.page</span></div></div></body></html>'''
    html.write_text(doc)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={"width":1080,"height":1920})
        pg.set_content(doc); pg.wait_for_timeout(120); pg.screenshot(path=str(png)); b.close()
    return png

def tts(vo, wav):
    vo = vo.strip()[:1000]
    sh(f'z-ai tts -i "{vo}" -o "{wav}" --format wav --speed 1.0')

def dur(wav):
    out = subprocess.check_output(f'ffprobe -v error -show_entries format=duration -of csv=p=0 "{wav}"', shell=True)
    return float(out.strip())

def srt_time(t):
    ms = int((t % 1) * 1000); s = int(t)
    return f"{s//3600:02}:{s%3600//60:02}:{s%60:02},{ms:03}"

def main():
    script = json.loads(pathlib.Path(sys.argv[1]).read_text())
    n = len(script)
    segs = []
    for i, slide in enumerate(script):
        png = render_slide(i, slide, n)
        wav = TMP / f"a{i}.wav"
        tts(slide["vo"], wav)
        segs.append((png, wav, dur(wav)))
    # concat dengan fade + audio; subtitle burn dari VO per slide
    parts, filter_clips, srt_lines = [], [], []
    t0 = 0.0
    for i, (png, wav, d) in enumerate(segs):
        pad = 0.6
        sh(f'ffmpeg -y -loop 1 -i "{png}" -i "{wav}" -t {d+pad:.2f} -r 30 -pix_fmt yuv420p -c:a pcm_s16le -ar 24000 "{TMP}/seg{i}.mp4"')
        parts.append(f'file \'{TMP}/seg{i}.mp4\'')
        srt_lines.append(f"{i+1}\n{srt_time(t0)} --> {srt_time(t0+d)}\n{slide['vo']}\n")
        t0 += d + pad
    (TMP / "list.txt").write_text("\n".join(parts))
    (TMP / "sub.srt").write_text("\n".join(srt_lines))
    out = ROOT / "out" / f"video_{datetime.datetime.now().strftime('%Y%m%d_%H%M')}.mp4"
    sh(f'ffmpeg -y -f concat -safe 0 -i "{TMP}/list.txt" -vf "subtitles={TMP}/sub.srt:force_style=\'FontName=DejaVu Sans,FontSize=15,PrimaryColour=&H00EDEDEF,OutlineColour=&H80000000,Outline=1,MarginV=90\'" -c:v libx264 -preset veryfast -crf 21 -c:a aac -b:a 128k "{out}"')
    print("VIDEO_OK", out)

if __name__ == "__main__":
    main()
