/**
 * Reads each scene's line aloud with Kokoro, on this Mac, for build.mjs.
 *
 *   node narrate.mjs <dir>
 *
 * Takes <dir>/lines.json ({voice, lines: [text]}), writes scene-<n>.wav
 * (peaks raised to 0.9 so every line sounds as loud) and narration.json
 * ([{file, seconds}]).
 *
 * The text-to-speech runtime (onnxruntime-node) crashes as Node exits on
 * macOS, after the work is done, so build.mjs runs this in its own process
 * and trusts narration.json rather than the exit code, and this ends itself
 * with SIGKILL, which skips the crash.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KokoroTTS } from 'kokoro-js';

const dir = process.argv[2];
const { voice, lines } = JSON.parse(readFileSync(join(dir, 'lines.json'), 'utf-8'));
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
const out = [];
for (const [i, text] of lines.entries()) {
  const audio = await tts.generate(text, { voice });
  let peak = 0;
  for (const v of audio.audio) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let k = 0; k < audio.audio.length; k++) audio.audio[k] *= 0.9 / peak;
  const file = `scene-${i}.wav`;
  await audio.save(join(dir, file));
  out.push({ file, seconds: audio.audio.length / audio.sampling_rate });
}
writeFileSync(join(dir, 'narration.json'), JSON.stringify(out));
process.kill(process.pid, 'SIGKILL');
