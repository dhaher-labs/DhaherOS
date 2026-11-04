#!/usr/bin/env python3
"""make_video.py — video mingguan IG 9:16 (1080x1920) untuk @dhaherlabs.
Pemakaian: python3 make_video.py <script.json> [--out out/video_xxx.mp4]
script.json: [{kicker,title,sub,vo}, ...] (4-6 slide, total 30-60 dtk).
Pipeline: kartu HTML (render_card) -> TTS z-ai -> segmen ffmpeg (still + audio)
-> concat -> burn subtitle .srt -> faststart. Tanpa klaim: teks = naskah.
"""
import argparse, datetime, json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent
W, H = 1080, 1920

def sh(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit(f"CMD gagal: {' '.join(cmd[:3])}…\n{r.stderr[-400:]}")
    return r

def wav_dur(p):
    r = sh(["ffprobe", "-v", "quiet", "-show_entries", "format=duration",
            "-of", "csv=p=0", str(p)])
    return float(r.stdout.strip())

def srt_ts(t):
    ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("script"); ap.add_argument("--out", default=None)
    a = ap.parse_args()
    slides = json.loads(pathlib.Path(a.script).read_text())
    if not (2 <= len(slides) <= 7): sys.exit("naskah harus 2-7 slide")
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    work = ROOT / ".." / "assets" / f"vid_{ts}"; work = work.resolve()
    out_dir = (ROOT / ".." / "out").resolve()
    out = pathlib.Path(a.out) if a.out else out_dir / f"video_{ts}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True); work.mkdir(parents=True, exist_ok=True)

    durs = []
    for i, s in enumerate(slides):
        png = work / f"s{i}.png"; wav = work / f"a{i}.wav"
        payload = {"kicker": s.get("kicker", "dhaher labs"), "title": s.get("title", ""),
                   "sub": s.get("sub", ""), "footer": s.get("footer", ""),
                   "url": s.get("url", "")}
        r = subprocess.run([sys.executable, str(ROOT / "render_card.py"), "--tpl", "video",
                            "--out", str(png), "--w", str(W), "--h", str(H)],
                           input=json.dumps(payload), capture_output=True, text=True, timeout=120)
        if r.returncode != 0: sys.exit(f"slide {i} render gagal: {r.stderr[-300:]}")
        sh(["z-ai", "tts", "-i", s["vo"], "-o", str(wav), "-v", "tongtong", "-s", "1.05", "-f", "wav"])
        d = wav_dur(wav); durs.append(d)
        sh(["ffmpeg", "-y", "-loop", "1", "-i", str(png), "-i", str(wav),
            "-af", "apad=pad_dur=0.7", "-t", f"{d + 0.7:.2f}",
            "-c:v", "libx264", "-r", "30", "-tune", "stillimage", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "128k", "-shortest", str(work / f"seg{i}.mp4")])
        print(f"slide {i}: {d:.2f}s ok")

    lst = work / "list.txt"
    lst.write_text("".join(f"file 'seg{i}.mp4'\n" for i in range(len(slides))))
    raw = work / "raw.mp4"
    sh(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(raw)])

    # subtitle = vo persis, sinkron durasi per segmen (tiap seg = d + 0.7 pad)
    t0 = 0.0; srt = []
    for i, s in enumerate(slides):
        d = durs[i]
        srt.append(f"{i+1}\n{srt_ts(t0)} --> {srt_ts(t0 + min(d, d + 0.55))}\n{s['vo']}\n")
        t0 += d + 0.7
    srt_file = work / "sub.srt"; srt_file.write_text("\n".join(srt), encoding="utf-8")

    style = ("FontName=DejaVu Sans,FontSize=10,PrimaryColour=&H00FFFFFF,"
             "OutlineColour=&HC8000000,BorderStyle=1,Outline=1.1,Shadow=0.5,"
             "Alignment=2,MarginV=16")
    sh(["ffmpeg", "-y", "-i", str(raw), "-vf",
        f"subtitles={srt_file}:force_style='{style}'", "-c:a", "copy",
        "-movflags", "+faststart", str(out)])

    r = sh(["ffprobe", "-v", "quiet", "-select_streams", "v:0", "-show_entries",
            "stream=width,height", "-show_entries", "format=duration",
            "-of", "json", str(out)])
    info = json.loads(r.stdout)
    v = info["streams"][0]; dur = float(info["format"]["duration"])
    has_audio = subprocess.run(["ffprobe", "-v", "quiet", "-select_streams", "a",
                                "-show_entries", "stream=codec_type", "-of", "csv=p=0",
                                str(out)], capture_output=True, text=True).stdout.strip()
    ok = v["width"] == W and v["height"] == H and bool(has_audio) and 15 <= dur <= 120
    print(f"VIDEO {out} {v['width']}x{v['height']} dur={dur:.1f}s audio={bool(has_audio)} "
          f"-> {'OK' if ok else 'CHECK'}")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    main()
