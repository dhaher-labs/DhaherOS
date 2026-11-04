// tts_runner.mjs — TTS z-ai SDK untuk pipeline IG. Pemakaian: bun tts_runner.mjs '<text>' <out.wav>
import ZAI from "z-ai-web-dev-sdk";
import fs from "fs";

const [text, out] = process.argv.slice(2);
if (!text || !out) { console.error("usage: bun tts_runner.mjs <text> <out.wav>"); process.exit(1); }

try {
  const zai = await ZAI.create();
  const response = await zai.audio.tts.create({
    input: text,
    voice: "tongtong",
    speed: 1.0,
    response_format: "wav",
    stream: false,
  });
  const buf = Buffer.from(new Uint8Array(await response.arrayBuffer()));
  fs.writeFileSync(out, buf);
  console.log("TTS_OK", out, buf.length, "bytes");
} catch (e) {
  console.error("TTS_FAIL:", e?.message || e);
  process.exit(1);
}
