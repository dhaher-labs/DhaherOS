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

LOG = ROOT / ".." / "assets" / "pipeline.log"

def sh(cmd, timeout=240, **kw):
    # output ke FILE (bukan pipe): proses cucu yang tidak mati tidak akan
    # menahan stdout python -> pipe `| tail` tetap dapat EOF.
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with open(LOG, "a") as lg:
        r = subprocess.run(cmd, stdout=lg, stderr=subprocess.STDOUT, timeout=timeout, **kw)
    if r.returncode != 0:
        tail = LOG.read_text()[-400:]
        sys.exit(f"CMD gagal ({' '.join(cmd[:2])}…):\n{tail}")
    return r

def wav_dur(p):
    r = subprocess.run(["ffprobe", "-v", "quiet", "-show_entries", "format=duration",
            "-of", "csv=p=0", str(p)], capture_output=True, text=True, timeout=60)
    return float(r.stdout.strip())

def srt_ts(t):
    ms = int(round(t * 1000)); h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

def wrap_vo(text, width=30, max_lines=3):
    """Pecah vo jadi 1-3 baris pendek untuk caption bawah (drawtext)."""
    words = str(text).split()
    lines, cur = [], ""
    for w in words:
        if len(cur) + len(w) + 1 <= width:
            cur = (cur + " " + w).strip()
        else:
            lines.append(cur); cur = w
    if cur: lines.append(cur)
    if len(lines) > max_lines:  # gabung sisanya ke baris terakhir
        head = lines[:max_lines - 1]
        tail = " ".join(lines[max_lines - 1:])
        # pecah tail lagi agar tak melebihi 2x width per baris
        out, cur = list(head), ""
        for w in tail.split():
            if len(cur) + len(w) + 1 <= width + 6:
                cur = (cur + " " + w).strip()
            else:
                out.append(cur); cur = w
        if cur: out.append(cur)
        return "\n".join(out)
    return "\n".join(lines)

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
        with open(LOG, "a") as lg:
            try:
                subprocess.run([sys.executable, "-c", f"import json,sys;sys.path.insert(0,{str(ROOT)!r});"
                                "from render_card import render;"
                                f"render({str(png)!r},{W},{H},json.loads({json.dumps(payload)!r}))"],
                               stdout=lg, stderr=subprocess.STDOUT, timeout=180, check=False)
            except subprocess.TimeoutExpired:
                pass  # kartu mungkin sudah ter-render; validasi di bawah
        if not png.exists():
            sys.exit(f"slide {i}: kartu gagal dirender (lihat assets/pipeline.log)")
        sh(["z-ai", "tts", "-i", s["vo"], "-o", str(wav), "-v", "tongtong", "-s", "1.05", "-f", "wav"])
        d = wav_dur(wav); durs.append(d)
        sh(["ffmpeg","-nostdin", "-y", "-loop", "1", "-i", str(png), "-i", str(wav),
            "-af", "apad=pad_dur=0.7", "-t", f"{d + 0.7:.2f}",
            "-c:v", "libx264", "-r", "30", "-tune", "stillimage", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "128k", "-shortest", str(work / f"seg{i}.mp4")])
        print(f"slide {i}: {d:.2f}s ok")

    lst = work / "list.txt"
    lst.write_text("".join(f"file 'seg{i}.mp4'\n" for i in range(len(slides))))
    raw = work / "raw.mp4"
    sh(["ffmpeg","-nostdin", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(raw)])

    # subtitle = vo persis, sinkron durasi per segmen (tiap seg = d + 0.7 pad)
    t0 = 0.0; srt = []
    for i, s in enumerate(slides):
        d = durs[i]
        srt.append(f"{i+1}\n{srt_ts(t0)} --> {srt_ts(t0 + min(d, d + 0.55))}\n{s['vo']}\n")
        t0 += d + 0.7
    srt_file = work / "sub.srt"; srt_file.write_text("\n".join(srt), encoding="utf-8")

    # Burn subtitle via drawtext (libass/fontconfig hang di sandbox ini).
    # Per-cue: textfile= menghindari masalah escaping; fontfile eksplisit.
    FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    t0 = 0.0; cues = []
    for i, s in enumerate(slides):
        d = durs[i]
        txt = wrap_vo(s["vo"])
        tf = work / f"cue{i}.txt"; tf.write_text(txt, encoding="utf-8")
        a, b = t0 + 0.15, t0 + min(d, d + 0.55)
        cues.append(
            f"drawtext=fontfile={FONT}:textfile={tf}:fontsize=46:fontcolor=0xEDedef:"
            f"borderw=3:bordercolor=0x0B0B0C@0.85:box=0:line_spacing=8:"
            f"text_align=center:x=(w-text_w)/2:y=h-text_h-150:"
            f"enable='between(t,{a:.2f},{b:.2f})'")
        t0 += d + 0.7
    vf = ",".join(cues)
    sh(["ffmpeg","-nostdin", "-y", "-i", str(raw), "-vf", vf, "-c:a", "copy",
        "-movflags", "+faststart", str(out)])

    r = subprocess.run(["ffprobe", "-v", "quiet", "-select_streams", "v:0", "-show_entries",
            "stream=width,height", "-show_entries", "format=duration",
            "-of", "json", str(out)], capture_output=True, text=True, timeout=60)
    info = json.loads(r.stdout)
    v = info["streams"][0]; dur = float(info["format"]["duration"])
    has_audio = subprocess.run(["ffprobe", "-v", "quiet", "-select_streams", "a",
                                "-show_entries", "stream=codec_type", "-of", "csv=p=0",
                                str(out)], capture_output=True, text=True, timeout=60).stdout.strip()
    ok = v["width"] == W and v["height"] == H and bool(has_audio) and 15 <= dur <= 120
    print(f"VIDEO {out} {v['width']}x{v['height']} dur={dur:.1f}s audio={bool(has_audio)} "
          f"-> {'OK' if ok else 'CHECK'}")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    main()
